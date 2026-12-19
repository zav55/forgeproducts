import { FN_BASE, SUPABASE_ANON_KEY, TOKEN_KEY } from "./config";
import { lsGet, lsSet } from "./storage";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

type Json = Record<string, unknown>;

async function post<T>(fn: string, body: Json, withSession: boolean): Promise<T> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (SUPABASE_ANON_KEY) { headers.apikey = SUPABASE_ANON_KEY; headers.authorization = `Bearer ${SUPABASE_ANON_KEY}`; }
  if (withSession) headers["x-forgeos-session"] = lsGet(TOKEN_KEY);
  let res: Response;
  try {
    res = await fetch(FN_BASE + fn, { method: "POST", headers, body: JSON.stringify(body) });
  } catch {
    throw new ApiError(0, "offline", "You seem to be offline. Check your connection and try again.");
  }
  const data = (await res.json().catch(() => null)) as (Json & { ok?: boolean; code?: string; error?: string }) | null;
  if (!res.ok || !data || data.ok === false) {
    const code = String(data?.code || "error");
    if (code === "session_expired") { lsSet(TOKEN_KEY, ""); window.dispatchEvent(new Event("fp:signed-out")); }
    throw new ApiError(res.status, code, String(data?.error || "Something went wrong. Try again."));
  }
  return data as T;
}

/** Signed-in builder API. */
export const api = <T = Json>(action: string, body: Json = {}) => post<T>("fp_api", { action, ...body }, true);
/** ForgeOS's own Scan, called straight from the browser like the ForgeOS web app
 *  does (a deep scan can take ~2 min, too long to wait on inside fp_api). */
export const forgeScan = (handle: string, deep: boolean) =>
  post<Json>("creator-scan", { action: deep ? "deep" : "scan", username: handle.replace(/^@/, ""), sessionToken: lsGet(TOKEN_KEY) }, true);

/** Public links (no login). */
export const publicApi = <T = Json>(action: string, body: Json = {}) => post<T>("fp_public", { action, ...body }, false);

export function hasSession(): boolean {
  const t = lsGet(TOKEN_KEY);
  if (!t || t.indexOf(".") < 0) return false;
  try {
    const b = t.split(".")[0].replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(atob(b + "===".slice((b.length + 3) % 4)));
    return typeof claims.exp === "number" && claims.exp * 1000 > Date.now();
  } catch {
    return false;
  }
}
