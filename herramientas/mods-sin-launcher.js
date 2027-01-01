"use strict";
/**
 * Para quien juega sin FiscoLauncher: convierte la lista de mods del servidor en un .mrpack, que otros
 * launchers saben importar, en una página con la versión y la descarga de cada mod, y en la web de
 * sitio/, que junta todos en un .zip. El .zip lo crea el navegador de cada jugador con las descargas de
 * Modrinth: varios mods no permiten que otros repartan su archivo, así que no se puede publicar hecho.
 * La lanza .github/workflows/mods.yml. Antes hay que compilar (npx tsc).
 *
 *   SITIO=https://… node herramientas/mods-sin-launcher.js CARPETA   (SITIO, solo si la web está activada)
 */
const { createHash } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { validateManifest } = require("../dist/core/modpack");
const { parsePinned, requestPinned } = require("../dist/core/pinned");

const MODRINTH = "https://api.modrinth.com/v2";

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

/** servers.dat (NBT sin comprimir) con el servidor ya puesto en la lista de multijugador. */
function servidores(nombre, direccion) {
  const texto = (s) => {
    const b = Buffer.from(s, "utf8");
    const largo = Buffer.alloc(2);
    largo.writeUInt16BE(b.length);
    return Buffer.concat([largo, b]);
  };
  const campo = (tipo, clave) => Buffer.concat([Buffer.from([tipo]), texto(clave)]);
  const CADENA = 8, LISTA = 9, COMPUESTO = 10;
  return Buffer.concat([
    campo(COMPUESTO, ""),
    campo(LISTA, "servers"), Buffer.from([COMPUESTO, 0, 0, 0, 1]),
    campo(CADENA, "name"), texto(nombre),
    campo(CADENA, "ip"), texto(direccion),
    Buffer.from([0, 0]),
  ]);
}

