// Shared by fp_api (builder retry) and fp_public (creator upload):
// download the voice note, transcribe it with the BUILDER's Gemini key, save it.

import { CONFIG } from "./config.ts";
import { db } from "./db.ts";
import { builderGeminiKey, transcribeAudio } from "./gemini.ts";
import { HttpError } from "./http.ts";

// deno-lint-ignore no-explicit-any
export async function transcribeAnswer(iv: any, product: any, qid: string, actor: string): Promise<{ ok: boolean; reason?: string }> {
  const path = iv.answers?.[qid]?.audio_path as string | undefined;
  if (!path) return { ok: false, reason: "no_audio" };
  const setStatus = (patch: Record<string, unknown>) =>
    db().rpc("fp_interview_set_answer", { p_id: iv.id, p_qid: qid, p_patch: patch });

  const key = await builderGeminiKey(product.owner_id);
  if (!key) {
    await setStatus({ transcript_status: "no_key" });
    return { ok: false, reason: "no_key" };
  }
  const { data: file, error } = await db().storage.from(CONFIG.bucket).download(path);
  if (error || !file) {
    await setStatus({ transcript_status: "failed" });
    return { ok: false, reason: "no_file" };
  }
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const mime = (file.type || "audio/wav").split(";")[0];
    const text = await transcribeAudio({ key, actor, productId: product.id, bytes, mime });
    await setStatus({ transcript: text, transcript_status: "done" });
    return { ok: true };
  } catch (e) {
    await setStatus({ transcript_status: "failed" });
    return { ok: false, reason: e instanceof HttpError ? e.code : "failed" };
  }
}
