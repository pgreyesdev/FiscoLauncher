"use strict";
const $ = (id) => document.getElementById(id);
const api = window.fisco;
let settings;

function showTab(name) {
  for (const tab of document.querySelectorAll("[data-tab]")) {
    const active = tab.dataset.tab === name;
    tab.setAttribute("aria-selected", String(active));
    $(tab.dataset.tab).hidden = !active;
    if (active) $(tab.dataset.tab).dispatchEvent(new Event("show"));
  }
}

function say(el, text, error = false) {
  el.textContent = text;
  el.classList.toggle("error", error);
}

function showMemory() {
  $("memory-value").textContent = `${(Number($("memory").value) / 1024).toLocaleString("es")} GB`;
}

function showState({ state, message = "", error = false }) {
  $("play").disabled = state !== "idle";
  $("update-install").disabled = state === "preparing";
  $("username").disabled = state !== "idle";
  $("play").textContent = { idle: "Jugar", preparing: "Preparando…", running: "Jugando" }[state];
  if (state !== "preparing") $("progress").hidden = true;
  say($("message"), state === "preparing" ? "" : message, error);
}

function showProgress({ done, total, label }) {
  $("progress").hidden = false;
  $("progress-label").textContent = label;
  $("progress-count").textContent = total ? `${done} de ${total}` : "";
  const bar = $("progress-bar");
  if (total) {
    bar.max = total;
    bar.value = done;
  } else {
    bar.removeAttribute("value"); // barra sin porcentaje
  }
}

function showUpdate(update) {
  if (!update) return;
  $("update").hidden = false;
  $("update-install").hidden = !update.ready;
  $("update-text").textContent = update.ready
    ? `La versión ${update.version} del launcher está lista. Se instalará al cerrarlo.`
    : `Descargando la versión ${update.version} del launcher…`;
}

function showPack({ name, minecraft, loader }) {
  $("pack-name").textContent = name;
  $("pack-version").textContent = `Minecraft ${minecraft}${loader ? ` con NeoForge ${loader}` : ""}`;
}

async function save(changes) {
  const res = await api.save({ ...settings, ...changes });
  if (res.ok) settings = res.ok;
  return res.error;
}

for (const tab of document.querySelectorAll("[data-tab]")) tab.addEventListener("click", () => showTab(tab.dataset.tab));
$("memory").addEventListener("input", showMemory);
$("update-install").addEventListener("click", () => api.installUpdate());
$("open-folder").addEventListener("click", () => api.openFolder());

$("play-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const username = $("username").value.trim();
  if (!/^[A-Za-z0-9_]{3,16}$/.test(username)) {
    say($("message"), "Escribe un nombre de 3 a 16 letras, números o _.", true);
    $("username").focus();
    return;
  }
  const error = await save({ username });
  if (error) say($("message"), error, true);
  else await api.play();
});

$("settings-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const error = await save({
    memoryMb: Number($("memory").value),
    joinServer: $("join").checked,
    shaders: $("shaders").checked,
    server: $("server").value,
    manifestUrl: $("manifest").value,
  });
  say($("settings-message"), error ?? "Ajustes guardados.", !!error);
});

api.onProgress(showProgress);
api.onPack(showPack);
api.onState(showState);
api.onUpdate(showUpdate);

api.init().then((d) => {
  settings = d.settings;
  showPack(d.pack);
  $("version").textContent = `Versión ${d.version}`;
  $("username").value = settings.username;
  $("memory").min = d.memory.min;
  $("memory").max = d.memory.max;
  $("memory").value = settings.memoryMb;
  $("join").checked = settings.joinServer;
  $("shaders").checked = settings.shaders;
  $("server").value = settings.server;
  $("manifest").value = settings.manifestUrl;
  $("manifest").placeholder = d.defaultManifestUrl || "https://ejemplo.es/pack.json";
  showMemory();
  showState({ state: d.state });
  showUpdate(d.update);
}).catch((e) => say($("message"), `El launcher no pudo arrancar: ${e.message}`, true));
