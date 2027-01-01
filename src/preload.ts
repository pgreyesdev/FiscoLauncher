import { contextBridge, ipcRenderer } from "electron";

/** Lo único del sistema que puede tocar la interfaz. */
contextBridge.exposeInMainWorld("fisco", {
  init: () => ipcRenderer.invoke("init"),
  save: (settings: unknown) => ipcRenderer.invoke("save", settings),
  searchMods: (query: string) => ipcRenderer.invoke("mods-search", query),
  modsStatus: () => ipcRenderer.invoke("mods-status"),
  reviewMods: (ids: string[]) => ipcRenderer.invoke("mods-review", ids),
  addMods: (ids: string[]) => ipcRenderer.invoke("mods-add", ids),
  play: () => ipcRenderer.invoke("play"),
  openFolder: () => ipcRenderer.invoke("open-folder"),
  installUpdate: () => ipcRenderer.invoke("update-install"),
  onUpdate: (fn: (u: unknown) => void) => ipcRenderer.on("update", (_e, u) => fn(u)),
  onProgress: (fn: (p: unknown) => void) => ipcRenderer.on("progress", (_e, p) => fn(p)),
  onPack: (fn: (p: unknown) => void) => ipcRenderer.on("pack", (_e, p) => fn(p)),
  onState: (fn: (s: unknown) => void) => ipcRenderer.on("state", (_e, s) => fn(s)),
});
