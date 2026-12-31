"use strict";
const assert = require("node:assert/strict");
const { execFileSync, spawn } = require("node:child_process");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test, before, after, beforeEach } = require("node:test");

const { addMods, manifestFromCode, parseCode, reviewMods, serverStatus } = require("../dist/core/addmods");
const { loadManifest } = require("../dist/core/modpack");
const { GamePaths } = require("../dist/core/paths");
const { manifestAddress, normalizeSettings } = require("../dist/core/settings");

const openssl = (() => {
  try {
    execFileSync("openssl", ["version"]);
    return true;
  } catch {
    return false;
  }
})();
const KEY = "clave-de-prueba-de-sobra-larga";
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

let dir, child, code;
const lista = (mods) => fs.writeFileSync(path.join(dir, "lista", "mods.json"), JSON.stringify(mods));
const peticion = () => path.join(dir, "cola", "peticion.json");

before(async () => {
  if (!openssl) return;
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "fisco-mods-"));
  for (const d of ["config", "lista", "cola"]) fs.mkdirSync(path.join(dir, d));
  const c = (f) => path.join(dir, "config", f);
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", "/CN=prueba", "-keyout", c("key.pem"), "-out", c("cert.pem")], { stdio: "ignore" });
  const der = execFileSync("openssl", ["x509", "-in", c("cert.pem"), "-outform", "DER"]);
  fs.writeFileSync(c("ip"), "10.0.0.1\n");
  fs.writeFileSync(c("claves.json"), JSON.stringify({ Amigo: createHash("sha256").update(KEY).digest("hex") }));
  fs.writeFileSync(path.join(dir, "falso.js"), FAKE);
  code = `https://127.0.0.1:${PORT}/#sha256=${createHash("sha256").update(der).digest("hex")}&clave=${KEY}`;
  child = spawn(process.execPath, ["-r", path.join(dir, "falso.js"), path.join(__dirname, "..", "servidor", "vm", "mods-web.js")], {
    env: { ...process.env, CONFIG: path.join(dir, "config"), LISTA: path.join(dir, "lista"), COLA: path.join(dir, "cola"), PUERTO: String(PORT), MINECRAFT: "1.21.1", NEOFORGE: "21.1.269" },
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
  fs.rmSync(peticion(), { force: true });
});
const web = (name, fn) => test(name, { skip: !openssl && "falta openssl" }, fn);

web("cada mod va solo donde hace falta, con sus dependencias", async () => {
  const donde = async (...n) => Object.fromEntries((await reviewMods(code, n.map(pid))).mods.map((m) => [m.titulo, [m.servidor, m.cliente, m.elegido]]));
  assert.deepEqual(await donde("ambos"), { ambos: [true, true, true], libreria: [true, true, false] });
  assert.deepEqual(await donde("soloservidor"), { soloservidor: [true, false, true], libreria: [true, false, false] });
  assert.deepEqual(await donde("grafico", "soloservidor"), {
    grafico: [false, true, true], soloservidor: [true, false, true], libreria: [true, true, false],
  });
  const plan = await reviewMods(code, [pid("grafico")]);
  assert.equal(plan.reinicio, false);
  assert.equal(plan.mods[0].version, "release");
});

web("una dependencia que solo tenían los jugadores se lleva también al servidor", async () => {
  lista([{ proyecto: pid("libreria"), titulo: "libreria", archivo: "l.jar", servidor: false, cliente: true, necesita: [] }]);
  const plan = await reviewMods(code, [pid("ambos")]);
  assert.equal(plan.reinicio, true);
  assert.deepEqual(plan.mods.map((m) => [m.titulo, m.servidor]), [["ambos", true], ["libreria", true]]);
});

web("rechaza lo que no se puede instalar", async () => {
  await assert.rejects(reviewMods(code, [pid("fabric")]), /fabric no tiene versión para NeoForge 1\.21\.1/);
  await assert.rejects(reviewMods(code, [pid("pidefabric")]), /pidefabric necesita fabric/);
  await assert.rejects(reviewMods(code, [pid("ambos"), pid("enemigo")]), /no es compatible/);
  await assert.rejects(reviewMods(code, ["../../aa"]), /no válida/);
  await assert.rejects(reviewMods(code, Array(11).fill(pid("ambos"))), /como mucho 10/);
  lista([{ proyecto: pid("ambos"), titulo: "ambos", servidor: true, cliente: true, necesita: [] }]);
  await assert.rejects(addMods(code, [pid("ambos")]), /ya está añadido/);
});

web("deja una sola petición y avisa de que está en marcha", async () => {
  const r = await Promise.allSettled([addMods(code, [pid("ambos")]), addMods(code, [pid("libreria")])]);
  assert.deepEqual(r.map((x) => x.status).sort(), ["fulfilled", "rejected"]);
  const p = JSON.parse(fs.readFileSync(peticion(), "utf8"));
  assert.equal(p.por, "Amigo");
  assert.deepEqual(fs.readdirSync(path.join(dir, "cola")), ["peticion.json"]);
  assert.equal((await serverStatus(code)).trabajo.activo, true);
});

web("sin la clave o la huella correctas no se entra", async () => {
  await assert.rejects(serverStatus(code.slice(0, -1)), /ya no sirve/);
  await assert.rejects(addMods(code.slice(0, -1), [pid("ambos")]), /ya no sirve/);
  await assert.rejects(serverStatus(code.replace(/sha256=./, (x) => x.slice(0, -1) + (x.endsWith("0") ? "1" : "0"))), /no es el servidor esperado/);
  assert.equal(fs.existsSync(peticion()), false);
});

web("la lista para los launchers no lleva los mods que son solo del servidor", async () => {
  const mod = (n, cliente) => ({ archivo: `${n}.jar`, url: `https://cdn.modrinth.com/${n}.jar`, sha1: "a".repeat(40), tamano: 5, servidor: true, cliente });
  lista([mod("a", true), mod("b", false)]);
  const paths = new GamePaths(path.join(dir, "juego"));
  const pack = await loadManifest(paths, manifestFromCode(code));
  assert.deepEqual(pack.mods.map((m) => m.file), ["a.jar"]);
  assert.deepEqual(pack.server, { host: "10.0.0.1", port: 25565 });
});

test("código de acceso y dirección de la lista", () => {
  const good = `https://1.2.3.4:8443/#sha256=${"A".repeat(64)}&clave=abc`;
  assert.equal(parseCode(` ${good} `).key, "abc");
  for (const bad of ["", "hola", "https://1.2.3.4:8443/", good.replace("https", "http"), good.replace("&clave=abc", "")]) {
    assert.throws(() => parseCode(bad), /código no es válido/);
  }
  const s = normalizeSettings({ modCode: good });
  assert.equal(manifestAddress(s, { manifestUrl: "" }), `https://1.2.3.4:8443/pack.json#sha256=${"a".repeat(64)}`);
  assert.equal(manifestAddress(s, { manifestUrl: "https://serie" }), "https://serie");
});
