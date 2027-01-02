"use strict";
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test, beforeEach, afterEach } = require("node:test");

const { offlineUuid } = require("../dist/core/auth");
const { prepareGame } = require("../dist/core/game");
const { ensureJava, runtimePlatform, RUNTIMES_URL } = require("../dist/core/java");
const { buildCommand } = require("../dist/core/launch");
const { loadManifest, syncMods, validateManifest } = require("../dist/core/modpack");
const { neoforgeInstallerUrl } = require("../dist/core/neoforge");
const { GamePaths } = require("../dist/core/paths");
const { installShader, withIris } = require("../dist/core/shaders");
const { configureDistantHorizons, withDistantHorizons } = require("../dist/core/distanthorizons");
const { normalizeSettings, serverAddress } = require("../dist/core/settings");

const sha1 = (s) => createHash("sha1").update(s).digest("hex");
const realFetch = globalThis.fetch;
let web, hits, paths;

/** Publica un contenido en la "web" falsa y devuelve su ficha de descarga. */
function publish(url, body) {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  web[url] = text;
  return { url, sha1: sha1(text), size: Buffer.byteLength(text) };
}

beforeEach(() => {
  web = {};
  hits = [];
  paths = new GamePaths(fs.mkdtempSync(path.join(os.tmpdir(), "fisco-")));
  globalThis.fetch = async (url) => {
    hits.push(url);
    return url in web ? new Response(web[url]) : new Response("", { status: 404 });
  };
});
afterEach(() => {
  globalThis.fetch = realFetch;
  fs.rmSync(paths.root, { recursive: true, force: true });
});

function publishMinecraft() {
  const version = {
    id: "1.21.1",
    type: "release",
    mainClass: "net.minecraft.client.main.Main",
    javaVersion: { component: "java-runtime-delta", majorVersion: 21 },
    assets: "17",
    assetIndex: { id: "17", ...publish("https://m/index.json", { objects: { a: { hash: publish("https://m/a", "sonido").sha1, size: 6 } } }) },
    downloads: { client: publish("https://m/client.jar", "cliente") },
    libraries: [
      { name: "org.ow2.asm:asm:9.3", downloads: { artifact: { path: "asm-9.3.jar", ...publish("https://m/asm93", "asm viejo") } } },
    ],
    arguments: {
      jvm: ["-cp", "${classpath}"],
      game: ["--username", "${auth_player_name}", { rules: [{ action: "allow", features: { is_quick_play_multiplayer: true } }], value: ["--quickPlayMultiplayer", "${quickPlayMultiplayer}"] }],
    },
  };
  web[`https://resources.download.minecraft.net/${sha1("sonido").slice(0, 2)}/${sha1("sonido")}`] = "sonido";
  const entry = publish("https://m/1.21.1.json", version);
  publish("https://piston-meta.mojang.com/mc/game/version_manifest_v2.json", { versions: [{ id: "1.21.1", ...entry }] });
}

/** Un "java" de mentira que hace lo que haría el instalador de NeoForge. */
function fakeJava(exitCode = 0) {
  const json = {
    id: "neoforge-21.1.1", inheritsFrom: "1.21.1", type: "release", mainClass: "cpw.mods.bootstraplauncher.BootstrapLauncher",
    libraries: [{ name: "org.ow2.asm:asm:9.8", downloads: { artifact: { path: "asm-9.8.jar", ...publish("https://m/asm98", "asm nuevo") } } }],
    arguments: { jvm: ["-DignoreList=${version_name}.jar"], game: ["--fml.neoForgeVersion", "21.1.1"] },
  };
  const file = path.join(paths.root, "java-falso");
  fs.writeFileSync(file, `#!/bin/sh
echo "$@" >> "$4/llamadas.txt"
test -f "$4/launcher_profiles.json" || exit 9
test -f "$4/versions/1.21.1/1.21.1.jar" || exit 8
mkdir -p "$4/versions/neoforge-21.1.1"
cat > "$4/versions/neoforge-21.1.1/neoforge-21.1.1.json" <<'FIN'
${JSON.stringify(json)}
FIN
exit ${exitCode}
`, { mode: 0o755 });
  const url = neoforgeInstallerUrl("21.1.1");
  web[`${url}.sha1`] = publish(url, "instalador").sha1;
  return file;
}

