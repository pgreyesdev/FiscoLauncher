import { parsePinned, requestPinned, type PinnedAddress } from "./pinned";

/** Un mod de los resultados de búsqueda de Modrinth. */
export interface ModResult {
  id: string;
  title: string;
  description: string;
  icon: string;
  downloads: number;
}

/** Busca en Modrinth mods que tengan versión para este Minecraft con NeoForge. Sin texto, los más descargados. */
export async function searchMods(query: string, minecraft: string): Promise<ModResult[]> {
  const params = new URLSearchParams({
    query,
    limit: "20",
    index: query ? "relevance" : "downloads",
    facets: JSON.stringify([["project_type:mod"], ["categories:neoforge"], [`versions:${minecraft}`]]),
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
  const { hits } = (await res.json()) as {
    hits: { project_id: string; title: string; description: string; icon_url: string | null; downloads: number }[];
  };
  return hits.map((h) => ({
    id: h.project_id,
    title: h.title,
    description: h.description,
    icon: h.icon_url?.startsWith("https://cdn.modrinth.com/") ? h.icon_url : "",
    downloads: h.downloads,
  }));
}

/** Código que da el dueño del servidor: dirección, huella del certificado y clave personal. */
export function parseCode(code: string): PinnedAddress {
  const address = parsePinned(code);
  if (!address?.key) throw new Error("El código no es válido. Cópialo entero, desde https:// hasta el final.");
  return address;
}

/** Lista de mods del mismo servidor que el código, para quien no tenga otra configurada. */
export function manifestFromCode(code: string): string {
  const address = parsePinned(code);
  return address ? `${new URL("/pack.json", address.url)}#sha256=${address.sha256}` : "";
}

export const serverStatus = (code: string) => requestPinned<unknown>(parseCode(code), "/estado");
// El servidor consulta cada mod en Modrinth, y con muchas dependencias puede tardar.
export const reviewMods = (code: string, ids: unknown) => requestPinned<unknown>(parseCode(code), "/revisar", { proyectos: ids }, 90_000);
export const addMods = (code: string, ids: unknown) => requestPinned<unknown>(parseCode(code), "/mods", { proyectos: ids }, 90_000);
