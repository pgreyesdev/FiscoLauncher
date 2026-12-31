/**
 * Lanzador de prueba por terminal, antes de tener interfaz.
 *   npm run cli -- --user Pablo --version 1.21.1 [--dir ./.minecraft-test] [--server ip:25565] [--java ruta]
 */
import path from "node:path";
import { offlineProfile } from "./core/auth";
import { launch } from "./core/launch";
import { installVersion } from "./core/minecraft";
import { GamePaths } from "./core/paths";

function arg(name: string, def?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
}

async function main() {
  const user = arg("user");
  if (!user) throw new Error("Falta --user <nombre>");
  const paths = new GamePaths(path.resolve(arg("dir", ".minecraft-test")!));
  const version = await installVersion(paths, arg("version", "1.21.1")!, (d, t, label) => {
    process.stdout.write(`\r${label}: ${d}/${t}   `);
    if (d === t) process.stdout.write("\n");
  });
  const child = launch({ paths, version, profile: offlineProfile(user), server: arg("server"), javaPath: arg("java") });
  child.on("exit", (code) => console.log(`Minecraft cerrado (código ${code})`));
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
