import { configureDistantHorizons, withDistantHorizons } from "./distanthorizons";
import type { ProgressFn } from "./download";
import { ensureJava } from "./java";
import { installClientJar, installVersion } from "./minecraft";
import { syncMods, type PackManifest } from "./modpack";
import { installNeoForge } from "./neoforge";
import { GamePaths } from "./paths";
import { installShader, withIris } from "./shaders";
import type { VersionJson } from "./types";

export interface PrepareOptions {
  paths: GamePaths;
  pack: PackManifest;
  /** false cuando no hay manifiesto configurado: respeta los mods que haya puesto el jugador a mano. */
  syncMods: boolean;
  /** Añade Iris y un shader en este PC. Necesita syncMods. */
  shaders?: boolean;
  /** Añade Distant Horizons en este PC. Necesita syncMods. */
  distantHorizons?: boolean;
  /** Usa este Java en vez de descargarlo. */
  javaPath?: string;
  onProgress?: ProgressFn;
}

/** Deja el juego listo para abrir: Java, Minecraft, NeoForge y mods. Lo ya instalado no se repite. */
export async function prepareGame(o: PrepareOptions): Promise<{ version: VersionJson; java: string }> {
  const { paths, onProgress } = o;
  const shaders = o.syncMods && !!o.shaders;
  const distantHorizons = o.syncMods && !!o.distantHorizons;
  let pack = o.pack;
  if (shaders) pack = withIris(pack);
  if (distantHorizons) pack = withDistantHorizons(pack);
  const vanilla = await installClientJar(paths, pack.minecraft, onProgress);
  const java = o.javaPath ?? (await ensureJava(paths, vanilla.javaVersion?.component ?? "java-runtime-delta", onProgress));
  const id = pack.loader ? await installNeoForge(paths, pack.loader.version, java, onProgress) : pack.minecraft;
  const version = await installVersion(paths, id, onProgress);
  if (o.syncMods) await syncMods(paths, pack, onProgress);
  if (shaders) await installShader(paths, onProgress);
  if (distantHorizons) await configureDistantHorizons(paths);
  return { version, java };
}
