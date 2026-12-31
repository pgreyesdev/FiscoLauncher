import { promises as fs } from "node:fs";
import path from "node:path";
import { downloadAll, fetchJson, type ProgressFn } from "./download";
import { GamePaths } from "./paths";

/** Manifiesto que publicas tú (por ejemplo en GitHub) y que el launcher lee al arrancar. */
export interface PackManifest {
  name: string;
  minecraft: string;
  loader?: { type: "neoforge"; version: string };
  server: { host: string; port: number };
  mods: { file: string; url: string; sha1: string; size?: number }[];
}

export function loadManifest(url: string): Promise<PackManifest> {
  return fetchJson<PackManifest>(url);
}

/** Deja la carpeta mods/ exactamente igual que el manifiesto: descarga lo que falta y borra lo que sobra. */
export async function syncMods(paths: GamePaths, m: PackManifest, onProgress?: ProgressFn): Promise<void> {
  await fs.mkdir(paths.mods, { recursive: true });
  const wanted = new Set(m.mods.map((x) => x.file));
  for (const f of await fs.readdir(paths.mods)) {
    if (f.endsWith(".jar") && !wanted.has(f)) await fs.rm(path.join(paths.mods, f));
  }
  await downloadAll(
    m.mods.map((x) => ({ url: x.url, dest: path.join(paths.mods, x.file), sha1: x.sha1, size: x.size })),
    "mods",
    onProgress,
  );
}
