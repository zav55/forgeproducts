export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string) || "https://vlemfxzahhvrkegdorpp.supabase.co";
// Public anon key of the shared ForgeOS project. Public by design (the ForgeOS
// web app ships it too); it can't read fp_* tables (RLS on, no policies).
const DEFAULT_ANON =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZsZW1meHphaGh2cmtlZ2RvcnBwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODczNzIwMTYsImV4cCI6MjEwMjk0ODAxNn0.rZ5xLMUE7UH-DFZUqC6UmRG75cV5uGAbG9a2ZM0xdiA";
export const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string) || DEFAULT_ANON;
export const FN_BASE = `${SUPABASE_URL}/functions/v1/`;
/** Same key the ForgeOS web app uses, so the login is the same token. */
export const TOKEN_KEY = "forgeos_session_token";
