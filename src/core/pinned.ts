import https from "node:https";
import tls from "node:tls";

/**
 * Dirección de un servidor sin dominio. Usa un certificado propio, y lo que demuestra que es el
 * auténtico es la huella que va detrás de la almohadilla: https://1.2.3.4:8443/#sha256=…&clave=…
 */
export interface PinnedAddress {
  url: URL;
  sha256: string;
  key?: string;
}

export function parsePinned(text: string): PinnedAddress | null {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    return null;
  }
  const data = new URLSearchParams(url.hash.slice(1));
  const sha256 = data.get("sha256")?.toLowerCase() ?? "";
  if (url.protocol !== "https:" || !/^[0-9a-f]{64}$/.test(sha256)) return null;
  url.hash = "";
  return { url, sha256, key: data.get("clave") ?? undefined };
}

/** Conecta y comprueba la huella antes de enviar nada, para no darle la clave a un impostor. */
function connect({ url, sha256 }: PinnedAddress, timeoutMs: number): Promise<tls.TLSSocket> {
  return new Promise((resolve, reject) => {
    const host = url.hostname.replace(/^\[|\]$/g, "");
    // La autoridad del certificado no se comprueba porque es propio: de eso se encarga la huella.
    const socket = tls.connect({ host, port: Number(url.port || 443), rejectUnauthorized: false, minVersion: "TLSv1.2" });
    socket.setTimeout(timeoutMs, () => socket.destroy(new Error("no responde")));
    socket.once("error", (e) => reject(new Error(`No se pudo conectar con ${url.host}: ${e.message}`)));
    socket.once("secureConnect", () => {
      const got = socket.getPeerCertificate().fingerprint256?.replace(/:/g, "").toLowerCase();
      if (got === sha256) return resolve(socket);
      socket.destroy();
      reject(new Error(`${url.host} no es el servidor esperado (su certificado ha cambiado). Pide la dirección nueva al dueño.`));
    });
  });
}

const MAX_BYTES = 5 * 1024 ** 2;

export async function requestPinned<T>(address: PinnedAddress, path: string, body?: unknown, timeoutMs = 20_000): Promise<T> {
  const socket = await connect(address, timeoutMs);
  const payload = body === undefined ? undefined : JSON.stringify(body);
  const { status, text } = await new Promise<{ status: number; text: string }>((resolve, reject) => {
    const req = https.request(
      new URL(path, address.url),
      {
        method: payload === undefined ? "GET" : "POST",
        // Sin "agent": con uno, Node abriría otra conexión en vez de usar la ya comprobada.
        createConnection: () => socket,
        headers: {
          ...(payload !== undefined && { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) }),
          ...(address.key && { Authorization: `Bearer ${address.key}` }),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (c: Buffer) => {
          size += c.length;
          if (size > MAX_BYTES) res.destroy(new Error("respuesta demasiado grande"));
          else chunks.push(c);
        });
        res.on("end", () => resolve({ status: res.statusCode ?? 0, text: Buffer.concat(chunks).toString("utf8") }));
        res.on("error", reject);
      },
    );
    req.on("error", (e) => reject(new Error(`Se cortó la conexión con ${address.url.host}: ${e.message}`)));
    req.end(payload);
  });
  let data: { error?: unknown };
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Respuesta no válida de ${address.url.host} (HTTP ${status})`);
  }
  if (status !== 200) throw new Error(typeof data?.error === "string" ? data.error : `HTTP ${status} en ${address.url.host}`);
  return data as T;
}
