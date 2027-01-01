"use strict";
/**
 * Solicitudes de mods de los jugadores. Antes hay que compilar (npx tsc).
 *
 *   node herramientas/solicitudes.js ver                    las muestra
 *   node herramientas/solicitudes.js incidencias            abre una incidencia de GitHub por cada una y cierra las
 *                                                           resueltas (la lanza .github/workflows/solicitudes.yml)
 *   node herramientas/solicitudes.js aceptar ID...          las apunta en servidor/mods-aceptados.json. Al llegar
 *   node herramientas/solicitudes.js rechazar ID MOTIVO     a main, el servidor lo hace en un par de minutos
 */
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { parsePinned, requestPinned } = require("../dist/core/pinned");

const MODRINTH = "https://api.modrinth.com/v2";
const ARCHIVO = path.join(__dirname, "..", "servidor", "mods-aceptados.json");
const ID = /^[0-9a-f]{32}$/;

async function modrinth(ruta, datos) {
  const res = await fetch(MODRINTH + ruta, {
    method: datos ? "POST" : "GET",
    headers: { "User-Agent": "servidor-mods/1.0", ...(datos && { "Content-Type": "application/json" }) },
    body: datos && JSON.stringify(datos),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`Modrinth respondió ${res.status}`);
  return res.json();
}

async function pedirAlServidor() {
  const url = process.env.MANIFIESTO || require("../config/launcher.json").manifestUrl;
  const direccion = parsePinned(url);
  if (!direccion) throw new Error("manifestUrl no es una dirección con huella");
  return (await requestPinned(direccion, "/solicitudes")).solicitudes;
}

/** Los textos de Modrinth los escribe cualquiera: sin formato, sin menciones y en una línea. */
const limpio = (s, max = 300) =>
  String(s).replace(/[\r\n]+/g, " ").slice(0, max).replace(/[\\|[\]<>`*_#]/g, "\\$&").replace(/@/g, "@\u200b");

/**
 * Lo que dice Modrinth de los archivos exactos de una solicitud. No se fía de lo que cuente el servidor:
 * el identificador tiene que salir de la lista de archivos, y cada archivo tiene que estar en Modrinth.
 */
async function detallar(s) {
  if (!ID.test(s.id) || createHash("sha256").update(s.mods).digest("hex").slice(0, 32) !== s.id) throw new Error(`La solicitud ${s.id} no cuadra`);
  const mods = JSON.parse(s.mods);
  const versiones = await modrinth("/version_files", { hashes: mods.map((m) => m.sha512), algorithm: "sha512" });
  const ids = mods.map((m) => versiones[m.sha512]?.project_id);
  if (ids.some((id, i) => !id || id !== mods[i].proyecto)) throw new Error(`La solicitud ${s.id} tiene un archivo que no es el de Modrinth`);
  const proyectos = new Map((await modrinth(`/projects?ids=${encodeURIComponent(JSON.stringify(ids))}`)).map((p) => [p.id, p]));
  return mods.map((m) => ({ ...m, info: proyectos.get(m.proyecto), numero: versiones[m.sha512].version_number, estable: versiones[m.sha512].version_type === "release" }));
}

function describir(s, mods) {
  const donde = (m) => (m.servidor && m.cliente ? "servidor y jugadores" : m.servidor ? "solo servidor" : "solo jugadores");
  const [principal, ...otros] = mods;
  return `**[${limpio(principal.info.title)}](https://modrinth.com/mod/${principal.proyecto})**: ${limpio(principal.info.description)}

Tipo: ${principal.info.categories.map((c) => limpio(c)).join(", ") || "sin indicar"}. ${mods.some((m) => m.servidor) ? "Hay que reiniciar el servidor." : "No hace falta reiniciar."}

| Mod | Versión | Dónde | Descargas | Publicado | Tamaño |
|---|---|---|---|---|---|
${[principal, ...otros].map((m) => `| [${limpio(m.info.title)}](https://modrinth.com/mod/${m.proyecto})${m === principal ? "" : " (necesario)"} | ${limpio(m.numero)}${m.estable ? "" : " (beta)"} | ${donde(m)} | ${m.info.downloads.toLocaleString("es")} | ${m.info.published.slice(0, 10)} | ${(m.tamano / 1e6).toFixed(1)} MB |`).join("\n")}

Solicitud \`${s.id}\`${s.estado === "fallida" ? `\n\n**Ya se intentó y falló:** ${limpio(s.motivo)}` : ""}`;
}

function gh(ruta, datos, metodo = "POST") {
  const args = ["api", `repos/${process.env.GITHUB_REPOSITORY}/${ruta}`];
  if (datos) args.push("-X", metodo, "--input", "-");
  return JSON.parse(execFileSync("gh", args, { input: datos && JSON.stringify(datos), encoding: "utf8" }));
}

async function incidencias() {
  const solicitudes = await pedirAlServidor();
  // Solo las que abrió este programa: cualquiera puede abrir una incidencia que se parezca.
  const abiertas = new Map();
  for (const i of gh("issues?state=open&creator=github-actions%5Bbot%5D&per_page=100")) {
    const id = /^<!-- solicitud:([0-9a-f]{32}) -->/.exec(i.body ?? "")?.[1];
    if (id && !i.pull_request) abiertas.set(id, i);
  }
  for (const s of solicitudes) {
    if (s.estado !== "pendiente" || abiertas.has(s.id)) continue;
    try {
      const mods = await detallar(s);
      gh("issues", { title: `Mod solicitado: ${limpio(mods[0].info.title, 80)}`, body: `<!-- solicitud:${s.id} -->\n${describir(s, mods)}` });
      console.log(`Abierta: ${s.id}`);
    } catch (e) {
      console.log(`::warning::${e.message}`);
    }
  }
  const estado = new Map(solicitudes.map((s) => [s.id, s]));
  for (const [id, i] of abiertas) {
    const s = estado.get(id);
    if (s?.estado === "pendiente" || s?.estado === "aceptada") continue;
    const texto = !s ? "La solicitud ha caducado." : s.estado === "instalada" ? "Instalado en el servidor." : s.estado === "rechazada" ? `Rechazado. ${limpio(s.motivo)}` : `No se ha podido instalar. ${limpio(s.motivo)}`;
    gh(`issues/${i.number}/comments`, { body: texto });
    gh(`issues/${i.number}`, { state: "closed", state_reason: s?.estado === "instalada" ? "completed" : "not_planned" }, "PATCH");
    console.log(`Cerrada: ${id}`);
  }
}

async function ver() {
  const lista = (await pedirAlServidor()).filter((s) => s.estado === "pendiente" || s.estado === "fallida");
  if (!lista.length) console.log("No hay solicitudes pendientes.");
  for (const s of lista) console.log(await detallar(s).then((mods) => describir(s, mods), (e) => `AVISO: ${e.message}`), "\n");
}

function decidir(cambio) {
  const d = JSON.parse(fs.readFileSync(ARCHIVO, "utf8"));
  cambio(d);
  fs.writeFileSync(ARCHIVO, JSON.stringify(d, null, 2) + "\n");
}
const valido = (id) => {
  if (!ID.test(id ?? "")) throw new Error("El identificador de una solicitud son 32 letras y números");
  return id;
};

const ordenes = {
  ver,
  incidencias,
  aceptar: async (...ids) =>
    decidir((d) => {
      for (const id of (ids.length ? ids : [""]).map(valido)) {
        delete d.rechazar[id];
        // Cada aceptación vale una vez: la segunda del mismo mod, por ejemplo si falló, se apunta como "id#2".
        const veces = d.aceptar.filter((a) => a.split("#")[0] === id).length;
        d.aceptar.push(veces ? `${id}#${veces + 1}` : id);
      }
    }),
  rechazar: async (id, ...motivo) => decidir((d) => (d.rechazar[valido(id)] = motivo.join(" "))),
};
const orden = ordenes[process.argv[2]];
if (!orden) throw new Error("Órdenes: ver, incidencias, aceptar ID..., rechazar ID MOTIVO");
orden(...process.argv.slice(3)).catch((e) => {
  // Con el servidor apagado no hay nada que revisar: no merece un correo de error cada vez.
  console.log(`::warning::${e.message}`);
  if (orden !== incidencias) process.exit(1);
});
