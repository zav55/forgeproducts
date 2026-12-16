// localStorage can throw (private mode, blocked storage). Never let it break the app.
export function lsGet(k: string): string {
  try { return localStorage.getItem(k) || ""; } catch { return ""; }
}
export function lsSet(k: string, v: string) {
  try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* ignore */ }
}
export function ssGet(k: string): string {
  try { return sessionStorage.getItem(k) || ""; } catch { return ""; }
}
export function ssSet(k: string, v: string) {
  try { sessionStorage.setItem(k, v); } catch { /* ignore */ }
}
