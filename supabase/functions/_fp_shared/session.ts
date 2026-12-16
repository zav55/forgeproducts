// Reuses the ForgeOS login: the same HMAC-SHA256 session token that
// verify-email / whop-auth issue (localStorage.forgeos_session_token), checked
// with the same SESSION_SIGNING_SECRET. The workspace is re-resolved on every
// call with ForgeOS's own fg_workspace_for, so a lapsed plan loses access.

import { SECRETS } from "./config.ts";
import { b64urlToBytes, hmac, safeEqual } from "./crypto.ts";
import { db } from "./db.ts";
import { fail } from "./http.ts";

type Claims = { email?: string; owner_email?: string; plan_key?: string; role?: string; exp?: number };

export type Who = {
  email: string;       // the builder (owner of their products)
  workspace: string;   // ForgeOS workspace: where their creators live
  admin: boolean;      // in OWNER_EMAILS: sees every product
  plan: string;
};

export async function verifyToken(token: string): Promise<Claims | null> {
  const secret = SECRETS.sessionSecret;
  if (!secret || !token || token.indexOf(".") < 0 || token.length > 4000) return null;
  const [body, sig] = token.split(".");
  if (!safeEqual(await hmac(secret, body), sig || "")) return null;
  try {
    const claims = JSON.parse(new TextDecoder().decode(b64urlToBytes(body))) as Claims;
    if (typeof claims.exp !== "number" || claims.exp < Math.floor(Date.now() / 1000)) return null;
    return claims;
  } catch {
    return null;
  }
}

export function adminEmails(): string[] {
  return SECRETS.ownerEmails.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
}

export async function requireWho(req: Request, body: Record<string, unknown>): Promise<Who> {
  const token = String(req.headers.get("x-forgeos-session") || body.sessionToken || "");
  const claims = await verifyToken(token);
  if (!claims) fail(401, "session_expired", "Your session ended. Sign in again.");
  const email = String(claims.email || claims.owner_email || "").toLowerCase();
  if (!email) fail(401, "session_expired", "Your session ended. Sign in again.");

  const admin = adminEmails().includes(email);
  const { data, error } = await db().rpc("fg_workspace_for", { p_email: email });
  if (error) fail(503, "server_busy", "Couldn't check your account just now. Try again.");
  let workspace = String(data || "").toLowerCase();
  if (!workspace && admin) workspace = email;
  if (!workspace) fail(402, "no_plan", "Your Forge plan isn't active. Renew it to use Forge Products.");

  return { email, workspace, admin, plan: String(claims.plan_key || "") };
}
