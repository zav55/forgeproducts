// Forge Products: every switchable value lives here, read from Supabase secrets
// with a safe default. Change a model by setting the secret, no code change.

const env = (k: string) => Deno.env.get(k) || "";

export const CONFIG = {
  // Claude model for all text (audit, sample, charter, interview, chapters, launch kit).
  aiModel: env("FP_AI_MODEL") || "claude-haiku-5-5",
  // Price per 1M tokens for the cost column in fp_events (USD). Haiku 5.5 list price.
  aiPriceInPerM: Number(env("FP_AI_PRICE_IN_PER_M") || 0.10),
  aiPriceOutPerM: Number(env("FP_AI_PRICE_OUT_PER_M") || 0.50),

  // Gemini models used with the BUILDER's own key.
  geminiImageModel: env("FP_GEMINI_IMAGE_MODEL") || "gemini-2.5-flash-image",
  geminiTranscribeModel: env("FP_GEMINI_TRANSCRIBE_MODEL") || "gemini-2.5-flash-lite",

  // Creator / preview links: lifetime in days.
  linkDays: Number(env("FP_LINK_DAYS") || 14),

  // Where the Forge Products web app lives (used to build share links).
  appUrl: (env("FP_APP_URL") || "https://forgeproducts.vercel.app").replace(/\/+$/, ""),

  bucket: "fp_files",
};

const sessionSecret = env("SESSION_SIGNING_SECRET");   // ForgeOS login tokens (shared)

// FP_KEY_SECRET / FP_LINK_SECRET are optional. When they're not set, each is
// derived from the ForgeOS signing secret with its own label, so neither can be
// used as the other or as a ForgeOS login token. Note: if a secret is added or
// changed later, saved Gemini keys must be re-entered and old links stop working.
const derived = (label: string) => (sessionSecret ? `forge-products:${label}:${sessionSecret}` : "");

export const SECRETS = {
  supabaseUrl: env("SB_PROJECT_URL") || env("SUPABASE_URL"),
  serviceKey: env("SB_SERVICE_ROLE_KEY") || env("SUPABASE_SERVICE_ROLE_KEY"),
  anthropicKey: env("ANTHROPIC_API_KEY"),
  sessionSecret,
  ownerEmails: env("OWNER_EMAILS"),                              // ForgeOS admins (shared)
  keySecret: env("FP_KEY_SECRET") || derived("gemini-keys"),     // encrypts builders' Gemini keys
  linkSecret: env("FP_LINK_SECRET") || derived("links"),         // signs creator / preview links
};
