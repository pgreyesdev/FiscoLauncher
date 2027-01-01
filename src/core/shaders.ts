import { promises as fs } from "node:fs";
import path from "node:path";
import { downloadAll, type ProgressFn } from "./download";
import type { PackManifest } from "./modpack";
import { GamePaths } from "./paths";

/**
 * Shaders, solo en el PC de quien los active: el mod Iris y un shader para empezar. Las versiones son
 * fijas y están probadas con los mods del servidor; no se puede pedir ningún otro mod por esta vía.
 */
const IRIS = {
  file: "iris-neoforge-1.8.14-beta.1+mc1.21.1.jar",
  url: "https://cdn.modrinth.com/data/YL57xq9U/versions/KduFYu4t/iris-neoforge-1.8.14-beta.1%2Bmc1.21.1.jar",
  sha1: "1bd129cf7bce65d6b1c0543045f0620c98a0f885",
  size: 2540723,
};
const SHADER = {
  file: "ComplementaryReimagined_r5.10.1.zip",
  url: "https://cdn.modrinth.com/data/HVnmMxH1/versions/fokAwHpM/ComplementaryReimagined_r5.10.1.zip",
  sha1: "7fc947d1e7032616e39d6adf8a7c5e6fc171b807",
  size: 567666,
};

/** El pack con Iris añadido. Iris solo funciona con Sodium 0.8 y Minecraft 1.21.1. */
export function withIris(pack: PackManifest): PackManifest {
  if (pack.mods.some((m) => /^iris-/i.test(m.file))) return pack;
  if (pack.minecraft !== "1.21.1" || !pack.mods.some((m) => /^sodium-neoforge-0\.8\./i.test(m.file))) {
    throw new Error("Los shaders no son compatibles con los mods que tiene ahora el servidor. Desactívalos en Ajustes para poder jugar.");
  }
  return { ...pack, mods: [...pack.mods, IRIS] };
}

/** Descarga el shader y, la primera vez, lo deja elegido. Después manda lo que elija el jugador en el juego. */
export async function installShader(paths: GamePaths, onProgress?: ProgressFn): Promise<void> {
  const config = path.join(paths.root, "config", "iris.properties");
  if (await fs.stat(config).catch(() => null)) return;
  await downloadAll([{ ...SHADER, dest: path.join(paths.root, "shaderpacks", SHADER.file) }], "Descargando shaders", onProgress);
  await fs.mkdir(path.dirname(config), { recursive: true });
  await fs.writeFile(config, `enableShaders=true\nshaderPack=${SHADER.file}\n`);
}
