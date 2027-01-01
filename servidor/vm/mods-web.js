"use strict";
/**
 * Servicio de mods: publica la lista para los launchers y recoge las solicitudes de los jugadores.
 * Se ve desde internet, así que no puede instalar ni aceptar nada: solo deja cada solicitud en cola/, y
 * mods.py la instala si el dueño la acepta. Sin dependencias, para no instalar nada en la máquina.
 */
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const https = require("node:https");
const path = require("node:path");

const { CONFIG = "/config", LISTA = "/lista", COLA = "/cola", PUERTO = "8443", MINECRAFT, NEOFORGE } = process.env;
const MODRINTH = "https://api.modrinth.com/v2";
/** Ya vienen con el servidor (MODRINTH_PROJECTS en compose.yml). */
const DE_SERIE = (process.env.DE_SERIE ?? "").split(",").filter(Boolean);
const MAX_PENDIENTES = 30;
/** Por dirección IP: el nombre del jugador no demuestra nada, porque se juega sin cuenta. */
const LIMITES = {
  intentos: [Number(process.env.MAX_INTENTOS ?? 20), 3600_000],
  solicitudes: [Number(process.env.MAX_SOLICITUDES ?? 5), 24 * 3600_000],
};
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
const estados = () => leer(path.join(CONFIG, "solicitudes.json"), {});
const ID_SOLICITUD = /^[0-9a-f]{32}$/;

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

/** Solicitudes sin resolver, de la más antigua a la más nueva. */
function enCola() {
  return fs
    .readdirSync(COLA)
    .filter((f) => f.endsWith(".json") && ID_SOLICITUD.test(f.slice(0, -5)))
    .map((f) => ({ id: f.slice(0, -5), ...leer(path.join(COLA, f), {}) }))
    .filter((s) => s.mods)
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
}

/**
 * Lo que se puede saber de las solicitudes. Es público, así que no dice quién pidió cada una: sin cuentas
 * de Minecraft, saber qué nombres están invitados ayudaría a entrar con el de otro.
 */
function solicitudes() {
  const hechas = estados();
  const cola = enCola();
  const ids = new Set(cola.map((s) => s.id));
  const ver = (id, s, mods) => ({
    id, proyecto: s.proyecto, titulo: s.titulo, fecha: s.fecha, estado: hechas[id]?.estado ?? "pendiente", motivo: hechas[id]?.motivo ?? "", ...(mods && { mods }),
  });
  return [
    ...cola.map((s) => ver(s.id, s, s.mods)),
    ...Object.entries(hechas).filter(([id]) => !ids.has(id)).map(([id, s]) => ver(id, s)),
  ];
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

const usos = new Map();
/** Cuenta un uso y falla si esa dirección ha llegado al límite. */
function gastar(tipo, ip) {
  const [maximo, tiempo] = LIMITES[tipo];
  const ahora = Date.now();
  if (usos.size > 10_000) usos.clear();
  const clave = `${tipo} ${ip}`;
  const recientes = (usos.get(clave) ?? []).filter((t) => ahora - t < tiempo);
  if (recientes.length >= maximo) {
    throw new Fallo(tipo === "solicitudes" ? `Solo se pueden pedir ${maximo} mods al día. Prueba mañana.` : "Demasiados intentos. Prueba dentro de un rato.", 429);
  }
  usos.set(clave, [...recientes, ahora]);
}

async function cuerpo(req) {
  let texto = "";
  for await (const trozo of req) {
    texto += trozo;
    if (texto.length > 1000) throw new Fallo("Petición demasiado grande.", 413);
  }
  let d;
  try {
    d = JSON.parse(texto);
  } catch {
    // Se rechaza justo debajo.
  }
  if (typeof d?.proyecto !== "string" || !ID.test(d.proyecto) || typeof d.jugador !== "string") throw new Fallo("Petición no válida.");
  return d;
}

/** Guarda una solicitud. Su identificador es el resumen de los archivos exactos: aceptarlo no vale para otros. */
async function solicitar({ proyecto, jugador }, ip) {
  if (!leer(path.join(CONFIG, "jugadores.json"), []).includes(jugador)) {
    throw new Fallo("Solo pueden pedir mods los jugadores invitados. Escribe tu nombre en la pestaña Jugar, igual que en el servidor.", 403);
  }
  const { mods } = await planear([{ id: proyecto }]);
  const texto = JSON.stringify(mods.map(({ elegido, ...m }) => m));
  const id = createHash("sha256").update(texto).digest("hex").slice(0, 32);
  const cola = enCola();
  const previa = estados()[id];
  if (previa?.estado === "rechazada") throw new Fallo(`Ese mod ya se rechazó${previa.motivo ? `: ${previa.motivo}` : "."}`, 409);
  if (cola.some((s) => s.id === id || s.proyecto === proyecto)) throw new Fallo("Ese mod ya está solicitado.", 409);
  if (cola.length >= MAX_PENDIENTES) throw new Fallo("Hay demasiadas solicitudes sin revisar. Prueba más adelante.", 429);
  gastar("solicitudes", ip);
  const { titulo } = mods.find((m) => m.elegido);
  const tmp = path.join(COLA, `${id}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify({ proyecto, titulo, por: jugador, fecha: new Date().toISOString(), mods: texto }));
  fs.renameSync(tmp, path.join(COLA, `${id}.json`));
  console.log(`Solicitud de ${jugador}: ${titulo}`);
  return { id };
}

/**
 * Para el dueño: prepara una lista con una línea "mod" o "mod:versión" por mod y la escribe en la salida.
 * Se salta los que ya están. La lanza mods.py, no se puede hacer desde internet.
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
  if (!elegidos.length) return console.log("[]");
  const { mods } = await planear(elegidos);
  console.log(JSON.stringify(mods));
}

const rutas = {
  "GET /pack.json": () => pack(),
  "GET /solicitudes": () => {
    const { id, titulos, fase, mensaje } = leer(path.join(CONFIG, "estado.json"), {});
    return {
      mods: lista().map(({ proyecto, titulo }) => ({ proyecto, titulo })),
      trabajo: id ? { id, titulos, fase, mensaje, activo: !["listo", "error"].includes(fase) } : null,
      solicitudes: solicitudes(),
    };
  },
  "POST /solicitar": async (req) => {
    const ip = req.socket.remoteAddress;
    gastar("intentos", ip);
    const datos = await cuerpo(req);
    // De una en una: así dos iguales no se pisan y nadie puede saturar Modrinth desde aquí.
    const turno = anterior.then(() => solicitar(datos, ip));
    anterior = turno.catch(() => undefined);
    return turno;
  },
};
let anterior = Promise.resolve();
// Lo que usaban los launchers anteriores a la 0.5.0 para añadir mods sin pedir permiso.
for (const vieja of ["GET /estado", "POST /revisar", "POST /mods"]) {
  rutas[vieja] = () => {
    throw new Fallo("Tu launcher es antiguo. Ciérralo y vuelve a abrirlo para que se actualice.", 410);
  };
}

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
