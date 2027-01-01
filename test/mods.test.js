"use strict";
const assert = require("node:assert/strict");
const { execFileSync, spawn } = require("node:child_process");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test, before, after, beforeEach } = require("node:test");

const { loadManifest } = require("../dist/core/modpack");
const { GamePaths } = require("../dist/core/paths");
const { modRequests, requestAddress, requestMod } = require("../dist/core/requestmods");

const openssl = (() => {
  try {
    execFileSync("openssl", ["version"]);
    return true;
  } catch {
    return false;
  }
})();
const PORT = 18443;
const id = (n) => n.padEnd(8, "0");

/** Modrinth de mentira, cargado en el servicio antes que su código. */
const MODS = {
  ambos: { deps: ["libreria"] },
  libreria: {},
  grafico: { server_side: "unsupported", deps: ["libreria"] },
  soloservidor: { client_side: "unsupported", deps: ["libreria"] },
  fabric: { sinVersion: true },
  pidefabric: { deps: ["fabric"] },
  enemigo: { incompatible: ["ambos"] },
};
const FAKE = `
const MODS = ${JSON.stringify(MODS)};
const id = (n) => n.padEnd(8, "0");
globalThis.fetch = async (url) => {
  const [, , , nombre, version] = new URL(url).pathname.split("/");
  const m = MODS[Object.keys(MODS).find((n) => id(n).slice(0, 8) === nombre || n === nombre)];
  if (!m) return new Response("", { status: 404 });
  const slug = Object.keys(MODS).find((n) => MODS[n] === m);
  if (!version) return Response.json({ id: id(slug).slice(0, 8), slug, title: slug, project_type: "mod", client_side: "required", server_side: "required", ...m });
  if (m.sinVersion) return Response.json([]);
  const dep = (tipo) => (n) => ({ project_id: id(n).slice(0, 8), dependency_type: tipo });
  const v = (version_type, date_published) => ({
    project_id: id(slug).slice(0, 8), version_number: version_type, version_type, date_published, loaders: ["neoforge"], game_versions: ["1.21.1"],
    dependencies: [...(m.deps ?? []).map(dep("required")), ...(m.incompatible ?? []).map(dep("incompatible"))],
    files: [{ primary: true, filename: slug + ".jar", url: "https://cdn.modrinth.com/" + slug + ".jar", size: 5, hashes: { sha1: "a".repeat(40), sha512: "b".repeat(128) } }],
  });
  return Response.json([v("beta", "2026-02-01"), v("release", "2025-01-01")]);
};`;
const pid = (n) => id(n).slice(0, 8);

let dir, child, url, huella;
const lista = (mods) => fs.writeFileSync(path.join(dir, "lista", "mods.json"), JSON.stringify(mods));
const estados = (e) => fs.writeFileSync(path.join(dir, "config", "solicitudes.json"), JSON.stringify(e));
const cola = () => fs.readdirSync(path.join(dir, "cola"));
const pedir = (mod, jugador = "Amigo") => requestMod(url, pid(mod), jugador);
const pedido = () => JSON.parse(JSON.parse(fs.readFileSync(path.join(dir, "cola", cola()[0]), "utf8")).mods);

