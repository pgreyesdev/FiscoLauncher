import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

export interface DownloadTask {
  url: string;
  dest: string;
  sha1?: string;
  size?: number;
  /** Marca el archivo como ejecutable (macOS y Linux). */
  executable?: boolean;
}

export type ProgressFn = (done: number, total: number, label: string) => void;

async function sha1Of(file: string): Promise<string | null> {
  try {
    const data = await fs.readFile(file);
    return createHash("sha1").update(data).digest("hex");
  } catch {
    return null;
  }
}

/** Devuelve true si el archivo ya existe y (si hay hash) coincide. */
export async function isValid(task: DownloadTask): Promise<boolean> {
  try {
    const stat = await fs.stat(task.dest);
    if (task.size !== undefined && stat.size !== task.size) return false;
    if (!task.sha1) return true;
    return (await sha1Of(task.dest)) === task.sha1;
  } catch {
    return false;
  }
}

async function get(url: string, timeoutMs: number): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    const cause = (e as Error).cause as Error | undefined;
    throw new Error(`No se pudo conectar con ${new URL(url).host}: ${cause?.message ?? (e as Error).message}`);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status} al pedir ${url}`);
  return res;
}

export async function fetchJson<T>(url: string): Promise<T> {
  return (await (await get(url, 20_000)).json()) as T;
}

export async function fetchText(url: string): Promise<string> {
  return (await get(url, 20_000)).text();
}

async function downloadOne(task: DownloadTask, retries = 3): Promise<void> {
  if (await isValid(task)) return;
  await fs.mkdir(path.dirname(task.dest), { recursive: true });
  let lastErr: unknown;
  for (let i = 0; i < retries; i++) {
    try {
      const res = await get(task.url, 10 * 60_000);
      const buf = Buffer.from(await res.arrayBuffer());
      if (task.sha1) {
        const got = createHash("sha1").update(buf).digest("hex");
        if (got !== task.sha1) throw new Error(`SHA1 incorrecto en ${task.url}`);
      }
      const tmp = task.dest + ".part";
      await fs.writeFile(tmp, buf);
      if (task.executable) await fs.chmod(tmp, 0o755);
      await fs.rename(tmp, task.dest);
      return;
    } catch (e) {
      lastErr = e;
      if (i < retries - 1) await new Promise((r) => setTimeout(r, 500 * (i + 1)));
    }
  }
  throw lastErr;
}

/** Descarga muchas tareas en paralelo con un límite de concurrencia. */
export async function downloadAll(
  tasks: DownloadTask[],
  label: string,
  onProgress?: ProgressFn,
  concurrency = 16,
): Promise<void> {
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const t = tasks[next++];
      await downloadOne(t);
      done++;
      onProgress?.(done, tasks.length, label);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, worker));
}
