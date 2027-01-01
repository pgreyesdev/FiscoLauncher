"use strict";
/**
 * Servicio de mods: publica la lista para los launchers y recoge las peticiones de quien tiene código.
 * Se ve desde internet, así que no puede tocar el servidor: solo deja la petición en cola/ y la
 * instala mods.py. Sin dependencias, para no tener que instalar nada en la máquina.
 */
const { createHash, randomUUID } = require("node:crypto");
const fs = require("node:fs");
const https = require("node:https");
const path = require("node:path");

const { CONFIG = "/config", LISTA = "/lista", COLA = "/cola", PUERTO = "8443", MINECRAFT, NEOFORGE } = process.env;
const MODRINTH = "https://api.modrinth.com/v2";
/** Ya vienen con el servidor (MODRINTH_PROJECTS en compose.yml). */
const DE_SERIE = (process.env.DE_SERIE ?? "").split(",").filter(Boolean);
const MAX_ELEGIDOS = 10;
const MAX_TOTAL = 200; // también en mods.py
const MAX_TAMANO = 300 * 1024 ** 2;

/** Error con un mensaje que se puede enseñar en el launcher. */
class Fallo extends Error {
  constructor(mensaje, codigo = 400) {
    super(mensaje);
    this.codigo = codigo;
  }
}

function leer(archivo, defecto) {
  try {
    return JSON.parse(fs.readFileSync(archivo, "utf8"));
  } catch (e) {
    if (e.code === "ENOENT") return defecto;
    throw e;
  }
}
const lista = () => leer(path.join(LISTA, "mods.json"), []);
const peticion = path.join(COLA, "peticion.json");

