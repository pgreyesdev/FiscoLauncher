import { promises as fs } from "node:fs";
import path from "node:path";
import { downloadAll, fetchJson, type ProgressFn } from "./download";
import { GamePaths } from "./paths";
import { parsePinned, requestPinned } from "./pinned";

/** Manifiesto que publicas tú (por ejemplo en la MV del servidor) y que el launcher lee al arrancar. */
export interface PackManifest {
  name: string;
  minecraft: string;
  loader?: { type: "neoforge"; version: string };
  server?: { host: string; port?: number };
  mods: { file: string; url: string; sha1: string; size?: number }[];
}

/**
 * Comprueba el manifiesto antes de usarlo. Las versiones y los nombres de archivo acaban
 * formando rutas en el disco del jugador, así que no se aceptan barras ni "..".
 */
export function validateManifest(data: unknown): PackManifest {
  const m = data as PackManifest;
  const fail = (why: string): never => {
    throw new Error(`El manifiesto de mods no es válido: ${why}`);
  };
  const version = /^[A-Za-z0-9][\w.+-]*$/;
  if (!m || typeof m !== "object") fail("no es un objeto JSON");
  if (typeof m.name !== "string") fail("falta name");
  if (typeof m.minecraft !== "string" || !version.test(m.minecraft)) fail("versión de minecraft");
  if (m.loader && (m.loader.type !== "neoforge" || typeof m.loader.version !== "string" || !version.test(m.loader.version))) {
    fail("loader");
  }
  if (m.server && (typeof m.server.host !== "string" || !/^[^\s/]+$/.test(m.server.host))) fail("server.host");
  if (m.server?.port !== undefined && !(Number.isInteger(m.server.port) && m.server.port > 0 && m.server.port < 65536)) {
    fail("server.port");
  }
  if (!Array.isArray(m.mods)) fail("falta la lista mods");
  const seen = new Set<string>();
  for (const x of m.mods) {
    if (typeof x?.file !== "string" || !/^[^\\/:*?"<>|\x00-\x1f]+\.jar$/.test(x.file)) fail(`nombre de mod ${x?.file}`);
    if (seen.has(x.file.toLowerCase())) fail(`mod repetido ${x.file}`);
    seen.add(x.file.toLowerCase());
    if (typeof x.url !== "string" || !/^https?:\/\//.test(x.url)) fail(`url de ${x.file}`);
    if (typeof x.sha1 !== "string" || !/^[0-9a-f]{40}$/i.test(x.sha1)) fail(`sha1 de ${x.file}`);
    x.sha1 = x.sha1.toLowerCase();
  }
  return m;
}

const cacheFile = (paths: GamePaths) => path.join(paths.root, "pack-cache.json");

/** Última copia guardada del manifiesto de esa dirección, o null. */
export async function cachedManifest(paths: GamePaths, url: string): Promise<PackManifest | null> {
  try {
    const saved = JSON.parse(await fs.readFile(cacheFile(paths), "utf8"));
    return saved.url === url ? validateManifest(saved.pack) : null;
  } catch {
    return null;
  }
}

/** Lee el manifiesto y guarda una copia, que se usa si más tarde no hay conexión con él. */
export async function loadManifest(paths: GamePaths, url: string): Promise<PackManifest> {
  let data: unknown;
  try {
    const pinned = parsePinned(url);
    data = pinned ? await requestPinned<unknown>(pinned, pinned.url.pathname + pinned.url.search) : await fetchJson<unknown>(url);
  } catch (e) {
    const saved = await cachedManifest(paths, url);
    if (!saved) throw e;
    return saved;
  }
  const pack = validateManifest(data);
  await fs.mkdir(paths.root, { recursive: true });
  await fs.writeFile(cacheFile(paths), JSON.stringify({ url, pack }));
  return pack;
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
    "Descargando mods",
    onProgress,
  );
}
