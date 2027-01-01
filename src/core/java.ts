import { promises as fs } from "node:fs";
import path from "node:path";
import { downloadAll, fetchJson, type DownloadTask, type ProgressFn } from "./download";
import { GamePaths } from "./paths";

/** Índice de los Java que publica Mojang, los mismos que usa el launcher oficial. */
export const RUNTIMES_URL =
  "https://piston-meta.mojang.com/v1/products/java-runtime/2ec0cc96c44e5a76b9c8b7c39df7210883d12871/all.json";

type RuntimeIndex = Record<string, Record<string, { manifest: { url: string; sha1: string } }[]>>;

interface RuntimeManifest {
  files: Record<
    string,
    {
      type: "file" | "directory" | "link";
      executable?: boolean;
      target?: string;
      downloads?: { raw: { url: string; sha1: string; size: number } };
    }
  >;
}

export function runtimePlatform(platform: string = process.platform, arch: string = process.arch): string | null {
  const key = `${platform}-${arch}`;
  const known: Record<string, string> = {
    "win32-x64": "windows-x64",
    "win32-arm64": "windows-arm64",
    "win32-ia32": "windows-x86",
    "darwin-x64": "mac-os",
    "darwin-arm64": "mac-os-arm64",
    "linux-x64": "linux",
    "linux-ia32": "linux-i386",
  };
  return known[key] ?? null;
}

function javaBinary(dir: string): string {
  if (process.platform === "win32") return path.join(dir, "bin", "java.exe");
  if (process.platform === "darwin") return path.join(dir, "jre.bundle", "Contents", "Home", "bin", "java");
  return path.join(dir, "bin", "java");
}

/** En Windows, javaw.exe abre el juego sin una ventana de consola detrás. */
export function windowedJava(java: string): string {
  return process.platform === "win32" ? java.replace(/java\.exe$/i, "javaw.exe") : java;
}

/** Une una ruta del manifiesto a la carpeta y rechaza las que se salgan de ella. */
function inside(root: string, ...parts: string[]): string {
  const full = path.resolve(root, ...parts);
  if (full !== root && !full.startsWith(root + path.sep)) throw new Error(`Ruta no válida en el paquete de Java: ${parts.join("/")}`);
  return full;
}

/** Devuelve la ruta a java, descargándolo la primera vez. */
export async function ensureJava(paths: GamePaths, component: string, onProgress?: ProgressFn): Promise<string> {
  const dir = path.resolve(paths.runtimes, component);
  const java = javaBinary(dir);
  const marker = path.join(dir, ".instalado");
  try {
    await fs.access(marker);
    await fs.access(java);
    return java;
  } catch {
    // Falta o se quedó a medias: se instala.
  }

  const platform = runtimePlatform();
  const index = platform ? await fetchJson<RuntimeIndex>(RUNTIMES_URL) : {};
  const entry = platform ? index[platform]?.[component]?.[0] : undefined;
  if (!entry) {
    throw new Error(`Mojang no publica Java (${component}) para este sistema (${process.platform} ${process.arch})`);
  }
  const manifestFile = path.join(paths.runtimes, `${component}.json`);
  await downloadAll([{ url: entry.manifest.url, dest: manifestFile, sha1: entry.manifest.sha1 }], "Descargando Java");
  const manifest: RuntimeManifest = JSON.parse(await fs.readFile(manifestFile, "utf8"));

  const tasks: DownloadTask[] = [];
  const links: { file: string; target: string }[] = [];
  for (const [rel, f] of Object.entries(manifest.files)) {
    const dest = inside(dir, rel);
    if (f.type === "directory") {
      await fs.mkdir(dest, { recursive: true });
    } else if (f.type === "file" && f.downloads) {
      const raw = f.downloads.raw;
      tasks.push({ url: raw.url, dest, sha1: raw.sha1, size: raw.size, executable: f.executable });
    } else if (f.type === "link" && f.target) {
      inside(dir, path.dirname(rel), f.target);
      links.push({ file: dest, target: f.target });
    }
  }
  await downloadAll(tasks, "Descargando Java", onProgress);
  for (const l of links) {
    await fs.mkdir(path.dirname(l.file), { recursive: true });
    await fs.rm(l.file, { force: true });
    await fs.symlink(l.target, l.file);
  }
  await fs.writeFile(marker, entry.manifest.sha1);
  return java;
}
