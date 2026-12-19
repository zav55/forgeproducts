// Forge Products: builder API (signed-in). POST { action, ... } with the ForgeOS
// session token in the x-forgeos-session header.
//
// Phase 2 actions: interview_generate, interview_save_questions, interview_send,
// interview_link_revoke, interview_transcribe.
// Phase 1b actions: charter_generate, charter_save, charter_send, charter_link_revoke.
// Phase 1 actions: me, key_save, key_delete, creators, creator, scan,
// product_create, products, product, product_update, product_archive,
// audit_run, direction_choose, sample_generate, sample_cover,
// sample_pdf_upload_url, sample_publish_link, sample_link_revoke.
//
// Reads Forge's creator data through two read-only SQL helpers; never writes to
// ForgeOS / Deal Rooms tables. A missing scan is run through ForgeOS's own
// creator-scan function with the builder's token (their limits, their Pipeline).

import { CONFIG, SECRETS } from "../_fp_shared/config.ts";
import { encryptText, randomId, signLink } from "../_fp_shared/crypto.ts";
import { db, logEvent, must } from "../_fp_shared/db.ts";
import { CORS, fail, handleError, json, readBody, str } from "../_fp_shared/http.ts";
import { requireWho, type Who } from "../_fp_shared/session.ts";
import { generateJson } from "../_fp_shared/ai.ts";
import { AUDIT_SYSTEM, AuditSchema, auditPrompt, CHARTER_SYSTEM, CharterSchema, charterPrompt, creatorDossier, INTERVIEW_SYSTEM, InterviewSchema, interviewPrompt, SAMPLE_SYSTEM, SampleSchema, samplePrompt } from "../_fp_shared/prompts.ts";
import { launchEstimate } from "../_fp_shared/estimate.ts";
import { builderGeminiKey, coverImage } from "../_fp_shared/gemini.ts";
import { transcribeAnswer } from "../_fp_shared/interview.ts";

type Body = Record<string, unknown>;
const SOURCES = ["pipeline", "vault", "clip_queue", "deal_room"] as const;
const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

// ── Helpers ─────────────────────────────────────────────────────────────
// deno-lint-ignore no-explicit-any
async function loadProduct(who: Who, id: unknown): Promise<any> {
  const pid = str(id, 64);
  if (!isUuid(pid)) fail(400, "bad_id", "That product doesn't exist.");
  const p = must(await db().from("fp_products").select("*").eq("id", pid).maybeSingle(), "load the product");
  if (!p || (p.owner_id !== who.email && !who.admin)) fail(404, "not_found", "That product doesn't exist.");
  return p;
}

async function forgeDetail(who: Who, source: string, ref: string) {
  const { data, error } = await db().rpc("fp_forge_creator_detail", {
    p_workspace: who.workspace, p_email: who.email, p_admin: who.admin, p_source: source, p_ref: ref,
  });
  if (error) { console.error(error.message); fail(500, "db_error", "Couldn't read this creator from Forge."); }
  return data;
}

// deno-lint-ignore no-explicit-any
function sourceRefs(d: any): unknown[] {
  const refs: unknown[] = [{ table: tableFor(d.source), id: d.ref }];
  if (d.pipeline?.id) refs.push({ table: "so_creators", id: d.pipeline.id });
  if (d.deep) refs.push({ table: "so_creator_deep", handle: d.handle, at: d.deep.extracted_at });
  if (d.creator_file) refs.push({ table: "so_creator_files", handle: d.handle, at: d.creator_file.generated_at });
  if (d.memory) refs.push({ table: "so_creator_memory", handle: d.handle });
  if (d.snapshots?.length) refs.push({ table: "so_creator_snapshots", handle: d.handle, rows: d.snapshots.length });
  if (d.scan_job) refs.push({ table: "so_scan_jobs", handle: d.handle, at: d.scan_job.updated_at });
  if (d.deal_room) refs.push({ table: "dealrooms.rooms", id: d.deal_room.id });
  if (d.deal_room_messages?.length) refs.push({ table: "dealrooms.messages", room: d.deal_room?.id, rows: d.deal_room_messages.length });
  return refs;
}
function tableFor(source: string) {
  return { pipeline: "so_creators", vault: "so_creator_vault", clip_queue: "so_clip_queue", deal_room: "dealrooms.rooms" }[source] || source;
}

