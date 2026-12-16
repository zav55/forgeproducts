// Forge Products: public links that work without login. Each link is a signed,
// single-purpose token that expires after FP_LINK_DAYS (14) and can be turned
// off by the builder at any time.
//
// Phase 1: sample_view (private pitch preview; counts opens).
// Later phases add charter approval and the interview here.

import { CONFIG, SECRETS } from "../_fp_shared/config.ts";
import { verifyLink } from "../_fp_shared/crypto.ts";
import { db, logEvent } from "../_fp_shared/db.ts";
import { CORS, fail, handleError, json, readBody, str } from "../_fp_shared/http.ts";

const actions: Record<string, (b: Record<string, unknown>) => Promise<unknown>> = {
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
    const body = await readBody(req, 20_000);
    const fn = actions[str(body.action, 40)];
    if (!fn) fail(400, "unknown_action", "Unknown action.");
    return json({ ok: true, ...(await fn(body) as object) });
  } catch (e) {
    return handleError(e);
  }
});
