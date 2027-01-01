import { contextBridge, ipcRenderer } from "electron";

/** Lo único del sistema que puede tocar la interfaz. */
contextBridge.exposeInMainWorld("fisco", {
  init: () => ipcRenderer.invoke("init"),
  save: (settings: unknown) => ipcRenderer.invoke("save", settings),
  searchMods: (query: unknown) => ipcRenderer.invoke("mods-search", query),
  modRequests: () => ipcRenderer.invoke("mods-requests"),
  requestMod: (id: string) => ipcRenderer.invoke("mods-request", id),
  play: () => ipcRenderer.invoke("play"),
  openFolder: () => ipcRenderer.invoke("open-folder"),
  installUpdate: () => ipcRenderer.invoke("update-install"),
  onUpdate: (fn: (u: unknown) => void) => ipcRenderer.on("update", (_e, u) => fn(u)),
  onProgress: (fn: (p: unknown) => void) => ipcRenderer.on("progress", (_e, p) => fn(p)),
  onPack: (fn: (p: unknown) => void) => ipcRenderer.on("pack", (_e, p) => fn(p)),
  onState: (fn: (s: unknown) => void) => ipcRenderer.on("state", (_e, s) => fn(s)),
});