/** ForgeOS stores "[]" when nothing was saved; that is not data. */
const hasText = (v: unknown) => typeof v === "string" && v.trim().length > 2 && !["[]", "{}", "null", '""'].includes(v.trim());

// deno-lint-ignore no-explicit-any
function creatorBasics(d: any) {
  const b = d.base || {};
  const p = d.pipeline || (d.source === "pipeline" ? b : {});
  return {
    name: p.name || b.name || "",
    niche: p.niche || b.niche || b.post_about || "",
    followers: Number(p.followers ?? b.followers ?? b.follower_count ?? 0) || 0,
    engagement: p.engagement ?? b.engagement ?? null,
    has_captions: hasText(p.raw_captions) || hasText(b.raw_captions),
    has_comments: hasText(p.top_comments) || hasText(b.top_comments),
    has_deep: !!d.deep,
    scanned: !!(p.scanned_at || b.scanned_at),
  };
}

async function signedUrl(path: string | null, seconds = 600): Promise<string | null> {
  if (!path) return null;
  const { data } = await db().storage.from(CONFIG.bucket).createSignedUrl(path, seconds);
  return data?.signedUrl || null;
}

// deno-lint-ignore no-explicit-any
async function latest(table: string, productId: string): Promise<any> {
  return must(await db().from(table).select("*").eq("product_id", productId)
    .order("created_at", { ascending: false }).limit(1).maybeSingle(), "load the product");
}

// deno-lint-ignore no-explicit-any
async function sampleView(s: any) {
  if (!s) return null;
  return {
    id: s.id, content: s.content, estimate: s.estimate,
    cover_url: await signedUrl(s.cover_path), pdf_url: await signedUrl(s.preview_pdf_path),
    has_pdf: !!s.preview_pdf_path, has_cover: !!s.cover_path,
    link_live: !!s.preview_token && (!s.link_expires_at || new Date(s.link_expires_at) > new Date()),
    link_expires_at: s.link_expires_at,
    opened_at: s.opened_at, last_opened_at: s.last_opened_at, open_count: s.open_count,
    created_at: s.created_at,
  };
}

// deno-lint-ignore no-explicit-any
async function latestCharter(productId: string): Promise<any> {
  return must(await db().from("fp_charters").select("*").eq("product_id", productId)
    .order("version", { ascending: false }).limit(1).maybeSingle(), "load the charter");
}
// deno-lint-ignore no-explicit-any
function charterView(c: any) {
  if (!c) return null;
  return {
    id: c.id, version: c.version, content: c.content, creator_status: c.creator_status,
    creator_notes: c.creator_notes, creator_name: c.creator_name, approved_at: c.approved_at,
    sent_at: c.sent_at, responded_at: c.responded_at, updated_at: c.updated_at,
    link_live: !!c.link_token && (!c.link_expires_at || new Date(c.link_expires_at) > new Date()),
    link_expires_at: c.link_expires_at,
  };
}
const now = () => new Date().toISOString();

// deno-lint-ignore no-explicit-any
async function interviewView(iv: any) {
  if (!iv) return null;
  // deno-lint-ignore no-explicit-any
  const answers: Record<string, any> = {};
  for (const [qid, a] of Object.entries(iv.answers || {}) as [string, Record<string, unknown>][]) {
    answers[qid] = { ...a, audio_url: await signedUrl((a.audio_path as string) || null, 1800) };
  }
  // deno-lint-ignore no-explicit-any
  const answered = (iv.questions || []).filter((q: any) => {
    const a = answers[q.id];
    return a && (String(a.text || "").trim() || String(a.transcript || "").trim() || a.audio_path);
  }).length;
  return {
    id: iv.id, charter_version: iv.charter_version, questions: iv.questions, answers, status: iv.status,
    answered, total: (iv.questions || []).length, sent_at: iv.sent_at, completed_at: iv.completed_at, updated_at: iv.updated_at,
    link_live: !!iv.link_token && (!iv.link_expires_at || new Date(iv.link_expires_at) > new Date()),
    link_expires_at: iv.link_expires_at,
  };
}
const qid = () => "q" + randomId(5);