async function modrinth(ruta) {
  let res;
  try {
    res = await fetch(MODRINTH + ruta, { headers: { "User-Agent": "servidor-mods/1.0" }, signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new Fallo("Modrinth no responde. Prueba más tarde.", 502);
  }
  if (res.status === 404) throw new Fallo("Ese mod no está en Modrinth.", 404);
  if (!res.ok) throw new Fallo("Modrinth no responde. Prueba más tarde.", 502);
  return res.json();
}

const ID = /^[A-Za-z0-9]{8}$/;

/** La versión más estable y reciente para este Minecraft. */
async function mejorVersion(proyecto) {
  const filtro = new URLSearchParams({ loaders: '["neoforge"]', game_versions: JSON.stringify([MINECRAFT]) });
  const orden = { release: 0, beta: 1, alpha: 2 };
  const versiones = await modrinth(`/project/${proyecto}/version?${filtro}`);
  versiones.sort((a, b) => orden[a.version_type] - orden[b.version_type] || b.date_published.localeCompare(a.date_published));
  return versiones[0];
}

/**
 * Lo que hay que instalar para añadir esos mods: ellos y los que necesitan, cada uno solo donde
 * hace falta (servidor, jugadores o los dos).
 */
async function planear(elegidos /* [{ id, version? }] */) {
  const instalados = new Map(lista().map((m) => [m.proyecto, m]));
  const plan = new Map();
  const incompatibles = [];
  const pendientes = elegidos.map((e) => ({ ...e, servidor: true, cliente: true }));

  while (pendientes.length) {
    const p = pendientes.shift();
    if (DE_SERIE.includes(p.id)) {
      if (p.para) continue;
      throw new Fallo("Ese mod ya viene con el servidor.");
    }
    const previo = instalados.get(p.id);
    if (previo && !p.para) throw new Fallo(`${previo.titulo} ya está añadido.`);
    const visto = plan.get(p.id) ?? previo;
    if (visto && (visto.servidor || !p.servidor) && (visto.cliente || !p.cliente)) continue;

    const info = await modrinth(`/project/${p.id}`);
    if (info.project_type !== "mod") throw new Fallo(`${info.title} no es un mod.`);
    const servidor = p.servidor && info.server_side !== "unsupported";
    const cliente = p.cliente && info.client_side !== "unsupported";
    if (visto) {
      // Ya estaba, pero ahora también hace falta en el otro lado. Se mantiene la misma versión.
      const mas = { ...visto, servidor: visto.servidor || servidor, cliente: visto.cliente || cliente };
      if (mas.servidor === visto.servidor && mas.cliente === visto.cliente) continue;
      plan.set(p.id, mas);
      for (const id of mas.necesita) pendientes.push({ id, servidor: mas.servidor, cliente: mas.cliente, para: mas.titulo });
      continue;
    }
    if (!servidor && !cliente) continue;

    const v = p.version ? await modrinth(`/version/${p.version}`) : await mejorVersion(p.id);
    if (!v || v.project_id !== p.id || !v.loaders.includes("neoforge") || !v.game_versions.includes(MINECRAFT)) {
      throw new Fallo(
        p.para
          ? `${p.para} necesita ${info.title}, que no tiene versión para NeoForge ${MINECRAFT}.`
          : `${info.title} no tiene versión para NeoForge ${MINECRAFT}.`,
      );
    }
    const f = v.files.find((x) => x.primary) ?? v.files[0];
    if (!f?.filename.endsWith(".jar")) throw new Fallo(`${info.title} no tiene un archivo que se pueda instalar.`);
    if (f.size > MAX_TAMANO) throw new Fallo(`${info.title} pesa demasiado.`);

    const necesita = [];
    for (const d of v.dependencies) {
      if (d.dependency_type === "incompatible" && d.project_id) incompatibles.push([p.id, d.project_id, info.title]);
      if (d.dependency_type !== "required") continue;
      const id = d.project_id ?? (d.version_id && (await modrinth(`/version/${d.version_id}`)).project_id);
      if (!id) throw new Fallo(`${info.title} necesita ${d.file_name ?? "otro mod"}, que no está en Modrinth.`);
      necesita.push(id);
      pendientes.push({ id, version: d.version_id, servidor, cliente, para: info.title });
    }
    plan.set(p.id, {
      proyecto: p.id, slug: info.slug, titulo: info.title, version: v.version_number,
      archivo: f.filename, url: f.url, sha1: f.hashes.sha1, sha512: f.hashes.sha512, tamano: f.size,
      servidor, cliente, necesita, elegido: !p.para,
    });
    if (plan.size > MAX_TOTAL) throw new Fallo("Son demasiados mods de una vez.");
  }

  for (const [, otro, titulo] of incompatibles) {
    const choca = plan.get(otro) ?? instalados.get(otro);
    if (choca) throw new Fallo(`${titulo} no es compatible con ${choca.titulo}.`);
  }
  const mods = [...plan.values()];
  return { mods, reinicio: mods.some((m) => m.servidor && !instalados.get(m.proyecto)?.servidor) };
}

/** Lo que ve el launcher de un plan. */
const resumen = ({ mods, reinicio }) => ({
  reinicio,
  mods: mods.map(({ titulo, version, servidor, cliente, elegido, tamano }) => ({ titulo, version, servidor, cliente, elegido: !!elegido, tamano })),
});

function trabajo() {
  const hecho = leer(path.join(CONFIG, "estado.json"), null);
  const nueva = leer(peticion, null);
  if (nueva && nueva.id !== hecho?.id) {
    return { id: nueva.id, por: nueva.por, titulos: nueva.titulos, fase: "espera", mensaje: "Petición recibida", activo: true };
  }
  return hecho && { ...hecho, activo: !!nueva };
}

function pack() {
  const servidor = fs.readFileSync(path.join(CONFIG, "ip"), "utf8").trim();
  return {
    name: "FiscoLauncher",
    minecraft: MINECRAFT,
    loader: { type: "neoforge", version: NEOFORGE },
    server: { host: servidor, port: 25565 },
    mods: lista()
      .filter((m) => m.cliente)
      .map((m) => ({ file: m.archivo, url: m.url, sha1: m.sha1, size: m.tamano })),
  };
}

function quien(req) {
  const clave = /^Bearer ([\w-]{20,100})$/.exec(req.headers.authorization ?? "")?.[1];
  const resumenClave = clave && createHash("sha256").update(clave).digest("hex");
  const persona = Object.entries(leer(path.join(CONFIG, "claves.json"), {})).find(([, h]) => h === resumenClave);
  if (!persona) throw new Fallo("Tu código ya no sirve. Pide otro al dueño del servidor.", 401);
  return persona[0];
}

async function cuerpo(req) {
  let texto = "";
  for await (const trozo of req) {
    texto += trozo;
    if (texto.length > 10_000) throw new Fallo("Petición demasiado grande.", 413);
  }
  let ids;
  try {
    ids = JSON.parse(texto).proyectos;
  } catch {
    // Se rechaza justo debajo.
  }
  if (!Array.isArray(ids) || !ids.length || !ids.every((x) => typeof x === "string" && ID.test(x))) throw new Fallo("Petición no válida.");
  if (ids.length > MAX_ELEGIDOS) throw new Fallo(`Se pueden añadir como mucho ${MAX_ELEGIDOS} mods de una vez.`);
  return [...new Set(ids)].map((id) => ({ id }));
}

const ocupado = () => {
  if (fs.existsSync(peticion)) throw new Fallo("Ya se están añadiendo otros mods. Espera a que termine.", 409);
};

function pedir(por, plan) {
  const id = randomUUID();
  const titulos = plan.filter((m) => m.elegido).map((m) => m.titulo);
  const mods = plan.map(({ elegido, ...m }) => m);
  const tmp = path.join(COLA, `${id}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify({ id, por, titulos, mods }));
  try {
    // link() falla si ya hay una petición: dos personas a la vez no se pisan.
    fs.linkSync(tmp, peticion);
  } catch {
    ocupado();
    throw new Error("No se pudo guardar la petición");
  } finally {
    fs.unlinkSync(tmp);
  }
  console.log(`${por} añade: ${titulos.join(", ")}`);
  return id;
}

/**
 * Para el dueño: pide de golpe una lista con una línea "mod" o "mod:versión" por mod.
 * Se salta los que ya están. La lanza servidor.sh, no se puede hacer desde internet.
 */
async function importar(texto) {
  const instalados = new Set([...DE_SERIE, ...lista().map((m) => m.proyecto)]);
  const elegidos = [];
  for (const linea of texto.split("\n").map((l) => l.replace(/#.*/, "").trim()).filter(Boolean)) {
    const [, slug, version] = /^([\w!@$().+-]+)(?::([\w.+-]+))?$/.exec(linea) ?? [];
    if (!slug) throw new Fallo(`No entiendo esta línea: ${linea}`);
    const { id } = await modrinth(`/project/${encodeURIComponent(slug)}`).catch((e) => {
      throw new Fallo(`${slug}: ${e.message}`);
    });
    if (!instalados.has(id)) elegidos.push({ id, version });
    instalados.add(id);
  }
  if (!elegidos.length) return console.log("Todos esos mods ya están.");
  ocupado();
  const { mods } = await planear(elegidos);
  pedir("dueño", mods);
  console.log(`Pedidos ${mods.length} mods.`);
}

const rutas = {
  "GET /pack.json": () => pack(),
  "GET /estado": (req) => ({
    nombre: quien(req),
    mods: lista().map(({ proyecto, titulo, por }) => ({ proyecto, titulo, por })),
    trabajo: trabajo(),
  }),
  "POST /revisar": async (req) => {
    quien(req);
    return resumen(await planear(await cuerpo(req)));
  },
  "POST /mods": async (req) => {
    const por = quien(req);
    const ids = await cuerpo(req);
    ocupado();
    const plan = await planear(ids);
    return { id: pedir(por, plan.mods) };
  },
};

async function atender(req, res) {
  const responder = (codigo, datos) => {
    const texto = JSON.stringify(datos);
    res.writeHead(codigo, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", Connection: "close" });
    res.end(texto);
  };
  try {
    const ruta = rutas[`${req.method} ${req.url.split("?")[0]}`];
    if (!ruta) throw new Fallo("No existe.", 404);
    responder(200, await ruta(req));
  } catch (e) {
    if (!(e instanceof Fallo)) console.error(e);
    responder(e.codigo && e instanceof Fallo ? e.codigo : 500, { error: e instanceof Fallo ? e.message : "Ha fallado algo en el servidor de mods." });
  }
}

function publicar() {
  const servidor = https.createServer(
    { cert: fs.readFileSync(path.join(CONFIG, "cert.pem")), key: fs.readFileSync(path.join(CONFIG, "key.pem")), minVersion: "TLSv1.2", handshakeTimeout: 10_000 },
    atender,
  );
  servidor.maxConnections = 200;
  servidor.headersTimeout = 10_000;
  servidor.requestTimeout = 20_000;
  servidor.listen(Number(PUERTO), () => console.log(`Servicio de mods en el puerto ${PUERTO}`));
  process.on("SIGTERM", () => process.exit(0));
}

if (process.argv[2] === "importar") {
  importar(fs.readFileSync(0, "utf8")).catch((e) => {
    console.error(e instanceof Fallo ? e.message : e);
    process.exit(1);
  });
} else {
  publicar();
}
