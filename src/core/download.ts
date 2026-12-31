import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

export interface DownloadTask {
  url: string;
  dest: string;
  sha1?: string;
  size?: number;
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

export async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} al pedir ${url}`);
  return (await res.json()) as T;
}

async function downloadOne(task: DownloadTask, retries = 3): Promise<void> {
  if (await isValid(task)) return;
  await fs.mkdir(path.dirname(task.dest), { recursive: true });
  let lastErr: unknown;
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(task.url);
      if (!res.ok) throw new Error(`HTTP ${res.status} en ${task.url}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (task.sha1) {
        const got = createHash("sha1").update(buf).digest("hex");
        if (got !== task.sha1) throw new Error(`SHA1 incorrecto en ${task.url}`);
      }
      const tmp = task.dest + ".part";
      await fs.writeFile(tmp, buf);
      await fs.rename(tmp, task.dest);
      return;
    } catch (e) {
      lastErr = e;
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
