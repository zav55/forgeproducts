import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./config";

// Used only for the emailed sign-in code and for uploading the preview PDF to a
// one-time signed upload URL. All data goes through the fp_api edge function.
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY || "missing-anon-key", {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
