import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { validateManifest, type PackManifest } from "./modpack";

/** Ajustes de cada jugador. Las cadenas vacías significan "usar lo que venga de serie". */
export interface Settings {
  username: string;
  memoryMb: number;
  joinServer: boolean;
  /** Instala Iris y un shader, solo en este PC. */
  shaders: boolean;
  /** Instala Distant Horizons, solo en este PC. */
  distantHorizons: boolean;
  server: string;
  manifestUrl: string;
}

/** Valores de serie del launcher (config/launcher.json), iguales para todos los jugadores. */
export interface LauncherConfig {
  manifestUrl: string;
  pack: PackManifest;
}

export const MIN_MEMORY_MB = 2048;

export function maxMemoryMb(totalBytes = os.totalmem()): number {
  const threeQuarters = Math.floor((totalBytes / 1024 ** 2) * 0.75 / 512) * 512;
  return Math.max(MIN_MEMORY_MB, threeQuarters);
}

/** Limpia lo que llegue del disco o de la interfaz. */
export function normalizeSettings(raw: unknown, maxMemory = maxMemoryMb()): Settings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof Settings, unknown>>;
  const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const memory = typeof r.memoryMb === "number" && Number.isFinite(r.memoryMb) ? Math.round(r.memoryMb) : 4096;
  return {
    username: text(r.username),
    memoryMb: Math.min(maxMemory, Math.max(MIN_MEMORY_MB, memory)),
    joinServer: r.joinServer !== false,
    shaders: r.shaders === true,
    distantHorizons: r.distantHorizons === true,
    server: text(r.server),
    manifestUrl: text(r.manifestUrl),
  };
}

export async function loadSettings(file: string): Promise<Settings> {
  return normalizeSettings(await fs.readFile(file, "utf8").then(JSON.parse).catch(() => null));
}

export async function saveSettings(file: string, raw: unknown): Promise<Settings> {
  const s = normalizeSettings(raw);
  if (s.manifestUrl && !/^https?:\/\/[^\s/]+/.test(s.manifestUrl)) {
    throw new Error("La dirección de la lista de mods debe empezar por http:// o https://");
  }
  if (/[\s/]/.test(s.server)) throw new Error("La dirección del servidor debe ser como mc.ejemplo.es o mc.ejemplo.es:25565");
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(s, null, 2), { mode: 0o600 });
  return s;
}

export async function loadConfig(file: string): Promise<LauncherConfig> {
  const c = JSON.parse(await fs.readFile(file, "utf8"));
  return { manifestUrl: c.manifestUrl ?? "", pack: validateManifest(c.pack) };
}

/** Lista de mods que hay que usar, o "" si no hay ninguna. */
export function manifestAddress(s: Settings, config: LauncherConfig): string {
  return s.manifestUrl || config.manifestUrl;
}

/** Servidor al que entrar: el que ponga el jugador en ajustes o, si no, el del pack. */
export function serverAddress(s: Settings, pack: PackManifest): string | undefined {
  if (!s.joinServer) return undefined;
  if (s.server) return s.server;
  return pack.server ? `${pack.server.host}:${pack.server.port ?? 25565}` : undefined;
}
