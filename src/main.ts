import { closeSync, mkdirSync, openSync } from "node:fs";
import path from "node:path";
import { app, BrowserWindow, ipcMain, shell } from "electron";
import { offlineProfile } from "./core/auth";
import { prepareGame } from "./core/game";
import { windowedJava } from "./core/java";
import { launch } from "./core/launch";
import { cachedManifest, loadManifest, type PackManifest } from "./core/modpack";
import { GamePaths } from "./core/paths";
import { modRequests, requestMod, searchMods } from "./core/requestmods";
import { loadConfig, loadSettings, manifestAddress, maxMemoryMb, MIN_MEMORY_MB, saveSettings, serverAddress } from "./core/settings";
import { installUpdate, startUpdater, type UpdateStatus } from "./updater";

const settingsFile = path.join(app.getPath("userData"), "ajustes.json");
const configFile = path.join(app.getAppPath(), "config", "launcher.json");
const paths = new GamePaths(path.join(app.getPath("userData"), "juego"));

let window: BrowserWindow | null = null;
let update: UpdateStatus | null = null;
let state: "idle" | "preparing" | "running" = "idle";

function send(channel: "progress" | "state" | "pack" | "update", payload: unknown): void {
  if (window && !window.isDestroyed()) window.webContents.send(channel, payload);
}

function setState(next: typeof state, message = "", error = false): void {
  state = next;
  send("state", { state, message, error });
}

function packInfo(pack: PackManifest) {
  return { name: pack.name, minecraft: pack.minecraft, loader: pack.loader?.version };
}

async function play(): Promise<void> {
  if (state !== "idle") return;
  setState("preparing", "Preparando…");
  try {
    const settings = await loadSettings(settingsFile);
    const profile = offlineProfile(settings.username);
    const config = await loadConfig(configFile);
    const url = manifestAddress(settings, config);
    const pack = url ? await loadManifest(paths, url) : config.pack;

    send("pack", packInfo(pack));

    let last = 0;
    const { version, java } = await prepareGame({
      paths,
      pack,
      syncMods: !!url,
      shaders: settings.shaders,
      distantHorizons: settings.distantHorizons,
      onProgress: (done, total, label) => {
        // Hay miles de archivos pequeños: no hace falta avisar a la ventana de cada uno.
        if (done !== total && Date.now() - last < 50) return;
        last = Date.now();
        send("progress", { done, total, label });
      },
    });

    mkdirSync(paths.logs, { recursive: true });
    const logFile = path.join(paths.logs, "launcher.log");
    const log = openSync(logFile, "w");
    const child = launch(
      {
        paths,
        version,
        profile,
        javaPath: windowedJava(java),
        maxMemoryMb: settings.memoryMb,
        server: serverAddress(settings, pack),
        launcherVersion: app.getVersion(),
      },
      // Independiente del launcher: se puede cerrar la ventana sin cerrar la partida.
      { detached: true, stdio: ["ignore", log, log] },
    );
    closeSync(log);
    child.unref();
    child.once("spawn", () => setState("running", "Minecraft está abierto"));
    child.once("error", (e) => setState("idle", `No se pudo abrir Java: ${e.message}`, true));
    child.once("exit", (code) => {
      if (code === 0) setState("idle");
      else setState("idle", `Minecraft se cerró con un error (código ${code}). Registro: ${logFile}`, true);
    });
  } catch (e) {
    setState("idle", e instanceof Error ? e.message : String(e), true);
  }
}

function createWindow(): void {
  window = new BrowserWindow({
    width: 900,
    height: 580,
    minWidth: 720,
    minHeight: 500,
    title: "FiscoLauncher",
    backgroundColor: "#14181c",
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (e) => e.preventDefault());
  window.on("closed", () => (window = null));
  void window.loadFile(path.join(app.getAppPath(), "ui", "index.html"));
}

ipcMain.handle("init", async () => {
  const config = await loadConfig(configFile);
  const settings = await loadSettings(settingsFile);
  const url = manifestAddress(settings, config);
  return {
    settings,
    pack: packInfo((url && (await cachedManifest(paths, url))) || config.pack),
    defaultManifestUrl: config.manifestUrl,
    memory: { min: MIN_MEMORY_MB, max: maxMemoryMb() },
    version: app.getVersion(),
    state,
    update,
  };
});
// Los errores se devuelven como dato: Electron añade texto técnico en inglés a las excepciones.
function handle(channel: string, fn: (arg: unknown) => Promise<unknown>): void {
  ipcMain.handle(channel, async (_e, arg: unknown) => {
    try {
      return { ok: await fn(arg) };
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  });
}
const manifest = async () => manifestAddress(await loadSettings(settingsFile), await loadConfig(configFile));

handle("save", (raw) => saveSettings(settingsFile, raw));
handle("mods-search", async (raw) => {
  const q = (raw ?? {}) as Record<string, unknown>;
  return searchMods({ text: String(q.text ?? ""), category: String(q.category ?? ""), offset: Number(q.offset) || 0 }, (await loadConfig(configFile)).pack.minecraft);
});
handle("mods-requests", async () => modRequests(await manifest()));
handle("mods-request", async (project) => requestMod(await manifest(), String(project), (await loadSettings(settingsFile)).username));
ipcMain.handle("update-install", () => {
  // A medias de una instalación no: el juego se quedaría sin terminar de preparar.
  if (update?.ready && state !== "preparing") installUpdate();
});
ipcMain.handle("play", () => void play());
ipcMain.handle("open-folder", async () => {
  mkdirSync(paths.root, { recursive: true });
  await shell.openPath(paths.root);
});

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  void app.whenReady().then(() => {
    createWindow();
    startUpdater((s) => {
      update = s;
      send("update", s);
    });
  });
  app.on("activate", () => {
    if (!window) createWindow();
  });
  app.on("window-all-closed", () => app.quit());
}
