/**
 * Client-side AES-256-GCM encryption for PC <-> Mobile sync payloads.
 * The relay only sees opaque ciphertext; the room code stays strictly on user devices.
 * Uses cached PBKDF2-SHA256 (100,000 iterations) to resist offline brute-force while keeping
 * mobile encrypt/decrypt overhead sub-millisecond after first derivation.
 */

export interface EncryptedEnvelope {
  iv: string;
  ciphertext: string;
}

const PBKDF2_ITERATIONS = 100_000;
const KEY_SALT = new TextEncoder().encode("kora-sync-v2-pbkdf2-salt");
const keyCache = new Map<string, Promise<CryptoKey>>();

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function deriveRoomKey(roomCode: string): Promise<CryptoKey> {
  const normalized = roomCode.trim().toUpperCase();
  const cached = keyCache.get(normalized);
  if (cached) return cached;

  const promise = (async () => {
    const keyMaterial = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(`kora-sync-v2:${normalized}`),
      "PBKDF2",
      false,
      ["deriveKey"],
    );
    return crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt: KEY_SALT,
        iterations: PBKDF2_ITERATIONS,
        hash: "SHA-256",
      },
      keyMaterial,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
  })();

  if (keyCache.size > 16) keyCache.clear();
  keyCache.set(normalized, promise);
  return promise;
}

export async function encryptSyncPayload(
  roomCode: string,
  payload: unknown,
): Promise<EncryptedEnvelope> {
  const key = await deriveRoomKey(roomCode);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    plaintext,
  );
  return {
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encrypted)),
  };
}

export async function decryptSyncPayload<T>(
  roomCode: string,
  envelope: EncryptedEnvelope,
): Promise<T> {
  const key = await deriveRoomKey(roomCode);
  const ivBytes = base64ToBytes(envelope.iv);
  const ctBytes = base64ToBytes(envelope.ciphertext);
  const ivBuf = ivBytes.buffer.slice(
    ivBytes.byteOffset,
    ivBytes.byteOffset + ivBytes.byteLength,
  ) as ArrayBuffer;
  const ctBuf = ctBytes.buffer.slice(
    ctBytes.byteOffset,
    ctBytes.byteOffset + ctBytes.byteLength,
  ) as ArrayBuffer;
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: new Uint8Array(ivBuf) },
    key,
    ctBuf,
  );
  const json = new TextDecoder().decode(decrypted);
  return JSON.parse(json) as T;
}
