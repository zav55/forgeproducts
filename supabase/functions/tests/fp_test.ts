// Run: deno test --config supabase/functions/deno.json --allow-env supabase/functions/tests
import { assert, assertEquals } from "jsr:@std/assert@1.0.13";

Deno.env.set("SESSION_SIGNING_SECRET", "test-session-secret");
Deno.env.set("FP_LINK_SECRET", "test-link-secret");

const { verifyToken } = await import("../_fp_shared/session.ts");
const { signLink, verifyLink, encryptText, decryptText } = await import("../_fp_shared/crypto.ts");
const { launchEstimate } = await import("../_fp_shared/estimate.ts");

// Exact copy of how ForgeOS verify-email mints its token.
async function forgeosMint(secret: string, claims: Record<string, unknown>, ttl = 3600) {
  const b64url = (b: Uint8Array | string) =>
    (typeof b === "string" ? btoa(b) : btoa(String.fromCharCode(...b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const now = Math.floor(Date.now() / 1000);
  const body = b64url(JSON.stringify({ ...claims, iat: now, exp: now + ttl }));
  const sig = b64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body))));
  return `${body}.${sig}`;
}

Deno.test("accepts a real ForgeOS session token", async () => {
  const t = await forgeosMint("test-session-secret", { email: "b@x.com", owner_email: "o@x.com", plan_key: "pro", role: "member" });
  const c = await verifyToken(t);
  assertEquals(c?.email, "b@x.com");
  assertEquals(c?.owner_email, "o@x.com");
});

Deno.test("rejects wrong secret, tampering and expiry", async () => {
  assertEquals(await verifyToken(await forgeosMint("other", { email: "b@x.com" })), null);
  const good = await forgeosMint("test-session-secret", { email: "b@x.com" });
  const [body, sig] = good.split(".");
  const forged = btoa(JSON.stringify({ email: "admin@x.com", exp: 9999999999 })).replace(/=+$/, "");
  assertEquals(await verifyToken(`${forged}.${sig}`), null);
  assertEquals(await verifyToken(`${body}.${sig.slice(0, -2)}xx`), null);
  assertEquals(await verifyToken(await forgeosMint("test-session-secret", { email: "b@x.com" }, -10)), null);
  assertEquals(await verifyToken(""), null);
});

Deno.test("signed links: right kind only, not expired, not tampered", async () => {
  const exp = Math.floor(Date.now() / 1000) + 60;
  const tok = await signLink("test-link-secret", { k: "sample", t: "abc", exp });
  assertEquals((await verifyLink("test-link-secret", tok, "sample"))?.t, "abc");
  assertEquals(await verifyLink("test-link-secret", tok, "charter"), null);
  assertEquals(await verifyLink("other", tok, "sample"), null);
  const old = await signLink("test-link-secret", { k: "sample", t: "abc", exp: exp - 120 });
  assertEquals(await verifyLink("test-link-secret", old, "sample"), null);
  const last = tok.slice(-1);
  assertEquals(await verifyLink("test-link-secret", tok.slice(0, -1) + (last === "A" ? "B" : "A"), "sample"), null);
});

Deno.test("Gemini key encryption round-trips and fails with another secret", async () => {
  const enc = await encryptText("k1", "AIzaSyExampleKey1234567890");
  assert(!enc.includes("AIza"));
  assertEquals(await decryptText("k1", enc), "AIzaSyExampleKey1234567890");
  let failed = false;
  try { await decryptText("k2", enc); } catch { failed = true; }
  assert(failed);
});

Deno.test("estimate is labelled and scales with engagement", () => {
  const e = launchEstimate(66000, 25, 19);
  assert(e.label.toLowerCase().includes("estimate"));
  assertEquals(e.buyers_low, 99);   // 0.15%
  assertEquals(e.buyers_high, 495); // 0.75%
  assertEquals(e.revenue_low, 99 * 19);
  const low = launchEstimate(12000, 0, 19);
  assertEquals(low.engagement_pct, null);
  assertEquals(low.buyers_low, 12);
});
