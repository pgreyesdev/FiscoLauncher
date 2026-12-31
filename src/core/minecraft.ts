import { promises as fs } from "node:fs";
import path from "node:path";
import AdmZip from "adm-zip";
import { downloadAll, fetchJson, type DownloadTask, type ProgressFn } from "./download";
import { GamePaths, mavenPath } from "./paths";
import { rulesAllow } from "./rules";
import type { Library, VersionJson } from "./types";

const MANIFEST_URL = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";
const RESOURCES_URL = "https://resources.download.minecraft.net";

interface VersionManifest {
  versions: { id: string; url: string; sha1: string }[];
}

/** Descarga (si hace falta) y lee el JSON de una versión vanilla. */
export async function getVanillaJson(paths: GamePaths, id: string): Promise<VersionJson> {
  const file = paths.versionJson(id);
  try {
    return JSON.parse(await fs.readFile(file, "utf8"));
  } catch {
    const manifest = await fetchJson<VersionManifest>(MANIFEST_URL);
    const entry = manifest.versions.find((v) => v.id === id);
    if (!entry) throw new Error(`La versión ${id} no existe`);
    await downloadAll([{ url: entry.url, dest: file, sha1: entry.sha1 }], "versión");
    return JSON.parse(await fs.readFile(file, "utf8"));
  }
}

/**
 * Lee una versión y, si hereda de otra (caso de NeoForge), la fusiona con su padre.
 * Las librerías del hijo van primero para que tengan prioridad en el classpath.
 */
export async function resolveVersion(paths: GamePaths, id: string): Promise<VersionJson> {
  const own: VersionJson = JSON.parse(await fs.readFile(paths.versionJson(id), "utf8"));
  if (!own.inheritsFrom) return own;
  const parent = await getVanillaJson(paths, own.inheritsFrom);
  return {
    ...parent,
    ...own,
    libraries: [...own.libraries, ...parent.libraries],
    arguments: {
      game: [...(parent.arguments?.game ?? []), ...(own.arguments?.game ?? [])],
      jvm: [...(parent.arguments?.jvm ?? []), ...(own.arguments?.jvm ?? [])],
    },
    downloads: parent.downloads,
    assetIndex: parent.assetIndex,
    assets: parent.assets,
    logging: own.logging ?? parent.logging,
    javaVersion: own.javaVersion ?? parent.javaVersion,
  };
}

export function activeLibraries(v: VersionJson): Library[] {
  return v.libraries.filter((l) => rulesAllow(l.rules));
}

export function libraryFile(paths: GamePaths, lib: Library): string {
  const rel = lib.downloads?.artifact?.path ?? mavenPath(lib.name);
  return path.join(paths.libraries, rel);
}

function libraryTasks(paths: GamePaths, v: VersionJson): DownloadTask[] {
  const tasks: DownloadTask[] = [];
  for (const lib of activeLibraries(v)) {
    const a = lib.downloads?.artifact;
    if (a?.url) {
      tasks.push({ url: a.url, dest: libraryFile(paths, lib), sha1: a.sha1, size: a.size });
    } else if (lib.url) {
      tasks.push({ url: lib.url.replace(/\/?$/, "/") + mavenPath(lib.name).split(path.sep).join("/"), dest: libraryFile(paths, lib) });
    }
  }
  return tasks;
}

async function assetTasks(paths: GamePaths, v: VersionJson): Promise<DownloadTask[]> {
  if (!v.assetIndex) return [];
  const indexFile = path.join(paths.assets, "indexes", `${v.assetIndex.id}.json`);
  await downloadAll([{ url: v.assetIndex.url, dest: indexFile, sha1: v.assetIndex.sha1 }], "índice de assets");
  const index: { objects: Record<string, { hash: string; size: number }> } = JSON.parse(await fs.readFile(indexFile, "utf8"));
  const seen = new Set<string>();
  const tasks: DownloadTask[] = [];
  for (const { hash, size } of Object.values(index.objects)) {
    if (seen.has(hash)) continue;
    seen.add(hash);
    const sub = hash.slice(0, 2);
    tasks.push({ url: `${RESOURCES_URL}/${sub}/${hash}`, dest: path.join(paths.assets, "objects", sub, hash), sha1: hash, size });
  }
  return tasks;
}

/** Extrae .dll/.so/.dylib de los jars "natives-*" en la carpeta de nativos de la versión. */
function extractNatives(paths: GamePaths, v: VersionJson): void {
  const out = paths.natives(v.id);
  for (const lib of activeLibraries(v)) {
    if (!/:natives-/.test(lib.name)) continue;
    const zip = new AdmZip(libraryFile(paths, lib));
    for (const entry of zip.getEntries()) {
      if (entry.isDirectory || entry.entryName.startsWith("META-INF")) continue;
      if (/\.(dll|so|dylib|jnilib)$/.test(entry.entryName)) {
        zip.extractEntryTo(entry, out, false, true);
      }
    }
  }
}

/** Instala todo lo necesario para jugar una versión: jar, librerías, assets y nativos. */
export async function installVersion(paths: GamePaths, id: string, onProgress?: ProgressFn): Promise<VersionJson> {
  await getVanillaJson(paths, id);
  const v = await resolveVersion(paths, id);
  const clientId = v.inheritsFrom ?? v.id;

  const base: DownloadTask[] = [];
  if (v.downloads?.client) {
    const c = v.downloads.client;
    base.push({ url: c.url, dest: paths.versionJar(clientId), sha1: c.sha1, size: c.size });
  }
  if (v.logging?.client) {
    const f = v.logging.client.file;
    base.push({ url: f.url, dest: path.join(paths.assets, "log_configs", f.id), sha1: f.sha1, size: f.size });
  }
  await downloadAll(base, "juego", onProgress);
  await downloadAll(libraryTasks(paths, v), "librerías", onProgress);
  await downloadAll(await assetTasks(paths, v), "assets", onProgress);
  extractNatives(paths, v);
  return v;
}
