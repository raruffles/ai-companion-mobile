/**
 * Client-side AES-256-GCM encryption for PC <-> Mobile sync payloads.
 * The relay only sees opaque ciphertext; the room code stays strictly on user devices.
 */

export interface EncryptedEnvelope {
  iv: string;
  ciphertext: string;
}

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

async function deriveRoomKey(roomCode: string): Promise<CryptoKey> {
  const normalized = roomCode.trim().toUpperCase();
  const seed = new TextEncoder().encode(`kora-sync-v1:${normalized}`);
  const hash = await crypto.subtle.digest("SHA-256", seed);
  return crypto.subtle.importKey("raw", hash, { name: "AES-GCM" }, false, [
    "encrypt",
    "decrypt",
  ]);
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