const celda = (s) => String(s).replace(/[\r\n]+/g, " ").replace(/[\\|[\]<>`*_]/g, "\\$&");

async function main(carpeta) {
  const url = process.env.MANIFIESTO || require("../config/launcher.json").manifestUrl;
  const direccion = parsePinned(url);
  if (!direccion) throw new Error("manifestUrl no es una dirección con huella");
  const pack = validateManifest(await requestPinned(direccion, direccion.url.pathname));
  if (!pack.mods.length || !pack.loader || !pack.server) throw new Error("la lista del servidor está incompleta");
  pack.mods.sort((a, b) => a.file.localeCompare(b.file, "en"));
  const huella = createHash("sha256").update(JSON.stringify(pack)).digest("hex");

  // La lista solo trae el sha1, y el formato .mrpack pide también el sha512.
  const versiones = await modrinth("/version_files", { hashes: pack.mods.map((m) => m.sha1), algorithm: "sha1" });
  const ids = [...new Set(Object.values(versiones).map((v) => v.project_id))];
  const proyectos = new Map((await modrinth(`/projects?ids=${encodeURIComponent(JSON.stringify(ids))}`)).map((p) => [p.id, p]));

  const mods = pack.mods.map((m) => {
    const version = versiones[m.sha1];
    const archivo = version?.files.find((f) => f.hashes.sha1 === m.sha1);
    if (!archivo || new URL(m.url).host !== "cdn.modrinth.com") throw new Error(`${m.file} no está en Modrinth`);
    return { ...m, archivo, version, titulo: proyectos.get(version.project_id)?.title ?? m.file };
  });

  const indice = {
    formatVersion: 1,
    game: "minecraft",
    versionId: huella.slice(0, 8),
    name: pack.name,
    files: mods.map((m) => ({
      path: `mods/${m.file}`,
      hashes: { sha1: m.sha1, sha512: m.archivo.hashes.sha512 },
      env: { client: "required", server: "unsupported" },
      downloads: [m.url],
      fileSize: m.archivo.size,
    })),
    dependencies: { minecraft: pack.minecraft, neoforge: pack.loader.version },
  };

  const ip = `${pack.server.host}:${pack.server.port ?? 25565}`;
  const v = pack.loader.version;
  const instalador = `https://maven.neoforged.net/releases/net/neoforged/neoforge/${v}/neoforge-${v}-installer.jar`;
  const dentro = path.join(carpeta, "mrpack");
  fs.mkdirSync(path.join(dentro, "overrides"), { recursive: true });
  fs.writeFileSync(path.join(dentro, "modrinth.index.json"), JSON.stringify(indice, null, 2));
  fs.writeFileSync(path.join(dentro, "overrides", "servers.dat"), servidores(pack.name, ip));
  const destino = path.resolve(carpeta, "FiscoLauncher-mods.mrpack");
  fs.rmSync(destino, { force: true });
  execFileSync("zip", ["-qrX", destino, "modrinth.index.json", "overrides"], { cwd: dentro });

  const sitio = path.join(carpeta, "sitio");
  fs.cpSync(path.join(__dirname, "..", "sitio"), sitio, { recursive: true });
  const resumen = createHash("sha256").update(huella);
  for (const f of fs.readdirSync(sitio).sort()) if (f !== "lista.json") resumen.update(fs.readFileSync(path.join(sitio, f)));
  const marca = resumen.digest("hex");
  fs.writeFileSync(path.join(sitio, "lista.json"), JSON.stringify({
    marca, minecraft: pack.minecraft, neoforge: v, instalador, servidor: ip,
    mods: mods.map((m) => ({ file: m.file, url: m.url, size: m.archivo.size, sha512: m.archivo.hashes.sha512 })),
  }));
  const web = process.env.SITIO;

  mods.sort((a, b) => a.titulo.localeCompare(b.titulo, "es"));
  const fecha = new Date().toLocaleString("es-ES", { timeZone: "Europe/Madrid", dateStyle: "long", timeStyle: "short" });
  fs.writeFileSync(path.join(carpeta, "pagina.md"), `Para jugar **sin FiscoLauncher**. Con FiscoLauncher no hace falta nada de esto.

| | |
|---|---|
| Minecraft | **${pack.minecraft}** |
| NeoForge | **${v}** · [Descargar el instalador](${instalador}) |
| Servidor | \`${ip}\` |
| Mods | **${mods.length}**, pon todos, en estas versiones |

**Con Modrinth App o Prism Launcher:** descarga \`FiscoLauncher-mods.mrpack\`, aquí abajo, e impórtalo. Instala NeoForge y los mods, y deja el servidor en la lista de multijugador.

**Con otro launcher:** abre el instalador de NeoForge, elige **Install client** y pon todos los mods en la carpeta \`mods\`. Si el instalador no se abre, instala antes [Java 21](https://adoptium.net/temurin/releases/?version=21).${web ? `

### [⬇️ Descargar todos los mods en un .zip](${web})` : ""}

Esta página se actualiza sola cuando cambian los mods del servidor. Último cambio: ${fecha}. Si un día no puedes entrar, vuelve aquí y descarga la lista nueva.

<details><summary>Lista de mods, uno a uno</summary>

| Mod | Versión | |
|---|---|---|
${mods.map((m) => `| [${celda(m.titulo)}](https://modrinth.com/project/${m.version.project_id}) | ${celda(m.version.version_number)} | [Descargar](${m.url}) |`).join("\n")}

</details>

<!-- lista:${huella}${web ? "+zip" : ""} -->
`);
  console.log(`${mods.length} mods, lista ${huella}`);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `huella=${huella}${web ? "+zip" : ""}\nmarca=${marca}\n`);
}

main(process.argv[2] ?? "mods-sin-launcher").catch((e) => {
  // Con el servidor apagado se queda lo último publicado: no merece un correo de error cada vez.
  console.log(`::warning::No se ha podido leer la lista de mods: ${e.message}`);
});
