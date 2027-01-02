import { promises as fs } from "node:fs";
import path from "node:path";
import type { PackManifest } from "./modpack";
import { GamePaths } from "./paths";

/**
 * Distant Horizons, solo en el PC de quien lo active: dibuja a lo lejos el terreno que el jugador ya ha
 * visitado. No debe ir en el servidor, porque entonces enviaría a todos terreno que no han visto, bases
 * incluidas. La versión es fija y está probada con los mods del servidor.
 */
const DISTANT_HORIZONS = {
  file: "DistantHorizons-3.5.0-1.21.1-fabric-neoforge.jar",
  url: "https://cdn.modrinth.com/data/uCdwusMi/versions/tEprc6zx/DistantHorizons-3.5.0-1.21.1-fabric-neoforge.jar",
  sha1: "796018fcae060183766e11ae803f8064c722b9e3",
  size: 30336220,
};

/** El pack con Distant Horizons añadido. */
export function withDistantHorizons(pack: PackManifest): PackManifest {
  if (pack.mods.some((m) => /^distanthorizons/i.test(m.file))) return pack;
  if (pack.minecraft !== "1.21.1") {
    throw new Error("Distant Horizons no es compatible con la versión que tiene ahora el servidor. Desactívalo en Ajustes para poder jugar.");
  }
  return { ...pack, mods: [...pack.mods, DISTANT_HORIZONS] };
}

// - El actualizador se apaga: el launcher borraría la versión nueva.
// - Se quitan dos avisos del chat, en inglés, con los que el jugador no puede hacer nada: el del recolector de
//   basura y el de Chunky, que solo importa donde se genera el mundo y aquí eso lo hace el servidor.
// - El terreno se guarda por IP: por nombre, se perdería al entrar desde la lista de servidores del juego.
const CONFIG = `[common.logging.warning]
showGarbageCollectorWarning = false
showModCompatibilityWarningsOnStartup = false

[client.advanced.autoUpdater]
enableAutoUpdater = false

[client.advanced.multiplayer]
serverFolderNameMode = "IP_ONLY"
`;

/** Escribe los ajustes de serie la primera vez. Después manda lo que elija el jugador en el juego. */
export async function configureDistantHorizons(paths: GamePaths): Promise<void> {
  const config = path.join(paths.root, "config", "DistantHorizons.toml");
  if (await fs.stat(config).catch(() => null)) return;
  await fs.mkdir(path.dirname(config), { recursive: true });
  await fs.writeFile(config, CONFIG);
}
