// Base64 and hashing helpers. Binary files are always sent to GitHub as Base64 (never as UTF-8 text).

export function bytesToBase64(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = '';
  const CHUNK = 0x8000; // avoid call-stack limits on large files
  for (let i = 0; i < u8.length; i += CHUNK) bin += String.fromCharCode.apply(null, u8.subarray(i, i + CHUNK));
  return btoa(bin);
}

export function base64ToBytes(b64) {
  const bin = atob(String(b64).replace(/\s+/g, '')); // GitHub wraps base64 at 60 chars
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export const textToBytes = (text) => new TextEncoder().encode(text);
export const bytesToText = (bytes) => new TextDecoder().decode(bytes);

export function bytesEqual(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** The SHA-1 git uses for a blob ("blob <size>\0" + bytes) — lets us check GitHub stored exactly our bytes. */
export async function gitBlobSha(bytes) {
  const head = textToBytes(`blob ${bytes.length}\0`);
  const all = new Uint8Array(head.length + bytes.length);
  all.set(head); all.set(bytes, head.length);
  return hex(await crypto.subtle.digest('SHA-1', all));
}

export async function sha256Hex(bytes) { return hex(await crypto.subtle.digest('SHA-256', bytes)); }

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
