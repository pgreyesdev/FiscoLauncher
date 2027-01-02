/**
 * Lanzador por terminal, útil para probar sin la interfaz.
 *   npm run cli -- --user Pablo [--dir ./.minecraft-test] [--server ip:25565] [--manifest url]
 *                  [--java ruta] [--vanilla] [--shaders] [--distant-horizons] [--install-only]
 */
import path from "node:path";
import { offlineProfile } from "./core/auth";
import { prepareGame } from "./core/game";
import { launch } from "./core/launch";
import { loadManifest } from "./core/modpack";
import { GamePaths } from "./core/paths";
import { loadConfig } from "./core/settings";

function arg(name: string, def?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
}

async function main() {
  const user = arg("user");
  if (!user) throw new Error("Falta --user <nombre>");
  const profile = offlineProfile(user);
  const paths = new GamePaths(path.resolve(arg("dir", ".minecraft-test")!));
  const config = await loadConfig(path.join(__dirname, "..", "config", "launcher.json"));
  const url = arg("manifest", config.manifestUrl);
  let pack = url ? await loadManifest(paths, url) : config.pack;
  if (process.argv.includes("--vanilla")) pack = { ...pack, loader: undefined };

  const { version, java } = await prepareGame({
    paths,
    pack,
    syncMods: !!url,
    shaders: process.argv.includes("--shaders"),
    distantHorizons: process.argv.includes("--distant-horizons"),
    javaPath: arg("java"),
    onProgress: (d, t, label) => {
      if (!t) return console.log(label);
      process.stdout.write(`\r${label}: ${d}/${t}   `);
      if (d === t) process.stdout.write("\n");
    },
  });
  if (process.argv.includes("--install-only")) return console.log(`Instalado: ${version.id}`);

  const child = launch({ paths, version, profile, server: arg("server"), javaPath: java });
  child.on("error", (e) => console.error(`No se pudo abrir Java: ${e.message}`));
  child.on("exit", (code) => console.log(`Minecraft cerrado (código ${code})`));
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
