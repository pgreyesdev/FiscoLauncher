import { app } from "electron";
import { autoUpdater } from "electron-updater";

export interface UpdateStatus {
  version: string;
  ready: boolean;
}

/**
 * Busca una versión nueva del launcher en las releases de GitHub y la descarga sin molestar.
 * Se instala al cerrar el launcher, o antes si el jugador pulsa el botón.
 * Solo en Windows: macOS exige una firma de Apple.
 */
export function startUpdater(notify: (s: UpdateStatus) => void): void {
  if (process.platform !== "win32" || !app.isPackaged) return;
  autoUpdater.on("update-available", (i) => notify({ version: i.version, ready: false }));
  autoUpdater.on("update-downloaded", (i) => notify({ version: i.version, ready: true }));
  // Sin conexión o sin releases se sigue jugando con la versión instalada.
  autoUpdater.on("error", (e) => console.error("Actualización:", e.message));
  autoUpdater.checkForUpdates().catch(() => undefined);
}

/** Instala en silencio la versión descargada y vuelve a abrir el launcher. */
export function installUpdate(): void {
  autoUpdater.quitAndInstall(true, true);
}
