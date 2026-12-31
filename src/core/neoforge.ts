import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import { downloadAll, fetchText, type ProgressFn } from "./download";
import { GamePaths } from "./paths";

const MAVEN = "https://maven.neoforged.net/releases/net/neoforged/neoforge";

export function neoforgeInstallerUrl(version: string): string {
  return `${MAVEN}/${version}/neoforge-${version}-installer.jar`;
}

/**
 * Instala NeoForge con su instalador oficial en modo consola y devuelve el id de la versión.
 * Requiere que el jar vanilla ya esté descargado.
 */
export async function installNeoForge(
  paths: GamePaths,
  version: string,
  java: string,
  onProgress?: ProgressFn,
): Promise<string> {
  const id = `neoforge-${version}`;
  // El instalador escribe el JSON antes de terminar, así que su existencia no basta para darlo por instalado.
  const marker = path.join(paths.versionDir(id), ".instalado");
  try {
    await fs.access(marker);
    await fs.access(paths.versionJson(id));
    return id;
  } catch {
    // Falta o se quedó a medias: se instala.
  }

  const label = "Instalando NeoForge (puede tardar unos minutos)";
  onProgress?.(0, 0, label);
  const url = neoforgeInstallerUrl(version);
  const sha1 = (await fetchText(`${url}.sha1`)).trim().slice(0, 40);
  const jar = path.join(paths.installers, `neoforge-${version}-installer.jar`);
  await downloadAll([{ url, dest: jar, sha1 }], label);

  // El instalador se niega a trabajar en una carpeta sin este archivo del launcher oficial.
  const profiles = path.join(paths.root, "launcher_profiles.json");
  await fs.writeFile(profiles, JSON.stringify({ profiles: {} }), { flag: "wx" }).catch((e: NodeJS.ErrnoException) => {
    if (e.code !== "EEXIST") throw e;
  });

  await runInstaller(java, jar, paths);
  await fs.access(paths.versionJson(id)).catch(() => {
    throw new Error(`El instalador de NeoForge terminó, pero no creó la versión ${id}`);
  });
  await fs.writeFile(marker, "");
  await fs.rm(jar, { force: true });
  return id;
}

async function runInstaller(java: string, jar: string, paths: GamePaths): Promise<void> {
  const logFile = path.join(paths.logs, "neoforge-installer.log");
  await fs.mkdir(paths.logs, { recursive: true });
  const { code, output } = await new Promise<{ code: number | null; output: string }>((resolve, reject) => {
    const child = spawn(java, ["-jar", jar, "--installClient", path.resolve(paths.root)], {
      cwd: paths.installers,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    child.stdout.on("data", (d) => (output += d));
    child.stderr.on("data", (d) => (output += d));
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, output }));
  });
  await fs.writeFile(logFile, output);
  if (code !== 0) {
    const tail = output.trim().split("\n").slice(-3).join("\n");
    throw new Error(`El instalador de NeoForge falló (código ${code}). Registro: ${logFile}\n${tail}`);
  }
}