const pack = { name: "p", minecraft: "1.21.1", loader: { type: "neoforge", version: "21.1.1" }, mods: [] };

test("el UUID sin cuenta coincide con el del servidor", () => {
  // UUID.nameUUIDFromBytes("OfflinePlayer:Notch") en Java
  assert.equal(offlineUuid("Notch"), "b50ad385829d3141a2167e7d7539ba7f");
});

test("NeoForge: instala, monta el comando y no repite la instalación", { skip: process.platform === "win32" }, async () => {
  publishMinecraft();
  const javaPath = fakeJava();
  const { version } = await prepareGame({ paths, pack, syncMods: false, javaPath });
  assert.equal(version.id, "neoforge-21.1.1");

  const { args } = buildCommand({ paths, version, profile: { name: "Pablo", uuid: "u", accessToken: "0", userType: "legacy" }, server: "h:1" });
  const cp = args[args.indexOf("-cp") + 1].split(path.delimiter).map((f) => path.basename(f));
  assert.deepEqual(cp, ["asm-9.8.jar", "neoforge-21.1.1.jar"], "gana la librería de NeoForge y el cliente lleva el nombre que NeoForge ignora");
  assert.ok(args.includes("-DignoreList=neoforge-21.1.1.jar"));
  assert.equal(args[args.indexOf("--quickPlayMultiplayer") + 1], "h:1");
  assert.equal(fs.readFileSync(paths.versionJar(version.id), "utf8"), "cliente");

  hits = [];
  await prepareGame({ paths, pack, syncMods: false, javaPath });
  assert.deepEqual(hits, [], "la segunda vez no necesita internet");
  assert.equal(fs.readFileSync(path.join(paths.root, "llamadas.txt"), "utf8").trim().split("\n").length, 1);
});

test("NeoForge: si el instalador falla a medias, se reintenta", { skip: process.platform === "win32" }, async () => {
  publishMinecraft();
  await assert.rejects(prepareGame({ paths, pack, syncMods: false, javaPath: fakeJava(1) }), /instalador de NeoForge falló/);
  await prepareGame({ paths, pack, syncMods: false, javaPath: fakeJava(0) });
});

function publishJava(files) {
  const manifest = publish("https://m/java.json", { files });
  publish(RUNTIMES_URL, { [runtimePlatform()]: { "java-runtime-delta": [{ manifest }] } });
}

test("Java: descarga, permisos y enlaces", { skip: process.platform !== "linux" }, async () => {
  publishJava({
    bin: { type: "directory" },
    "bin/java": { type: "file", executable: true, downloads: { raw: publish("https://m/java", "binario") } },
    "legal/a/LICENSE": { type: "file", downloads: { raw: publish("https://m/lic", "licencia") } },
    "legal/b/LICENSE": { type: "link", target: "../a/LICENSE" },
  });
  const java = await ensureJava(paths, "java-runtime-delta");
  assert.ok(fs.statSync(java).mode & 0o100);
  assert.equal(fs.readFileSync(path.join(path.dirname(java), "../legal/b/LICENSE"), "utf8"), "licencia");
  hits = [];
  await ensureJava(paths, "java-runtime-delta");
  assert.deepEqual(hits, []);
});

test("Java: rechaza rutas fuera de su carpeta", { skip: !runtimePlatform() }, async () => {
  publishJava({ "../../fuera": { type: "file", downloads: { raw: publish("https://m/x", "x") } } });
  await assert.rejects(ensureJava(paths, "java-runtime-delta"), /Ruta no válida/);
});

test("mods: descarga los que faltan, borra los que sobran y comprueba el SHA1", async () => {
  fs.mkdirSync(paths.mods);
  fs.writeFileSync(path.join(paths.mods, "viejo.jar"), "");
  const mod = { file: "nuevo.jar", ...publish("https://m/nuevo.jar", "mod") };
  await syncMods(paths, validateManifest({ ...pack, mods: [mod] }));
  assert.deepEqual(fs.readdirSync(paths.mods), ["nuevo.jar"]);
  await assert.rejects(syncMods(paths, { ...pack, mods: [{ ...mod, file: "otro.jar", sha1: "0".repeat(40) }] }), /SHA1/);
});

