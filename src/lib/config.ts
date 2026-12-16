export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string) || "https://vlemfxzahhvrkegdorpp.supabase.co";
export const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string) || "";
export const FN_BASE = `${SUPABASE_URL}/functions/v1/`;
/** Same key the ForgeOS web app uses, so the login is the same token. */
export const TOKEN_KEY = "forgeos_session_token";
