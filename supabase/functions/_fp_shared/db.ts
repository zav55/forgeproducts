import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.119.2";
import { SECRETS } from "./config.ts";
import { fail } from "./http.ts";

let client: SupabaseClient | null = null;

/** Service-role client. Only ever used inside edge functions. */
export function db(): SupabaseClient {
  if (!SECRETS.supabaseUrl || !SECRETS.serviceKey) fail(500, "not_configured", "Server setup is incomplete.");
  if (!client) {
    client = createClient(SECRETS.supabaseUrl, SECRETS.serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

/** Throws a readable error when a Supabase call failed. */
export function must<T>(res: { data: T; error: { message: string } | null }, what: string): T {
  if (res.error) {
    console.error(what, res.error.message);
    fail(500, "db_error", `Couldn't ${what} just now. Try again.`);
  }
  return res.data;
}

export type EventRow = {
  product_id?: string | null;
  actor: string;
  action: string;
  detail?: Record<string, unknown>;
  model?: string;
  input_tokens?: number;
  output_tokens?: number;
  cost_usd?: number;
};

/** Audit log. Never throws: logging must not break the action it records. */
export async function logEvent(row: EventRow): Promise<void> {
  try {
    const { error } = await db().from("fp_events").insert({ detail: {}, ...row });
    if (error) console.error("fp_events insert", error.message);
  } catch (e) {
    console.error("fp_events insert", e);
  }
}