test("Distant Horizons: se añade una vez, solo en 1.21.1, y respeta la configuración del jugador", async () => {
  const con = withDistantHorizons({ ...pack, minecraft: "1.21.1", mods: [] });
  assert.match(con.mods[0].file, /^DistantHorizons-/);
  assert.equal(withDistantHorizons(con), con);
  assert.throws(() => withDistantHorizons({ ...pack, minecraft: "1.21.4", mods: [] }), /Desactívalo en Ajustes/);
  const config = path.join(paths.root, "config", "DistantHorizons.toml");
  await configureDistantHorizons(paths);
  assert.match(fs.readFileSync(config, "utf8"), /enableAutoUpdater = false/);
  fs.writeFileSync(config, "otra = 1");
  await configureDistantHorizons(paths);
  assert.equal(fs.readFileSync(config, "utf8"), "otra = 1");
});

test("shaders: Iris solo si se activa, y respeta el shader que elija el jugador", async () => {
  const sodium = { file: "sodium-neoforge-0.8.15+mc1.21.1.jar", url: "https://m/sodium.jar", sha1: "0".repeat(40) };
  const con = withIris({ ...pack, mods: [sodium] });
  assert.deepEqual(con.mods.map((m) => m.file.split("-")[0]), ["sodium", "iris"]);
  assert.equal(withIris(con), con, "si el servidor ya trae Iris, no se repite");
  assert.throws(() => withIris(pack), /Desactívalos en Ajustes/);

  const config = path.join(paths.root, "config", "iris.properties");
  fs.mkdirSync(path.dirname(config));
  fs.writeFileSync(config, "shaderPack=otro.zip");
  await installShader(paths);
  assert.equal(fs.readFileSync(config, "utf8"), "shaderPack=otro.zip");
  assert.deepEqual(hits, []);
});

test("manifiesto: rechaza datos peligrosos o incompletos", () => {
  const mod = { file: "a.jar", url: "https://m/a.jar", sha1: "0".repeat(40) };
  validateManifest({ ...pack, mods: [mod] });
  for (const bad of [
    { mods: [{ ...mod, file: "../a.jar" }] }, { mods: [{ ...mod, file: "..\\a.jar" }] }, { mods: [{ ...mod, url: "file:///a.jar" }] },
    { mods: [{ ...mod, sha1: undefined }] }, { mods: [mod, mod] }, { mods: undefined }, { minecraft: "../1" },
    { loader: { type: "neoforge", version: "../../x" } }, { server: { host: "a b" } }, { server: { host: "a", port: 0 } },
  ]) assert.throws(() => validateManifest({ ...pack, ...bad }), /no es válido/, JSON.stringify(bad));
});

test("manifiesto: usa la copia guardada solo para la misma dirección", async () => {
  publish("https://m/pack.json", pack);
  await loadManifest(paths, "https://m/pack.json");
  web = {};
  assert.equal((await loadManifest(paths, "https://m/pack.json")).name, "p");
  await assert.rejects(loadManifest(paths, "https://m/otro.json"), /404/);
});

test("ajustes: valores por defecto, límites y servidor", () => {
  const s = normalizeSettings({ memoryMb: 99999, username: " Pablo " }, 8192);
  assert.deepEqual(s, { username: "Pablo", memoryMb: 8192, joinServer: true, shaders: false, distantHorizons: false, server: "", manifestUrl: "" });
  const withServer = { ...pack, server: { host: "mc.x.es" } };
  assert.equal(serverAddress(s, withServer), "mc.x.es:25565");
  assert.equal(serverAddress({ ...s, server: "otro" }, withServer), "otro");
  assert.equal(serverAddress({ ...s, joinServer: false }, withServer), undefined);
  assert.equal(serverAddress(s, pack), undefined);
});
