// Base64url helpers, HMAC-signed links, and AES-GCM for builders' Gemini keys.

const enc = new TextEncoder();
const dec = new TextDecoder();

export function b64url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function b64urlToBytes(s: string): Uint8Array<ArrayBuffer> {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data))));
}

/** Constant-time string compare. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function randomId(bytes = 24): string {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

// ── Signed single-purpose links (creator links, sample preview) ──────────
export type LinkKind = "sample" | "charter" | "interview";
export type LinkClaims = { k: LinkKind; t: string; exp: number };

export async function signLink(secret: string, claims: LinkClaims): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify(claims)));
  return `${body}.${await hmac(secret, "fp-link:" + body)}`;
}

export async function verifyLink(secret: string, token: string, kind: LinkKind): Promise<LinkClaims | null> {
  if (!secret || !token || token.length > 600) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  if (!safeEqual(await hmac(secret, "fp-link:" + body), sig)) return null;
  try {
    const c = JSON.parse(dec.decode(b64urlToBytes(body))) as LinkClaims;
    if (c.k !== kind || typeof c.t !== "string" || typeof c.exp !== "number") return null;
    if (c.exp < Math.floor(Date.now() / 1000)) return null;
    return c;
  } catch {
    return null;
  }
}

// ── AES-GCM for stored API keys ──────────────────────────────────────────
async function aesKey(secret: string): Promise<CryptoKey> {
  const raw = await crypto.subtle.digest("SHA-256", enc.encode("fp-key:" + secret));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptText(secret: string, plain: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(secret), enc.encode(plain)));
  return `${b64url(iv)}.${b64url(ct)}`;
}

export async function decryptText(secret: string, stored: string): Promise<string> {
  const [iv, ct] = stored.split(".");
  const pt = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: b64urlToBytes(iv) },
    await aesKey(secret),
    b64urlToBytes(ct),
  );
  return dec.decode(pt);
}
