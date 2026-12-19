// Forge Products: public links that work without login. Each link is a signed,
// single-purpose token that expires after FP_LINK_DAYS (14) and can be turned
// off by the builder at any time.
//
// Phase 1: sample_view (private pitch preview; counts opens).
// Phase 1b: charter_view, charter_respond (creator approves or asks for changes).
// Phase 2: interview_view, interview_answer, interview_audio_upload,
// interview_audio_done, interview_complete.

import { CONFIG, SECRETS } from "../_fp_shared/config.ts";
import { verifyLink } from "../_fp_shared/crypto.ts";
import { db, logEvent } from "../_fp_shared/db.ts";
import { CORS, fail, handleError, json, readBody, str } from "../_fp_shared/http.ts";
import { transcribeAnswer } from "../_fp_shared/interview.ts";

// deno-lint-ignore no-explicit-any
async function charterFromLink(token: unknown): Promise<{ c: any; p: any }> {
  const claims = await verifyLink(SECRETS.linkSecret, str(token, 600), "charter");
  if (!claims) fail(404, "link_invalid", "This link isn't valid or has expired. Ask for a new one.");
  const { data: c } = await db().from("fp_charters")
    .select("id, product_id, version, content, creator_status, creator_notes, creator_name, approved_at, link_expires_at")
    .eq("link_token", claims.t).maybeSingle();
  if (!c || (c.link_expires_at && new Date(c.link_expires_at) < new Date())) {
    fail(404, "link_invalid", "This link isn't valid or has expired. Ask for a new one.");
  }
  const { data: p } = await db().from("fp_products").select("id, creator_handle, creator_name, status").eq("id", c.product_id).maybeSingle();
  if (!p || p.status === "archived") fail(404, "link_invalid", "This link isn't valid or has expired. Ask for a new one.");
  return { c, p };
}

// deno-lint-ignore no-explicit-any
async function interviewFromLink(token: unknown): Promise<{ iv: any; p: any }> {
  const claims = await verifyLink(SECRETS.linkSecret, str(token, 600), "interview");
  if (!claims) fail(404, "link_invalid", "This link isn't valid or has expired. Ask for a new one.");
  const { data: iv } = await db().from("fp_interviews").select("*").eq("link_token", claims.t).maybeSingle();
  if (!iv || (iv.link_expires_at && new Date(iv.link_expires_at) < new Date())) {
    fail(404, "link_invalid", "This link isn't valid or has expired. Ask for a new one.");
  }
  const { data: p } = await db().from("fp_products").select("id, owner_id, creator_handle, creator_name, title, status").eq("id", iv.product_id).maybeSingle();
  if (!p || p.status === "archived") fail(404, "link_invalid", "This link isn't valid or has expired. Ask for a new one.");
  return { iv, p };
}
// deno-lint-ignore no-explicit-any
function publicAnswers(iv: any) {
  const out: Record<string, { text: string; has_audio: boolean; transcript: string; transcript_status: string }> = {};
  for (const [k, a] of Object.entries(iv.answers || {}) as [string, Record<string, unknown>][]) {
    out[k] = { text: String(a.text || ""), has_audio: !!a.audio_path, transcript: String(a.transcript || ""), transcript_status: String(a.transcript_status || "") };
  }
  return out;
}
// deno-lint-ignore no-explicit-any
function checkQid(iv: any, q: unknown): string {
  const id = str(q, 20);
  if (!(iv.questions || []).some((x: { id: string }) => x.id === id)) fail(400, "bad_question", "That question isn't part of this interview.");
  return id;
}
const AUDIO_TYPES: Record<string, string> = { "audio/wav": "wav", "audio/x-wav": "wav", "audio/webm": "webm", "audio/mp4": "m4a", "audio/mpeg": "mp3", "audio/ogg": "ogg" };

