"use strict";
/** Pestaña Mods. Usa $, api, say, save y settings de renderer.js. */
const chosen = new Map(); // id de Modrinth -> nombre
let serverMods = [];
let job = null;
let offline = false;
let timer;
let searchId = 0;

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function showChosen() {
  $("chosen").hidden = !chosen.size || !$("review").hidden;
  $("chosen-text").textContent = [...chosen.values()].join(", ");
  $("chosen-review").disabled = !!job?.activo;
  for (const b of document.querySelectorAll("#results button")) {
    const installed = serverMods.some((m) => m.proyecto === b.dataset.id);
    b.disabled = installed;
    b.textContent = installed ? "Ya está" : chosen.has(b.dataset.id) ? "Descartar" : "Elegir";
    b.setAttribute("aria-label", `${b.textContent}: ${b.dataset.title}`);
  }
}

function showJob() {
  $("job").hidden = !job;
  if (!job) return;
  $("job-title").textContent = `${(job.titulos ?? []).join(", ")} (${job.por})`;
  const next = job.fase === "listo" ? " Cierra el juego si lo tienes abierto y pulsa Jugar para descargarlos." : "";
  say($("job-message"), job.mensaje + (job.activo ? "…" : next), job.fase === "error");
  $("job-bar").hidden = !job.activo;
}

/** Pregunta al servidor cómo va. Mientras se añaden mods repite cada pocos segundos. */
async function refresh() {
  clearTimeout(timer);
  if (!settings?.modCode) return showAccess();
  const { ok, error } = await api.modsStatus();
  if (!settings.modCode) return;
  if (error) {
    offline = true;
    say($("mods-message"), error, true);
    $("code-owner").textContent = "";
  } else {
    if (offline) say($("mods-message"), "");
    offline = false;
    job = ok.trabajo;
    serverMods = ok.mods;
    $("code-owner").textContent = `Código de ${ok.nombre}.`;
    $("installed-title").textContent = `Mods añadidos (${serverMods.length})`;
    $("installed").replaceChildren(...serverMods.map((m) => el("li", { textContent: `${m.titulo} (${m.por})` })));
    showJob();
    showChosen();
  }
  if ((job?.activo || error) && !$("mods").hidden) timer = setTimeout(refresh, 3000);
}

function showAccess() {
  const has = !!settings?.modCode;
  $("code-form").hidden = has;
  $("mods-panel").hidden = !has;
}

async function search() {
  const id = ++searchId;
  say($("mods-message"), "Buscando…");
  const { ok, error } = await api.searchMods($("search").value.trim());
  if (id !== searchId) return; // ya hay otra búsqueda más nueva
  say($("mods-message"), error ?? (ok.length ? "" : "No hay mods con ese nombre para esta versión de Minecraft."), !!error);
  $("results").replaceChildren(
    ...(ok ?? []).map((m) => {
      const button = el("button", { type: "button" });
      Object.assign(button.dataset, { id: m.id, title: m.title });
      button.addEventListener("click", () => {
        if (!chosen.delete(m.id)) chosen.set(m.id, m.title);
        showChosen();
      });
      const icon = m.icon ? el("img", { src: m.icon, alt: "", loading: "lazy" }) : el("span", { className: "no-icon" });
      return el(
        "li",
        {},
        icon,
        el("div", {},
          el("p", { className: "strong", textContent: m.title }),
          el("p", { className: "muted", textContent: m.description }),
          el("p", { className: "muted", textContent: `${m.downloads.toLocaleString("es")} descargas` })),
        button,
      );
    }),
  );
  showChosen();
}

function showReview(plan) {
  $("review").hidden = !plan;
  $("browse").hidden = !!plan;
  showChosen();
  if (!plan) return;
  $("review-list").replaceChildren(
    ...plan.mods.map((m) => {
      const where = m.servidor && m.cliente ? "" : m.servidor ? ", solo en el servidor" : ", solo para los jugadores";
      return el("li", { textContent: `${m.titulo} ${m.version}${m.elegido ? "" : ", necesario para los demás"}${where}` });
    }),
  );
  $("review-note").textContent = plan.reinicio
    ? "Se copiará el mundo y el servidor se reiniciará: quien esté jugando tendrá un minuto de aviso. Una vez añadidos, desde aquí no se pueden quitar."
    : "No hace falta reiniciar el servidor. Una vez añadidos, desde aquí no se pueden quitar.";
  $("review-ok").textContent = plan.reinicio ? "Añadir y reiniciar" : "Añadir";
  $("review-title").focus();
}

$("mods").addEventListener("show", () => {
  showAccess();
  if (!settings?.modCode) return;
  void refresh();
  if (!$("results").children.length) void search();
});

$("code-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const error = await save({ modCode: $("code").value });
  let help = error;
  if (!error && settings.modCode) help = (await api.modsStatus()).error;
  if (help || !settings.modCode) {
    if (!error) await save({ modCode: "" });
    say($("code-help"), help ?? "Pega el código que te ha dado el dueño del servidor.", true);
    return;
  }
  $("code").value = "";
  $("mods").dispatchEvent(new Event("show"));
});

$("code-forget").addEventListener("click", async () => {
  await save({ modCode: "" });
  clearTimeout(timer);
  chosen.clear();
  job = null;
  showReview(null);
  showAccess();
});

$("search-form").addEventListener("submit", (e) => {
  e.preventDefault();
  void search();
});

$("chosen-review").addEventListener("click", async () => {
  $("chosen-review").disabled = true;
  say($("mods-message"), "Comprobando los mods…");
  const { ok, error } = await api.reviewMods([...chosen.keys()]);
  say($("mods-message"), error ?? "", !!error);
  showReview(ok ?? null);
});

$("review-cancel").addEventListener("click", () => showReview(null));

$("review-ok").addEventListener("click", async () => {
  $("review-ok").disabled = true;
  const { error } = await api.addMods([...chosen.keys()]);
  $("review-ok").disabled = false;
  say($("mods-message"), error ?? "", !!error);
  if (error) return;
  chosen.clear();
  showReview(null);
  await refresh();
});