// ── Actions ─────────────────────────────────────────────────────────────
const actions: Record<string, (who: Who, b: Body, req: Request) => Promise<unknown>> = {
  async me(who) {
    const k = await db().from("fp_builder_keys").select("key_hint, updated_at")
      .eq("owner_id", who.email).eq("provider", "gemini").maybeSingle();
    return { email: who.email, workspace: who.workspace, admin: who.admin, plan: who.plan,
             gemini_key: k.data ? { hint: k.data.key_hint, updated_at: k.data.updated_at } : null,
             ai_model: CONFIG.aiModel };
  },

  async key_save(who, b) {
    const key = str(b.gemini_key, 200);
    if (key.length < 20 || /\s/.test(key)) fail(400, "bad_key", "That doesn't look like a Gemini API key.");
    if (!SECRETS.keySecret) fail(500, "not_configured", "Key storage isn't set up on the server yet.");
    must(await db().from("fp_builder_keys").upsert({
      owner_id: who.email, provider: "gemini", key_enc: await encryptText(SECRETS.keySecret, key),
      key_hint: key.slice(-4), updated_at: new Date().toISOString(),
    }), "save your key");
    await logEvent({ actor: who.email, action: "key.save", detail: { provider: "gemini" } });
    return { saved: true, hint: key.slice(-4) };
  },

  async key_delete(who) {
    must(await db().from("fp_builder_keys").delete().eq("owner_id", who.email).eq("provider", "gemini"), "remove your key");
    await logEvent({ actor: who.email, action: "key.delete", detail: { provider: "gemini" } });
    return { deleted: true };
  },

  async creators(who) {
    const { data, error } = await db().rpc("fp_forge_creators", { p_workspace: who.workspace, p_email: who.email, p_admin: who.admin });
    if (error) { console.error(error.message); fail(500, "db_error", "Couldn't load your creators from Forge."); }
    return { creators: data || [] };
  },

  async creator(who, b) {
    const source = str(b.source, 20), ref = str(b.ref, 64);
    if (!SOURCES.includes(source as typeof SOURCES[number]) || !ref) fail(400, "bad_creator", "Pick a creator from the list.");
    const d = await forgeDetail(who, source, ref);
    if (!d) fail(404, "not_found", "That creator isn't in your Forge lists any more.");
    return { creator: { source, ref, handle: d.handle, ...creatorBasics(d), deal_room: d.deal_room || null } };
  },

  // Runs ForgeOS's own Scan (no new scraper). Uses the builder's scan limits and
  // saves into their Pipeline, as agreed.
  async scan(who, b, req) {
    const username = str(b.handle, 60).replace(/^@/, "");
    if (!/^[a-z0-9._]{1,30}$/i.test(username)) fail(400, "bad_handle", "That doesn't look like an Instagram username.");
    const deep = b.deep === true;
    const anon = Deno.env.get("SUPABASE_ANON_KEY") || "";
    const r = await fetch(`${SECRETS.supabaseUrl}/functions/v1/creator-scan`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(anon ? { apikey: anon, authorization: `Bearer ${anon}` } : {}),
        "x-forgeos-session": String(req.headers.get("x-forgeos-session") || ""),
      },
      body: JSON.stringify({ action: deep ? "deep" : "scan", username }),
    });
    // deno-lint-ignore no-explicit-any
    let out: any = {};
    try { out = await r.json(); } catch { /* empty */ }
    await logEvent({ actor: who.email, action: deep ? "forge.deep_scan" : "forge.scan", detail: { handle: username, status: r.status } });
    if (!r.ok || out?.ok === false) {
      fail(r.status >= 400 && r.status < 500 ? r.status : 502, out?.code || "scan_failed", out?.error || "Forge Scan couldn't read this creator right now.");
    }
    return { scanned: true, deep };
  },

  async product_create(who, b) {
    const source = str(b.source, 20), ref = str(b.ref, 64);
    if (!SOURCES.includes(source as typeof SOURCES[number]) || !ref) fail(400, "bad_creator", "Pick a creator from the list.");
    const d = await forgeDetail(who, source, ref);
    if (!d) fail(404, "not_found", "That creator isn't in your Forge lists any more.");
    const c = creatorBasics(d);
    const row = must(await db().from("fp_products").insert({
      owner_id: who.email, workspace: who.workspace,
      creator_name: c.name || null, creator_handle: d.handle,
      creator_source: source, creator_ref: ref, niche: c.niche || null, status: "audit",
    }).select("*").single(), "create the product");
    await logEvent({ product_id: row.id, actor: who.email, action: "product.create", detail: { source, ref, handle: d.handle } });
    return { product: row };
  },

  async products(who, b) {
    const all = b.all === true && who.admin;
    let q = db().from("fp_products").select("id, owner_id, creator_name, creator_handle, niche, title, format, price, status, whop_product_id, created_at, updated_at")
      .neq("status", "archived").order("updated_at", { ascending: false }).limit(300);
    if (!all) q = q.eq("owner_id", who.email);
    const rows = must(await q, "load your products");
    // Sample open counts, so the list can show "opened 3×".
    const ids = (rows || []).map((r: { id: string }) => r.id);
    const opens: Record<string, { open_count: number; last_opened_at: string | null }> = {};
    if (ids.length) {
      const s = must(await db().from("fp_samples").select("product_id, open_count, last_opened_at").in("product_id", ids), "load your products");
      for (const x of s || []) {
        const cur = opens[x.product_id];
        if (!cur || (x.open_count || 0) > cur.open_count) opens[x.product_id] = { open_count: x.open_count || 0, last_opened_at: x.last_opened_at };
      }
    }
    return { products: (rows || []).map((r: { id: string }) => ({ ...r, sample: opens[r.id] || null })), all };
  },

  async product(who, b) {
    const p = await loadProduct(who, b.id);
    const audit = await latest("fp_audits", p.id);
    const sample = await latest("fp_samples", p.id);
    const charter = await latestCharter(p.id);
    const interview = await latest("fp_interviews", p.id);
    return { product: p, audit, sample: await sampleView(sample), charter: charterView(charter), interview: await interviewView(interview), mine: p.owner_id === who.email };
  },

  async product_update(who, b) {
    const p = await loadProduct(who, b.id);
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    for (const k of ["title", "audience", "problem", "niche"] as const) if (typeof b[k] === "string") patch[k] = str(b[k], 600) || null;
    if (b.price !== undefined) {
      const n = Number(b.price);
      if (!Number.isFinite(n) || n < 1 || n > 9999) fail(400, "bad_price", "Price must be between $1 and $9,999.");
      patch.price = Math.round(n * 100) / 100;
    }
    const row = must(await db().from("fp_products").update(patch).eq("id", p.id).select("*").single(), "save the product");
    await logEvent({ product_id: p.id, actor: who.email, action: "product.update", detail: { fields: Object.keys(patch) } });
    return { product: row };
  },

  async product_archive(who, b) {
    const p = await loadProduct(who, b.id);
    must(await db().from("fp_products").update({ status: "archived", updated_at: new Date().toISOString() }).eq("id", p.id), "archive the product");
    await db().from("fp_samples").update({ preview_token: null }).eq("product_id", p.id);
    await db().from("fp_charters").update({ link_token: null }).eq("product_id", p.id);
    await db().from("fp_interviews").update({ link_token: null }).eq("product_id", p.id);
    await logEvent({ product_id: p.id, actor: who.email, action: "product.archive" });
    return { archived: true };
  },

  async audit_run(who, b) {
    const p = await loadProduct(who, b.id);
    const d = await forgeDetail(who, p.creator_source, p.creator_ref);
    if (!d) fail(404, "not_found", "This creator isn't in your Forge lists any more.");
    const c = creatorBasics(d);
    if (!c.has_deep && !(c.has_captions && c.has_comments)) {
      fail(409, "needs_scan", "Forge doesn't have this creator's posts and comments yet. Tap \"Get creator data\" first.");
    }
    const out = await generateJson({
      action: "ai.audit", actor: who.email, productId: p.id,
      system: AUDIT_SYSTEM, prompt: auditPrompt(creatorDossier(d)), schema: AuditSchema,
    });
    if (!Array.isArray(out.directions) || out.directions.length < 3) fail(502, "ai_bad_output", "The AI returned fewer than 3 directions. Try again.");
    const directions = out.directions.slice(0, 3).map((x) => ({
      ...x,
      score: Math.max(0, Math.min(100, Math.round(x.score))),
      price_usd: Math.max(1, Math.round(x.price_usd)),
    }));
    const row = must(await db().from("fp_audits").insert({
      product_id: p.id, source_refs: sourceRefs(d), audit: { ...out.audit, self_check: out.self_check }, directions,
    }).select("*").single(), "save the audit");
    await db().from("fp_products").update({ status: "audit", updated_at: new Date().toISOString() }).eq("id", p.id);
    return { audit: row };
  },

  async direction_choose(who, b) {
    const p = await loadProduct(who, b.id);
    const a = await latest("fp_audits", p.id);
    if (!a) fail(409, "no_audit", "Run the audit first.");
    const i = Number(b.index);
    if (![0, 1, 2].includes(i) || !a.directions?.[i]) fail(400, "bad_direction", "Pick one of the three directions.");
    const dir = { ...a.directions[i] };
    // Builder edits to the chosen direction.
    // deno-lint-ignore no-explicit-any
    const e = (b.edits || {}) as any;
    for (const k of ["title", "promise", "audience", "problem"]) if (typeof e[k] === "string" && e[k].trim()) dir[k] = str(e[k], 600);
    if (e.price_usd !== undefined) {
      const n = Number(e.price_usd);
      if (!Number.isFinite(n) || n < 1 || n > 9999) fail(400, "bad_price", "Price must be between $1 and $9,999.");
      dir.price_usd = Math.round(n);
    }
    const directions = [...a.directions];
    directions[i] = dir;
    must(await db().from("fp_audits").update({ chosen_direction: i, directions }).eq("id", a.id), "save your choice");
    const row = must(await db().from("fp_products").update({
      title: dir.title, audience: dir.audience, problem: dir.problem, price: dir.price_usd,
      format: "ebook", status: "sample", updated_at: new Date().toISOString(),
    }).eq("id", p.id).select("*").single(), "save your choice");
    await logEvent({ product_id: p.id, actor: who.email, action: "direction.choose", detail: { index: i, edited: Object.keys(e) } });
    return { product: row };
  },

  async sample_generate(who, b) {
    const p = await loadProduct(who, b.id);
    const a = await latest("fp_audits", p.id);
    if (!a || a.chosen_direction === null || a.chosen_direction === undefined) fail(409, "no_direction", "Pick a direction first.");
    const d = await forgeDetail(who, p.creator_source, p.creator_ref);
    if (!d) fail(404, "not_found", "This creator isn't in your Forge lists any more.");
    const dir = a.directions[a.chosen_direction];
    const content = await generateJson({
      action: "ai.sample", actor: who.email, productId: p.id,
      system: SAMPLE_SYSTEM, prompt: samplePrompt(creatorDossier(d), a.audit, dir), schema: SampleSchema,
    });
    const c = creatorBasics(d);
    const estimate = launchEstimate(c.followers, c.engagement, p.price ?? dir.price_usd);
    // A new sample replaces the old one's link: the old link stops working.
    await db().from("fp_samples").update({ preview_token: null }).eq("product_id", p.id);
    const row = must(await db().from("fp_samples").insert({ product_id: p.id, content, estimate }).select("*").single(), "save the sample");
    await logEvent({ product_id: p.id, actor: who.email, action: "sample.generate" });
    return { sample: await sampleView(row) };
  },

  async sample_cover(who, b) {
    const p = await loadProduct(who, b.id);
    const s = await latest("fp_samples", p.id);
    if (!s) fail(409, "no_sample", "Make the sample first.");
    const key = await builderGeminiKey(who.email);
    if (!key) fail(400, "no_gemini_key", "Add your Gemini key in Settings to make a cover.");
    const img = await coverImage({
      key, actor: who.email, productId: p.id,
      title: s.content?.title || p.title || "", niche: p.niche || "", mood: str(b.mood, 120) || "calm, confident, modern",
    });
    const path = `${p.id}/sample-cover-${Date.now()}.png`;
    must(await db().storage.from(CONFIG.bucket).upload(path, img.bytes, { contentType: img.mime, upsert: true }), "save the cover");
    must(await db().from("fp_samples").update({ cover_path: path }).eq("id", s.id), "save the cover");
    return { cover_url: await signedUrl(path) };
  },

  // The preview PDF is drawn in the builder's browser, then uploaded here.
  async sample_pdf_upload_url(who, b) {
    const p = await loadProduct(who, b.id);
    const s = await latest("fp_samples", p.id);
    if (!s) fail(409, "no_sample", "Make the sample first.");
    const path = `${p.id}/sample-preview-${Date.now()}.pdf`;
    const { data, error } = await db().storage.from(CONFIG.bucket).createSignedUploadUrl(path);
    if (error || !data) fail(500, "storage_error", "Couldn't prepare the upload. Try again.");
    return { path, upload_url: data.signedUrl, token: data.token };
  },

  async sample_publish_link(who, b) {
    const p = await loadProduct(who, b.id);
    const s = await latest("fp_samples", p.id);
    if (!s) fail(409, "no_sample", "Make the sample first.");
    const path = str(b.pdf_path, 200);
    if (!path.startsWith(`${p.id}/sample-preview-`) || !path.endsWith(".pdf")) fail(400, "bad_path", "Upload the preview PDF first.");
    const { data: list } = await db().storage.from(CONFIG.bucket).list(p.id, { search: path.split("/")[1] });
    if (!list?.length) fail(400, "no_pdf", "The preview PDF didn't upload. Try again.");
    if (!SECRETS.linkSecret) fail(500, "not_configured", "Link signing isn't set up on the server yet.");

    const t = randomId(18);
    const exp = Math.floor(Date.now() / 1000) + CONFIG.linkDays * 86400;
    must(await db().from("fp_samples").update({
      preview_pdf_path: path, preview_token: t, link_expires_at: new Date(exp * 1000).toISOString(),
    }).eq("id", s.id), "make the link");
    const token = await signLink(SECRETS.linkSecret, { k: "sample", t, exp });
    await logEvent({ product_id: p.id, actor: who.email, action: "sample.link", detail: { expires: exp } });
    return { url: `${CONFIG.appUrl}/s/${token}`, token, expires_at: new Date(exp * 1000).toISOString() };
  },

  // ── Phase 1b: charter ─────────────────────────────────────────────────
  async charter_generate(who, b) {
    const p = await loadProduct(who, b.id);
    const a = await latest("fp_audits", p.id);
    if (!a || a.chosen_direction === null || a.chosen_direction === undefined) fail(409, "no_direction", "Pick a direction first.");
    const prev = await latestCharter(p.id);
    if (prev?.creator_status === "approved") fail(409, "already_approved", "The creator already approved this charter. Edit it to make a new version.");
    const d = await forgeDetail(who, p.creator_source, p.creator_ref);
    if (!d) fail(404, "not_found", "This creator isn't in your Forge lists any more.");
    const sample = await latest("fp_samples", p.id);
    const content = await generateJson({
      action: "ai.charter", actor: who.email, productId: p.id,
      system: CHARTER_SYSTEM, prompt: charterPrompt(creatorDossier(d), a.audit, a.directions[a.chosen_direction], sample?.content), schema: CharterSchema,
    });
    content.price_usd = Math.max(1, Math.round(Number(p.price ?? content.price_usd) || 19));
    // A new version replaces the old one's link.
    await db().from("fp_charters").update({ link_token: null }).eq("product_id", p.id);
    const row = must(await db().from("fp_charters").insert({
      product_id: p.id, version: (prev?.version || 0) + 1, content, creator_status: "draft",
    }).select("*").single(), "save the charter");
    await db().from("fp_products").update({ status: "charter", updated_at: now() }).eq("id", p.id).in("status", ["audit", "sample", "charter"]);
    await logEvent({ product_id: p.id, actor: who.email, action: "charter.generate", detail: { version: row.version } });
    return { charter: charterView(row) };
  },

  async charter_save(who, b) {
    const p = await loadProduct(who, b.id);
    const prev = await latestCharter(p.id);
    if (!prev) fail(409, "no_charter", "Make the charter first.");
    const parsed = CharterSchema.safeParse(b.content);
    if (!parsed.success) fail(400, "bad_charter", "Some charter fields are missing or empty.");
    const content = parsed.data;
    if (JSON.stringify(content).length > 40_000) fail(413, "too_large", "The charter is too long.");
    if (!content.title.trim() || !content.promise.trim() || !content.audience.trim()) fail(400, "bad_charter", "Title, promise and who it's for can't be empty.");
    if (content.method.steps.some((x) => !x.name.trim() || !x.what.trim())) fail(400, "bad_charter", "Each method step needs a name and what the reader does.");
    if (content.chapters.some((x) => !x.title.trim())) fail(400, "bad_charter", "Every chapter needs a title.");
    if (content.method.steps.length < 3 || content.method.steps.length > 5) fail(400, "bad_charter", "The method needs 3 to 5 steps.");
    if (content.chapters.length < 3 || content.chapters.length > 12) fail(400, "bad_charter", "The ebook needs 3 to 12 chapters.");
    if (!Number.isFinite(content.price_usd) || content.price_usd < 1 || content.price_usd > 9999) fail(400, "bad_price", "Price must be between $1 and $9,999.");
    let row;
    if (!prev.sent_at) {
      // Never sent: edit in place.
      row = must(await db().from("fp_charters").update({ content, updated_at: now() }).eq("id", prev.id).select("*").single(), "save the charter");
    } else {
      // The creator has seen the old text: keep it, make a new version (needs approval again).
      await db().from("fp_charters").update({ link_token: null }).eq("product_id", p.id);
      row = must(await db().from("fp_charters").insert({
        product_id: p.id, version: prev.version + 1, content, creator_status: "draft",
      }).select("*").single(), "save the charter");
      if (prev.creator_status === "approved") {
        await db().from("fp_products").update({ status: "charter", updated_at: now() }).eq("id", p.id);
      }
    }
    await db().from("fp_products").update({ price: content.price_usd, title: content.title, audience: content.audience, updated_at: now() }).eq("id", p.id);
    await logEvent({ product_id: p.id, actor: who.email, action: "charter.save", detail: { version: row.version, new_version: row.id !== prev.id } });
    return { charter: charterView(row) };
  },

  async charter_send(who, b) {
    const p = await loadProduct(who, b.id);
    const c = await latestCharter(p.id);
    if (!c) fail(409, "no_charter", "Make the charter first.");
    if (c.creator_status === "approved") fail(409, "already_approved", "The creator already approved this charter.");
    if (!SECRETS.linkSecret) fail(500, "not_configured", "Link signing isn't set up on the server yet.");
    const t = randomId(18);
    const exp = Math.floor(Date.now() / 1000) + CONFIG.linkDays * 86400;
    must(await db().from("fp_charters").update({
      link_token: t, link_expires_at: new Date(exp * 1000).toISOString(),
      creator_status: "pending", sent_at: c.sent_at || now(), updated_at: now(),
    }).eq("id", c.id), "make the link");
    const token = await signLink(SECRETS.linkSecret, { k: "charter", t, exp });
    await logEvent({ product_id: p.id, actor: who.email, action: "charter.send", detail: { version: c.version, expires: exp } });
    return { url: `${CONFIG.appUrl}/c/${token}`, expires_at: new Date(exp * 1000).toISOString() };
  },

  async charter_link_revoke(who, b) {
    const p = await loadProduct(who, b.id);
    must(await db().from("fp_charters").update({ link_token: null }).eq("product_id", p.id), "turn off the link");
    await logEvent({ product_id: p.id, actor: who.email, action: "charter.link_revoke" });
    return { revoked: true };
  },

  // ── Phase 2: interview ────────────────────────────────────────────────
  async interview_generate(who, b) {
    const p = await loadProduct(who, b.id);
    const ch = await latestCharter(p.id);
    if (!ch || ch.creator_status !== "approved") fail(409, "charter_not_approved", "The creator needs to approve the charter first.");
    const prev = await latest("fp_interviews", p.id);
    if (prev && Object.keys(prev.answers || {}).length) fail(409, "has_answers", "The creator already started answering. Edit the questions instead.");
    const out = await generateJson({
      action: "ai.interview", actor: who.email, productId: p.id,
      system: INTERVIEW_SYSTEM, prompt: interviewPrompt(ch.content), schema: InterviewSchema,
    });
    const questions = out.questions.slice(0, 15).map((x) => ({ id: qid(), q: x.q, why: x.why, chapter: x.chapter }));
    if (questions.length < 3) fail(502, "ai_bad_output", "The AI returned too few questions. Try again.");
    if (prev) await db().from("fp_interviews").update({ link_token: null }).eq("product_id", p.id);
    const row = must(await db().from("fp_interviews").insert({
      product_id: p.id, charter_id: ch.id, charter_version: ch.version, questions, status: "draft",
    }).select("*").single(), "save the interview");
    await logEvent({ product_id: p.id, actor: who.email, action: "interview.generate", detail: { questions: questions.length } });
    return { interview: await interviewView(row) };
  },

  async interview_save_questions(who, b) {
    const p = await loadProduct(who, b.id);
    const iv = await latest("fp_interviews", p.id);
    if (!iv) fail(409, "no_interview", "Write the questions first.");
    if (iv.status === "completed") fail(409, "completed", "The creator already finished this interview.");
    const list = Array.isArray(b.questions) ? b.questions : [];
    if (list.length < 3 || list.length > 15) fail(400, "bad_questions", "Keep between 3 and 15 questions.");
    const known = new Set((iv.questions || []).map((q: { id: string }) => q.id));
    // deno-lint-ignore no-explicit-any
    const questions = list.map((x: any) => {
      const q = str(x?.q, 500);
      if (!q) fail(400, "bad_questions", "A question can't be empty.");
      return { id: known.has(String(x?.id)) ? String(x.id) : qid(), q, why: str(x?.why, 300), chapter: str(x?.chapter, 200) };
    });
    const row = must(await db().from("fp_interviews").update({ questions, updated_at: now() }).eq("id", iv.id).select("*").single(), "save the questions");
    await logEvent({ product_id: p.id, actor: who.email, action: "interview.save_questions", detail: { questions: questions.length } });
    return { interview: await interviewView(row) };
  },

  async interview_send(who, b) {
    const p = await loadProduct(who, b.id);
    const iv = await latest("fp_interviews", p.id);
    if (!iv) fail(409, "no_interview", "Write the questions first.");
    if (!SECRETS.linkSecret) fail(500, "not_configured", "Link signing isn't set up on the server yet.");
    const t = randomId(18);
    const exp = Math.floor(Date.now() / 1000) + CONFIG.linkDays * 86400;
    must(await db().from("fp_interviews").update({
      link_token: t, link_expires_at: new Date(exp * 1000).toISOString(),
      status: iv.status === "draft" ? "sent" : iv.status, sent_at: iv.sent_at || now(), updated_at: now(),
    }).eq("id", iv.id), "make the link");
    const token = await signLink(SECRETS.linkSecret, { k: "interview", t, exp });
    await logEvent({ product_id: p.id, actor: who.email, action: "interview.send", detail: { expires: exp } });
    return { url: `${CONFIG.appUrl}/i/${token}`, expires_at: new Date(exp * 1000).toISOString() };
  },

  async interview_link_revoke(who, b) {
    const p = await loadProduct(who, b.id);
    must(await db().from("fp_interviews").update({ link_token: null }).eq("product_id", p.id), "turn off the link");
    await logEvent({ product_id: p.id, actor: who.email, action: "interview.link_revoke" });
    return { revoked: true };
  },

  // Retry turning a saved voice note into text (e.g. after adding a Gemini key).
  async interview_transcribe(who, b) {
    const p = await loadProduct(who, b.id);
    const iv = await latest("fp_interviews", p.id);
    if (!iv) fail(409, "no_interview", "No interview yet.");
    const q = str(b.qid, 20);
    if (!iv.answers?.[q]?.audio_path) fail(400, "no_audio", "That answer has no voice note.");
    await transcribeAnswer(iv, p, q, who.email);
    return { interview: await interviewView(await latest("fp_interviews", p.id)) };
  },

  async sample_link_revoke(who, b) {
    const p = await loadProduct(who, b.id);
    must(await db().from("fp_samples").update({ preview_token: null }).eq("product_id", p.id), "turn off the link");
    await logEvent({ product_id: p.id, actor: who.email, action: "sample.link_revoke" });
    return { revoked: true };
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "Use POST." }, 405);
  try {
    const body = await readBody(req);
    const action = str(body.action, 40);
    const fn = actions[action];
    if (!fn) fail(400, "unknown_action", "Unknown action.");
    const who = await requireWho(req, body);
    const out = await fn(who, body, req);
    return json({ ok: true, ...(out as object) });
  } catch (e) {
    return handleError(e);
  }
});