const actions: Record<string, (b: Record<string, unknown>) => Promise<unknown>> = {
  async interview_view(b) {
    const { iv, p } = await interviewFromLink(b.token);
    if (b.count !== false) await logEvent({ product_id: p.id, actor: "creator", action: "interview.open" });
    return {
      handle: p.creator_handle, name: p.creator_name, title: p.title,
      questions: (iv.questions || []).map((q: { id: string; q: string; why: string }) => ({ id: q.id, q: q.q, why: q.why })),
      answers: publicAnswers(iv), status: iv.status,
    };
  },

  async interview_answer(b) {
    const { iv, p } = await interviewFromLink(b.token);
    const q = checkQid(iv, b.qid);
    const text = str(b.text, 8000);
    const { data, error } = await db().rpc("fp_interview_set_answer", { p_id: iv.id, p_qid: q, p_patch: { text } });
    if (error) fail(500, "db_error", "Couldn't save your answer. Try again.");
    await logEvent({ product_id: p.id, actor: "creator", action: "interview.answer", detail: { qid: q, chars: text.length } });
    return { saved: true, answers: publicAnswers({ answers: data }) };
  },

  async interview_audio_upload(b) {
    const { iv, p } = await interviewFromLink(b.token);
    const q = checkQid(iv, b.qid);
    const mime = str(b.mime, 40).split(";")[0];
    const ext = AUDIO_TYPES[mime];
    if (!ext) fail(400, "bad_audio", "That recording format isn't supported.");
    const path = `${p.id}/voice/${q}-${Date.now()}.${ext}`;
    const { data, error } = await db().storage.from(CONFIG.bucket).createSignedUploadUrl(path);
    if (error || !data) fail(500, "storage_error", "Couldn't prepare the upload. Try again.");
    return { path, token: data.token };
  },

  async interview_audio_done(b) {
    const { iv, p } = await interviewFromLink(b.token);
    const q = checkQid(iv, b.qid);
    const path = str(b.path, 200);
    if (!path.startsWith(`${p.id}/voice/${q}-`)) fail(400, "bad_path", "Upload the voice note first.");
    const name = path.split("/").pop() || "";
    const { data: list } = await db().storage.from(CONFIG.bucket).list(`${p.id}/voice`, { search: name });
    if (!list?.some((f) => f.name === name)) fail(400, "no_audio", "The voice note didn't upload. Try again.");
    const { data, error } = await db().rpc("fp_interview_set_answer", {
      p_id: iv.id, p_qid: q, p_patch: { audio_path: path, transcript: "", transcript_status: "pending" },
    });
    if (error) fail(500, "db_error", "Couldn't save your voice note. Try again.");
    await logEvent({ product_id: p.id, actor: "creator", action: "interview.voice", detail: { qid: q } });
    const r = await transcribeAnswer({ ...iv, answers: data }, p, q, "creator");
    const { data: fresh } = await db().from("fp_interviews").select("answers").eq("id", iv.id).single();
    return { saved: true, transcribed: r.ok, answers: publicAnswers({ answers: fresh?.answers || data }) };
  },

  async interview_complete(b) {
    const { iv, p } = await interviewFromLink(b.token);
    const at = new Date().toISOString();
    await db().from("fp_interviews").update({ status: "completed", completed_at: iv.completed_at || at, updated_at: at }).eq("id", iv.id);
    await logEvent({ product_id: p.id, actor: "creator", action: "interview.complete" });
    return { status: "completed" };
  },

  async charter_view(b) {
    const { c, p } = await charterFromLink(b.token);
    if (b.count !== false) await logEvent({ product_id: c.product_id, actor: "creator", action: "charter.open", detail: { version: c.version } });
    return {
      handle: p.creator_handle, name: p.creator_name, version: c.version, content: c.content,
      status: c.creator_status, notes: c.creator_notes, approved_by: c.creator_name, approved_at: c.approved_at,
    };
  },

  async charter_respond(b) {
    const { c, p } = await charterFromLink(b.token);
    if (c.creator_status === "approved") fail(409, "already_approved", "You already approved this charter. Thank you!");
    const decision = str(b.decision, 20);
    const notes = str(b.notes, 3000);
    const name = str(b.name, 80);
    if (decision === "approve") {
      if (name.length < 2) fail(400, "need_name", "Type your name to approve.");
      const at = new Date().toISOString();
      const { error } = await db().from("fp_charters").update({
        creator_status: "approved", creator_name: name, creator_notes: notes || null, approved_at: at, responded_at: at, updated_at: at,
      }).eq("id", c.id).neq("creator_status", "approved");
      if (error) fail(500, "db_error", "Couldn't save your answer. Try again.");
      await db().from("fp_products").update({ status: "interview", updated_at: at }).eq("id", p.id).eq("status", "charter");
      await logEvent({ product_id: p.id, actor: "creator", action: "charter.approve", detail: { version: c.version } });
      return { status: "approved" };
    }
    if (decision === "changes") {
      if (notes.length < 3) fail(400, "need_notes", "Tell us what you'd like to change.");
      const at = new Date().toISOString();
      const { error } = await db().from("fp_charters").update({
        creator_status: "changes", creator_notes: notes, creator_name: name || null, responded_at: at, updated_at: at,
      }).eq("id", c.id).neq("creator_status", "approved");
      if (error) fail(500, "db_error", "Couldn't save your answer. Try again.");
      await logEvent({ product_id: p.id, actor: "creator", action: "charter.changes", detail: { version: c.version } });
      return { status: "changes" };
    }
    fail(400, "bad_decision", "Choose approve or ask for changes.");
  },

  async sample_view(b) {
    const claims = await verifyLink(SECRETS.linkSecret, str(b.token, 600), "sample");
    if (!claims) fail(404, "link_invalid", "This preview link isn't valid or has expired.");
    const { data: s } = await db().from("fp_samples")
      .select("id, product_id, content, estimate, cover_path, preview_pdf_path, link_expires_at")
      .eq("preview_token", claims.t).maybeSingle();
    if (!s || (s.link_expires_at && new Date(s.link_expires_at) < new Date())) {
      fail(404, "link_invalid", "This preview link isn't valid or has expired.");
    }
    const { data: p } = await db().from("fp_products").select("creator_handle, status").eq("id", s.product_id).maybeSingle();
    if (!p || p.status === "archived") fail(404, "link_invalid", "This preview link isn't valid or has expired.");

    // Count an open once per viewer session (the page sends count:false on reloads).
    if (b.count !== false) {
      await db().rpc("fp_sample_opened", { p_token: claims.t });
      await logEvent({ product_id: s.product_id, actor: "viewer", action: "sample.open" });
    }

    const sign = async (path: string | null) => {
      if (!path) return null;
      const { data } = await db().storage.from(CONFIG.bucket).createSignedUrl(path, 900);
      return data?.signedUrl || null;
    };
    const c = s.content || {};
    return {
      handle: p.creator_handle,
      watermark: `Sample made for @${p.creator_handle} — not for sale`,
      title: c.title, subtitle: c.subtitle,
      toc: c.toc || [], intro: c.intro || "", fans_ask: c.fans_ask || [],
      chapter: c.chapter ? { number: c.chapter.number, title: c.chapter.title } : null,
      estimate: s.estimate,
      cover_url: await sign(s.cover_path),
      pdf_url: await sign(s.preview_pdf_path),
    };
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "Use POST." }, 405);
  try {
    const body = await readBody(req, 40_000);
    const fn = actions[str(body.action, 40)];
    if (!fn) fail(400, "unknown_action", "Unknown action.");
    return json({ ok: true, ...(await fn(body) as object) });
  } catch (e) {
    return handleError(e);
  }
});
