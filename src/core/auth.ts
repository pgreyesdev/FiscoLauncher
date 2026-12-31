import { createHash } from "node:crypto";

export interface Profile {
  name: string;
  uuid: string; // sin guiones
  accessToken: string;
  userType: "legacy" | "msa";
  xuid?: string;
}

/**
 * UUID "offline" igual que el que calcula el servidor con online-mode=false:
 * UUID v3 (MD5) de "OfflinePlayer:<nombre>". Así el inventario y los permisos
 * del jugador se conservan entre sesiones.
 */
export function offlineUuid(name: string): string {
  const hash = createHash("md5").update(`OfflinePlayer:${name}`, "utf8").digest();
  hash[6] = (hash[6] & 0x0f) | 0x30; // versión 3
  hash[8] = (hash[8] & 0x3f) | 0x80; // variante IETF
  return hash.toString("hex");
}

export function isValidUsername(name: string): boolean {
  return /^[A-Za-z0-9_]{3,16}$/.test(name);
}

export function offlineProfile(name: string): Profile {
  if (!isValidUsername(name)) {
    throw new Error("El nombre debe tener 3-16 caracteres: letras, números o _");
  }
  return { name, uuid: offlineUuid(name), accessToken: "0", userType: "legacy" };
}

// Más adelante: microsoftProfile() con el flujo OAuth de Microsoft -> Xbox Live -> Minecraft.
