// Gemini, called with the BUILDER's own key (stored encrypted in fp_builder_keys).

import { CONFIG, SECRETS } from "./config.ts";
import { decryptText } from "./crypto.ts";
import { db, logEvent } from "./db.ts";
import { fail } from "./http.ts";

export async function builderGeminiKey(ownerId: string): Promise<string | null> {
  const { data } = await db().from("fp_builder_keys").select("key_enc")
    .eq("owner_id", ownerId).eq("provider", "gemini").maybeSingle();
  if (!data?.key_enc || !SECRETS.keySecret) return null;
  try {
    return await decryptText(SECRETS.keySecret, data.key_enc);
  } catch {
    return null;
  }
}

/** Cover illustration. Never a real person: no faces, no people, no text. */
export async function coverImage(opts: {
  key: string; actor: string; productId: string; title: string; niche: string; mood: string;
}): Promise<{ bytes: Uint8Array; mime: string }> {
  const prompt = [
    `Editorial book-cover illustration for an ebook titled "${opts.title}" about ${opts.niche}.`,
    `Mood: ${opts.mood}. Strictly black and white, high contrast, minimal, abstract or symbolic objects only.`,
    "No people, no faces, no hands, no portraits, no real persons, no logos, no letters, no words, no text.",
    "Portrait orientation, lots of empty space at the top for a title.",
  ].join(" ");

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(CONFIG.geminiImageModel)}:generateContent`;
  const r = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": opts.key },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "3:4" } },
    }),
  });
  const txt = await r.text();
  await logEvent({
    product_id: opts.productId, actor: opts.actor, action: "gemini.cover",
    model: CONFIG.geminiImageModel, detail: { status: r.status },
  });
  if (r.status === 400 || r.status === 401 || r.status === 403) {
    fail(400, "gemini_key", "Gemini didn't accept your key. Check it in Settings.");
  }
  if (!r.ok) fail(502, "gemini_error", "Gemini couldn't make the cover. Try again.");
  // deno-lint-ignore no-explicit-any
  let j: any = null;
  try { j = JSON.parse(txt); } catch { /* handled below */ }
  // deno-lint-ignore no-explicit-any
  const part = (j?.candidates?.[0]?.content?.parts || []).find((p: any) => p?.inlineData?.data);
  if (!part) fail(502, "gemini_no_image", "Gemini didn't return an image. Try again.");
  const bin = atob(part.inlineData.data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes, mime: part.inlineData.mimeType || "image/png" };
}

/** Voice note -> text with the builder's Gemini key (Flash-Lite by default). */
export async function transcribeAudio(opts: {
  key: string; actor: string; productId: string; bytes: Uint8Array; mime: string;
}): Promise<string> {
  let bin = "";
  const CH = 0x8000;
  for (let i = 0; i < opts.bytes.length; i += CH) bin += String.fromCharCode(...opts.bytes.subarray(i, i + CH));
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(CONFIG.geminiTranscribeModel)}:generateContent`;
  const r = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": opts.key },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [
        { text: "Transcribe this voice note word for word, in the language it is spoken. Keep the speaker's own words; only fix obvious filler like 'um'. Return only the transcript text." },
        { inline_data: { mime_type: opts.mime, data: btoa(bin) } },
      ] }],
    }),
    signal: AbortSignal.timeout(90_000),
  });
  const txt = await r.text();
  // deno-lint-ignore no-explicit-any
  let j: any = null;
  try { j = JSON.parse(txt); } catch { /* handled below */ }
  await logEvent({
    product_id: opts.productId, actor: opts.actor, action: "gemini.transcribe", model: CONFIG.geminiTranscribeModel,
    input_tokens: j?.usageMetadata?.promptTokenCount, output_tokens: j?.usageMetadata?.candidatesTokenCount,
    detail: { status: r.status, bytes: opts.bytes.length },
  });
  if (r.status === 400 && /api key/i.test(txt)) fail(400, "gemini_key", "The builder's Gemini key was rejected.");
  if (!r.ok) fail(502, "transcribe_failed", "Couldn't turn the voice note into text. It's saved; we'll try again.");
  // deno-lint-ignore no-explicit-any
  const text = (j?.candidates?.[0]?.content?.parts || []).map((p: any) => p?.text || "").join("").trim();
  if (!text) fail(502, "transcribe_failed", "Couldn't turn the voice note into text. It's saved; we'll try again.");
  return text.slice(0, 20000);
}
