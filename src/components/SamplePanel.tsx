import { motion } from "framer-motion";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ago, fmtMoney, fmtNum } from "../lib/format";
import { supabase } from "../lib/supabase";
import type { Estimate, SampleContent } from "../lib/types";
import type { ProductData } from "../pages/ProductPage";
import { Working } from "./AuditPanel";
import { Button, ease, Icon, useToast } from "./ui";

const WORKING = ["Writing the table of contents…", "Drafting the introduction…", "Writing one full chapter…", "Adding a worksheet…"];

export function Prose({ text, forCreator }: { text: string; forCreator?: boolean }) {
  const blocks = String(text || "").split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return (
    <div className="prose">
      {blocks.map((b, i) => b.startsWith("## ")
        ? <h4 key={i}>{b.slice(3)}</h4>
        : <p key={i}>{b.split(/(\[ASK CREATOR:[^\]]*\])/g).map((part, j) => part.startsWith("[ASK CREATOR:") ? <span key={j} className="ask">{forCreator ? "[Your story here:" + part.slice(13) : part}</span> : part)}</p>)}
    </div>
  );
}

export function CoverPreview({ c, handle, url }: { c: Pick<SampleContent, "title" | "subtitle">; handle: string; url: string | null }) {
  return (
    <div className={`cover ${url ? "has-img" : ""}`}>
      {url && <img src={url} alt="" />}
      <div>
        <div className="t">{c.title}</div>
        <div><span className="s">{c.subtitle}</span></div>
      </div>
      <div><span className="w">Sample for @{handle} · not for sale</span></div>
    </div>
  );
}

export function EstimateCard({ e }: { e: Estimate }) {
  return (
    <div className="card stack" style={{ gap: 10 }}>
      <span className="eyebrow">Estimated launch range</span>
      <div className="score" style={{ fontSize: 30 }}>{fmtMoney(e.revenue_low)} – {fmtMoney(e.revenue_high)}</div>
      <p className="small muted">{e.buyers_low}–{e.buyers_high} buyers at {fmtMoney(e.price)} from {fmtNum(e.followers)} followers.</p>
      <p className="tiny" style={{ fontWeight: 600 }}>{e.label}</p>
      <ul className="tiny faint" style={{ margin: 0, paddingLeft: 16 }}>{e.assumptions.map((a, i) => <li key={i}>{a}</li>)}</ul>
    </div>
  );
}

