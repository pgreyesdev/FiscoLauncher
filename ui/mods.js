"use strict";
/** Pestaña Mods: catálogo de Modrinth y solicitudes. Usa $, api, say y settings de renderer.js. */
const STATES = {
  pendiente: "Pendiente de revisar",
  aceptada: "Aceptado, se está instalando",
  instalada: "Instalado",
  rechazada: "Rechazado",
  fallida: "No se ha podido instalar",
};
let installed = new Set();
let requests = new Map(); // id de Modrinth -> solicitud
let wasOffline = false;
let timer;
let searchId = 0;
let shown = 0;

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function showButtons() {
  for (const b of document.querySelectorAll("#results button")) {
    const { id, title } = b.dataset;
    const state = requests.get(id)?.estado;
    const text = installed.has(id) ? "Ya está" : b.dataset.sending ? "Enviando…" : { pendiente: "Solicitado", aceptada: "Aceptado", rechazada: "Rechazado", fallida: "Ha fallado" }[state] ?? "Solicitar";
    b.textContent = text;
    b.disabled = text !== "Solicitar";
    b.setAttribute("aria-label", `${text}: ${title}`);
  }
}

function showJob(job) {
  $("job").hidden = !job?.activo;
  if (!job?.activo) return;
  $("job-title").textContent = `Instalando ${job.titulos.join(", ")}`;
  say($("job-message"), `${job.mensaje}…`);
}

function showRequests(list) {
  // Lo ya instalado sale como "Ya está" en el catálogo: aquí solo interesa lo demás.
  const open = list.filter((r) => r.estado !== "instalada");
  requests = new Map(open.map((r) => [r.proyecto, r]));
  // Los rechazos de hace tiempo se ven en el botón de cada mod, para no alargar la lista.
  const recent = open.filter((r) => r.estado !== "rechazada" || Date.now() - Date.parse(r.fecha) < 14 * 86_400_000);
  $("requests-box").hidden = !recent.length;
  $("requests-title").textContent = `Solicitudes (${recent.length})`;
  $("requests").replaceChildren(
    ...recent.map((r) => {
      const reason = r.motivo && (r.estado === "rechazada" || r.estado === "fallida") ? `: ${r.motivo}` : "";
      return el("li", {}, el("div", {},
        el("p", { className: "strong", textContent: r.titulo }),
        el("p", { className: "muted", textContent: (STATES[r.estado] ?? r.estado) + reason })));
    }),
  );
}

/** Pregunta al servidor por las solicitudes. Repite mientras la pestaña está abierta. */
async function refresh() {
  clearTimeout(timer);
  const { ok, error } = await api.modRequests();
  if (ok) {
    if (wasOffline) say($("mods-message"), "");
    installed = new Set(ok.mods.map((m) => m.proyecto));
    showJob(ok.trabajo);
    showRequests(ok.solicitudes);
    showButtons();
  } else {
    say($("mods-message"), error, true);
  }
  wasOffline = !ok;
  if (!$("mods").hidden) timer = setTimeout(refresh, ok?.trabajo?.activo ? 3000 : 20_000);
}

async function request(button) {
  const { id, title } = button.dataset;
  if (!settings?.username) return say($("mods-message"), "Escribe antes tu nombre en la pestaña Jugar y pulsa Jugar una vez.", true);
  button.dataset.sending = "1";
  showButtons();
  const { error } = await api.requestMod(id);
  delete button.dataset.sending;
  if (!error) await refresh();
  showButtons();
  say($("mods-message"), error ?? `${title} está solicitado. Te saldrá aquí si se acepta.`, !!error);
}

function row(m) {
  const button = el("button", { type: "button" });
  Object.assign(button.dataset, { id: m.id, title: m.title });
  button.addEventListener("click", () => void request(button));
  return el("li", {},
    m.icon ? el("img", { src: m.icon, alt: "", loading: "lazy" }) : el("span", { className: "no-icon" }),
    el("div", {},
      el("p", { className: "strong", textContent: m.title }),
      el("p", { className: "muted", textContent: m.description }),
      el("p", { className: "muted", textContent: `${m.downloads.toLocaleString("es")} descargas` })),
    button);
}

/** Carga el catálogo desde el principio o, con "more", la página siguiente. */
async function search(more = false) {
  const id = ++searchId;
  $("more").disabled = true;
  if (!more) say($("mods-message"), "Cargando el catálogo…");
  const { ok, error } = await api.searchMods({ text: $("search").value.trim(), category: $("category").value, offset: more ? shown : 0 });
  if (id !== searchId) return; // ya hay otra búsqueda más nueva
  $("more").disabled = false;
  if (error) return say($("mods-message"), error, true);
  const rows = ok.mods.map(row);
  if (more) {
    $("results").append(...rows);
    shown += rows.length;
  } else {
    $("results").replaceChildren(...rows);
    shown = rows.length;
    if (!wasOffline) say($("mods-message"), rows.length ? "" : "No hay mods así para esta versión de Minecraft.");
  }
  $("more").hidden = !ok.more;
  showButtons();
  if (more) rows[0]?.querySelector("button").focus({ preventScroll: true });
}

$("mods").addEventListener("show", () => {
  void refresh();
  if (!$("results").children.length) void search();
});
$("search-form").addEventListener("submit", (e) => {
  e.preventDefault();
  void search();
});
$("category").addEventListener("change", () => void search());
$("more").addEventListener("click", () => void search(true));