before(async () => {
  if (!openssl) return;
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "fisco-mods-"));
  for (const d of ["config", "lista", "cola"]) fs.mkdirSync(path.join(dir, d));
  const c = (f) => path.join(dir, "config", f);
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", "/CN=prueba", "-keyout", c("key.pem"), "-out", c("cert.pem")], { stdio: "ignore" });
  const der = execFileSync("openssl", ["x509", "-in", c("cert.pem"), "-outform", "DER"]);
  fs.writeFileSync(c("ip"), "10.0.0.1\n");
  fs.writeFileSync(c("jugadores.json"), JSON.stringify(["Amigo", "Otra"]));
  fs.writeFileSync(path.join(dir, "falso.js"), FAKE);
  huella = createHash("sha256").update(der).digest("hex");
  child = spawn(process.execPath, ["-r", path.join(dir, "falso.js"), path.join(__dirname, "..", "servidor", "vm", "mods-web.js")], {
    env: { ...process.env, CONFIG: path.join(dir, "config"), LISTA: path.join(dir, "lista"), COLA: path.join(dir, "cola"), PUERTO: String(PORT), MINECRAFT: "1.21.1", NEOFORGE: "21.1.269", MAX_INTENTOS: "60", MAX_SOLICITUDES: "12" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await new Promise((resolve) => child.stdout.once("data", resolve));
});
after(() => {
  child?.kill();
  if (dir) fs.rmSync(dir, { recursive: true, force: true });
});
beforeEach(() => {
  if (!openssl) return;
  lista([]);
  estados({});
  for (const f of cola()) fs.rmSync(path.join(dir, "cola", f));
  url = `https://127.0.0.1:${PORT}/pack.json#sha256=${huella}`;
});
const web = (name, fn) => test(name, { skip: !openssl && "falta openssl" }, fn);

web("cada mod va solo donde hace falta, con sus dependencias", async () => {
  const donde = async (n) => {
    for (const f of cola()) fs.rmSync(path.join(dir, "cola", f));
    await pedir(n);
    return Object.fromEntries(pedido().map((m) => [m.titulo, [m.servidor, m.cliente, m.version]]));
  };
  assert.deepEqual(await donde("ambos"), { ambos: [true, true, "release"], libreria: [true, true, "release"] });
  assert.deepEqual(await donde("soloservidor"), { soloservidor: [true, false, "release"], libreria: [true, false, "release"] });
  assert.deepEqual(await donde("grafico"), { grafico: [false, true, "release"], libreria: [false, true, "release"] });
});

web("la solicitud queda pendiente, sin decir quién la hizo, y su id sale de los archivos", async () => {
  const { id } = await pedir("ambos");
  assert.deepEqual(cola(), [`${id}.json`]);
  const todo = await modRequests(url);
  assert.equal(JSON.stringify(todo).includes("Amigo"), false);
  const [s] = todo.solicitudes;
  assert.deepEqual([s.id, s.proyecto, s.estado], [id, pid("ambos"), "pendiente"]);
  assert.equal(createHash("sha256").update(s.mods).digest("hex").slice(0, 32), id);
});

web("no se puede repetir, insistir con lo rechazado ni pedir lo que ya está", async () => {
  const { id } = await pedir("libreria");
  await assert.rejects(pedir("libreria", "Otra"), /ya está solicitado/);
  fs.rmSync(path.join(dir, "cola", `${id}.json`));
  estados({ [id]: { estado: "rechazada", motivo: "Da ventaja", proyecto: pid("libreria"), titulo: "libreria", fecha: "" } });
  await assert.rejects(pedir("libreria"), /ya se rechazó: Da ventaja/);
  lista([{ proyecto: pid("ambos"), titulo: "ambos", servidor: true, cliente: true, necesita: [] }]);
  await assert.rejects(pedir("ambos"), /ya está añadido/);
});

web("dos personas a la vez no duplican la solicitud", async () => {
  const r = await Promise.allSettled([pedir("libreria"), pedir("libreria", "Otra")]);
  assert.deepEqual(r.map((x) => x.status).sort(), ["fulfilled", "rejected"]);
  assert.equal(cola().length, 1);
});

web("rechaza a desconocidos y lo que no se puede instalar", async () => {
  await assert.rejects(pedir("ambos", "Intruso"), /jugadores invitados/);
  await assert.rejects(requestMod(url, "../../aa", "Amigo"), /no válida/);
  await assert.rejects(pedir("fabric"), /fabric no tiene versión para NeoForge 1\.21\.1/);
  await assert.rejects(pedir("pidefabric"), /pidefabric necesita fabric/);
  lista([{ proyecto: pid("ambos"), titulo: "ambos", servidor: true, cliente: true, necesita: [] }]);
  await assert.rejects(pedir("enemigo"), /no es compatible/);
  assert.deepEqual(cola(), []);
});

web("los launchers antiguos ya no pueden añadir mods directamente", async () => {
  const { requestPinned } = require("../dist/core/pinned");
  await assert.rejects(requestPinned(requestAddress(url), "/mods", { proyectos: [pid("ambos")] }), /launcher es antiguo/);
});

web("con otra huella no se conecta", async () => {
  const otra = url.replace(/.$/, (x) => (x === "0" ? "1" : "0"));
  await assert.rejects(modRequests(otra), /no es el servidor esperado/);
  assert.throws(() => requestAddress("https://1.2.3.4/pack.json"), /no está conectado/);
});

web("la lista para los launchers no lleva los mods que son solo del servidor", async () => {
  const mod = (n, cliente) => ({ archivo: `${n}.jar`, url: `https://cdn.modrinth.com/${n}.jar`, sha1: "a".repeat(40), tamano: 5, servidor: true, cliente });
  lista([mod("a", true), mod("b", false)]);
  const pack = await loadManifest(new GamePaths(path.join(dir, "juego")), url);
  assert.deepEqual(pack.mods.map((m) => m.file), ["a.jar"]);
  assert.deepEqual(pack.server, { host: "10.0.0.1", port: 25565 });
});

web("hay un límite de solicitudes por dirección", async () => {
  let ultimo;
  for (let i = 0; i < 25 && !ultimo; i++) {
    for (const f of cola()) fs.rmSync(path.join(dir, "cola", f));
    ultimo = await pedir("libreria").then(() => null, (e) => e.message);
  }
  assert.match(ultimo, /mods al día|Demasiados intentos/);
});