export function SamplePanel({ data, canEdit, onChange, onNext }: { data: ProductData; canEdit: boolean; onChange: () => Promise<unknown>; onNext?: () => void }) {
  const toast = useToast();
  const { me } = useAuth();
  const [busy, setBusy] = useState<"" | "gen" | "cover" | "link" | "pdf" | "off">("");
  const [link, setLink] = useState<string>("");
  const s = data.sample;
  const p = data.product;

  async function generate() {
    if (s && !confirm("Make a new sample? The current preview link will stop working.")) return;
    setBusy("gen");
    try { await api("sample_generate", { id: p.id }); setLink(""); await onChange(); toast("Sample ready"); }
    catch (e) { toast((e as Error).message, true); }
    setBusy("");
  }

  async function cover() {
    setBusy("cover");
    try { await api("sample_cover", { id: p.id }); await onChange(); toast("Cover ready"); }
    catch (e) { toast((e as Error).message, true); }
    setBusy("");
  }

  async function makePdf(): Promise<Blob> {
    const { renderSamplePdf } = await import("../pdf/SamplePdf");
    return renderSamplePdf(s!.content, p.creator_handle, s!.cover_url);
  }

  async function download() {
    setBusy("pdf");
    try {
      const blob = await makePdf();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${p.creator_handle}-sample.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (e) { toast("Couldn't make the PDF. " + (e as Error).message, true); }
    setBusy("");
  }

  async function publishLink() {
    setBusy("link");
    try {
      const blob = await makePdf();
      const up = await api<{ path: string; token: string }>("sample_pdf_upload_url", { id: p.id });
      const { error } = await supabase.storage.from("fp_files").uploadToSignedUrl(up.path, up.token, blob, { contentType: "application/pdf" });
      if (error) throw new Error("The PDF didn't upload. Try again.");
      const r = await api<{ url: string }>("sample_publish_link", { id: p.id, pdf_path: up.path });
      setLink(r.url);
      try { await navigator.clipboard.writeText(r.url); toast("Private link copied"); } catch { toast("Private link ready"); }
      await onChange();
    } catch (e) { toast((e as Error).message, true); }
    setBusy("");
  }

  async function revoke() {
    if (!confirm("Turn off the preview link? Anyone who has it won't be able to open it.")) return;
    setBusy("off");
    try { await api("sample_link_revoke", { id: p.id }); setLink(""); await onChange(); toast("Link turned off"); }
    catch (e) { toast((e as Error).message, true); }
    setBusy("");
  }

  if (busy === "gen") return <Working lines={WORKING} />;

  if (!s) {
    return (
      <div className="card pad-lg stack" style={{ alignItems: "flex-start", gap: 14 }}>
        <span className="eyebrow">Step 3 · Sample for the pitch</span>
        <h2>Show @{p.creator_handle} what their ebook could look like</h2>
        <p className="muted">A cover, a 4–5 page preview PDF (contents, intro, one chapter) and an estimated launch range. Built only from their public content. Every page says "Sample made for @{p.creator_handle} — not for sale".</p>
        {canEdit && <Button size="lg" onClick={generate}>{Icon.spark()} Make the sample</Button>}
      </div>
    );
  }

  const c = s.content;
  return (
    <div className="stack-lg">
      <div className="grid-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", alignItems: "start" }}>
        <motion.div className="stack" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.45, ease }}>
          <div style={{ maxWidth: 340, width: "100%", margin: "0 auto" }}>
            <CoverPreview c={c} handle={p.creator_handle} url={s.cover_url} />
          </div>
          {canEdit && (
            me?.gemini_key
              ? <Button variant="ghost" block loading={busy === "cover"} disabled={!!busy} onClick={cover}>{Icon.image()} {s.has_cover ? "New cover" : "Make a cover"}</Button>
              : <Link to="/settings" className="btn ghost block">{Icon.image()} Add your Gemini key for a cover</Link>
          )}
        </motion.div>

        <div className="stack">
          <div className="card stack" style={{ gap: 14 }}>
            <span className="eyebrow">Private preview link</span>
            {s.link_live ? (
              <>
                <div className="row" style={{ gap: 12 }}>
                  <span className="score" style={{ fontSize: 30 }}>{s.open_count}</span>
                  <div className="small">
                    <div style={{ fontWeight: 600 }}>{s.open_count === 1 ? "open" : "opens"}</div>
                    <div className="faint">{s.last_opened_at ? `Last opened ${ago(s.last_opened_at)}` : "Not opened yet"}</div>
                  </div>
                </div>
                {link && (
                  <div className="row" style={{ background: "var(--surface-2)", borderRadius: 12, padding: "8px 8px 8px 14px" }}>
                    <span className="grow ellipsis small mono">{link}</span>
                    <Button size="sm" variant="quiet" onClick={() => { navigator.clipboard?.writeText(link).then(() => toast("Copied"), () => {}); }}>{Icon.copy()}</Button>
                  </div>
                )}
                <p className="tiny faint">Expires {s.link_expires_at ? new Date(s.link_expires_at).toLocaleDateString() : "in 14 days"}. {link ? "" : "For security the full link is only shown once. Make a new one to copy it again."}</p>
                {canEdit && (
                  <div className="row-wrap">
                    <Button size="sm" loading={busy === "link"} disabled={!!busy} onClick={publishLink}>{Icon.link()} New link</Button>
                    <Button size="sm" variant="ghost" loading={busy === "off"} disabled={!!busy} onClick={revoke}>Turn off</Button>
                  </div>
                )}
              </>
            ) : (
              <>
                <p className="small muted">Attach it to your DM. You'll see here when @{p.creator_handle} opens it, so you know when to follow up.</p>
                {canEdit && <Button size="lg" block loading={busy === "link"} disabled={!!busy} onClick={publishLink}>{Icon.link()} Create private link</Button>}
              </>
            )}
            <Button variant="quiet" size="sm" loading={busy === "pdf"} disabled={!!busy} onClick={download}>{Icon.download()} Download preview PDF</Button>
          </div>
          <EstimateCard e={s.estimate} />
        </div>
      </div>

      <div className="card pad-lg stack-lg">
        <div className="row between">
          <div className="stack" style={{ gap: 4 }}>
            <span className="eyebrow">Sample content</span>
            <h2>{c.title}</h2>
            <p className="muted">{c.subtitle}</p>
          </div>
          {canEdit && <Button variant="quiet" size="sm" onClick={generate}>{Icon.refresh()} <span className="hide-sm">New sample</span></Button>}
        </div>
        <div className="stack" style={{ gap: 8 }}>
          <span className="eyebrow">What their audience keeps asking for</span>
          <div className="row-wrap">{c.fans_ask.map((x, i) => <span key={i} className="tag" style={{ height: "auto", padding: "6px 12px" }}>{x}</span>)}</div>
        </div>
        <div className="stack" style={{ gap: 8 }}>
          <span className="eyebrow">Contents</span>
          <ol style={{ margin: 0, paddingLeft: 20 }} className="stack">
            {c.toc.map((t, i) => <li key={i}><b>{t.title}</b> <span className="muted small">— {t.summary}</span></li>)}
          </ol>
        </div>
        <details>
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>Introduction</summary>
          <div style={{ marginTop: 10 }}><Prose text={c.intro} /></div>
        </details>
        <details>
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>Chapter {c.chapter.number}: {c.chapter.title}</summary>
          <div style={{ marginTop: 10 }}>
            <Prose text={c.chapter.body} />
            <div className="card" style={{ boxShadow: "none" }}>
              <b>{c.chapter.worksheet.title}</b>
              <ol className="small muted" style={{ marginBottom: 0 }}>{c.chapter.worksheet.prompts.map((q, i) => <li key={i}>{q}</li>)}</ol>
            </div>
          </div>
        </details>
        {c.self_check && <p className="tiny faint"><b>AI self-check:</b> {c.self_check}</p>}
      </div>
      {onNext && (
        <div className="card row between" style={{ flexWrap: "wrap", gap: 12 }}>
          <div className="small"><b>Creator said yes?</b> <span className="muted">Next, write the charter and send it for approval.</span></div>
          <Button onClick={onNext}>Go to charter {Icon.arrow()}</Button>
        </div>
      )}
    </div>
  );
}
