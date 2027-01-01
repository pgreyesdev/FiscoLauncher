import { parsePinned, requestPinned, type PinnedAddress } from "./pinned";

/** Un mod del catálogo de Modrinth. */
export interface ModResult {
  id: string;
  title: string;
  description: string;
  icon: string;
  downloads: number;
}

export interface CatalogQuery {
  text: string;
  /** Categoría de Modrinth, o "" para todas. */
  category: string;
  offset: number;
}

export const PAGE_SIZE = 30;

/** Mods de Modrinth con versión para este Minecraft con NeoForge. Sin texto, primero los más descargados. */
export async function searchMods(q: CatalogQuery, minecraft: string): Promise<{ mods: ModResult[]; more: boolean }> {
  const facets = [["project_type:mod"], ["categories:neoforge"], [`versions:${minecraft}`]];
  if (q.category) facets.push([`categories:${q.category}`]);
  const params = new URLSearchParams({
    query: q.text,
    limit: String(PAGE_SIZE),
    offset: String(q.offset),
    index: q.text ? "relevance" : "downloads",
    facets: JSON.stringify(facets),
  });
  let res: Response;
  try {
    res = await fetch(`https://api.modrinth.com/v2/search?${params}`, {
      headers: { "User-Agent": "launcher-mods/1.0" },
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new Error("No se pudo conectar con Modrinth");
  }
  if (!res.ok) throw new Error(`Modrinth no responde (HTTP ${res.status})`);
  const { hits, total_hits } = (await res.json()) as {
    hits: { project_id: string; title: string; description: string; icon_url: string | null; downloads: number }[];
    total_hits: number;
  };
  return {
    more: q.offset + hits.length < total_hits && hits.length > 0,
    mods: hits.map((h) => ({
      id: h.project_id,
      title: h.title,
      description: h.description,
      icon: h.icon_url?.startsWith("https://cdn.modrinth.com/") ? h.icon_url : "",
      downloads: h.downloads,
    })),
  };
}

/** El servicio de mods está en la misma dirección que la lista. Solo vale si lleva la huella del servidor. */
export function requestAddress(manifestUrl: string): PinnedAddress {
  const address = parsePinned(manifestUrl);
  if (!address) throw new Error("Este launcher no está conectado a un servidor que acepte solicitudes.");
  return address;
}

/** Mods instalados y solicitudes de todos los jugadores. */
export async function modRequests(manifestUrl: string): Promise<unknown> {
  return requestPinned<unknown>(requestAddress(manifestUrl), "/solicitudes").catch((e: Error) => {
    // Así responde un servidor al que aún no se le ha instalado esta versión del servicio.
    throw e.message === "No existe." ? new Error("El servidor todavía no acepta solicitudes de mods.") : e;
  });
}

/** Pide que se añada un mod. No instala nada: lo tiene que aceptar el dueño. */
export const requestMod = (manifestUrl: string, project: string, player: string) =>
  // El servidor consulta cada mod en Modrinth, y con muchas dependencias puede tardar.
  requestPinned<unknown>(requestAddress(manifestUrl), "/solicitar", { proyecto: project, jugador: player }, 90_000);
