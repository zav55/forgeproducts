import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { api } from "../lib/api";
import { ago } from "../lib/format";
import type { CharterContent } from "../lib/types";
import type { ProductData } from "../pages/ProductPage";
import { Working } from "./AuditPanel";
import { CharterDoc } from "./CharterDoc";
import { Button, ease, Icon, useToast } from "./ui";

const WORKING = ["Mapping their method…", "Writing the promise and before/after…", "Planning the chapters…", "Checking it's honest…"];

const STATUS: Record<string, { label: string; text: string }> = {
  draft: { label: "Draft", text: "Not sent yet. Edit anything, then send it to the creator." },
  pending: { label: "Waiting for the creator", text: "Sent. You'll see here when they approve or ask for changes." },
  changes: { label: "Changes asked", text: "The creator asked for changes. Edit the charter, then send the new version." },
  approved: { label: "Approved", text: "The creator approved this charter. Next comes the interview (Phase 2)." },
};

export function CharterPanel({ data, canEdit, onChange }: { data: ProductData; canEdit: boolean; onChange: () => Promise<unknown> }) {
  const toast = useToast();
  const [busy, setBusy] = useState<"" | "gen" | "save" | "send" | "off">("");
  const [edit, setEdit] = useState<CharterContent | null>(null);
  const [link, setLink] = useState("");
  const ch = data.charter;
  const p = data.product;

  async function generate() {
    if (ch && !confirm("Write a fresh charter? Your edits to the current one will be replaced by a new version.")) return;
    setBusy("gen");
    try { await api("charter_generate", { id: p.id }); setLink(""); await onChange(); toast("Charter ready"); }
    catch (e) { toast((e as Error).message, true); }
    setBusy("");
  }
  async function save() {
    if (!edit) return;
    const problem = charterProblem(edit);
    if (problem) { toast(problem, true); return; }
    setBusy("save");
    try {
      await api("charter_save", { id: p.id, content: edit });
      setEdit(null); setLink(""); await onChange();
      toast(ch?.sent_at ? "Saved as a new version" : "Saved");
    } catch (e) { toast((e as Error).message, true); }
    setBusy("");
  }
  async function send() {
    setBusy("send");
    try {
      const r = await api<{ url: string }>("charter_send", { id: p.id });
      setLink(r.url);
      try { await navigator.clipboard.writeText(r.url); toast("Link copied. Send it to the creator."); } catch { toast("Link ready"); }
      await onChange();
    } catch (e) { toast((e as Error).message, true); }
    setBusy("");
  }
  async function revoke() {
    if (!confirm("Turn off the charter link?")) return;
    setBusy("off");
    try { await api("charter_link_revoke", { id: p.id }); setLink(""); await onChange(); toast("Link turned off"); }
    catch (e) { toast((e as Error).message, true); }
    setBusy("");
  }

  if (busy === "gen") return <Working lines={WORKING} />;

  if (!ch) {
    return (
      <div className="card pad-lg stack" style={{ alignItems: "flex-start", gap: 14 }}>
        <span className="eyebrow">Step 4 · Charter</span>
        <h2>Agree the plan with @{p.creator_handle}</h2>
        <p className="muted">The AI writes the charter: who it's for, the promise, the before and after, the creator's 3–5 step method, the chapters, the price and what we'll need from them. You edit it, then send the creator a link to approve it or ask for changes. Building only starts after they approve.</p>
        {canEdit && <Button size="lg" onClick={generate}>{Icon.spark()} Write the charter</Button>}
      </div>
    );
  }

  const st = STATUS[ch.creator_status];
  return (
    <div className="stack-lg">
      <motion.div className="card stack" style={{ gap: 10, borderColor: ch.creator_status === "approved" || ch.creator_status === "changes" ? "var(--ink)" : undefined }}
        initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease }}>
        <div className="row between" style={{ flexWrap: "wrap", gap: 8 }}>
          <div className="row" style={{ gap: 8 }}>
            <span className={`tag ${ch.creator_status === "approved" ? "solid" : ""}`}>{ch.creator_status === "approved" && Icon.check(12)} {st.label}</span>
            <span className="tiny faint">Version {ch.version} · updated {ago(ch.updated_at)}</span>
          </div>
          {canEdit && !edit && (
            <div className="row-wrap">
              <Button size="sm" variant="ghost" onClick={() => setEdit(structuredClone(ch.content))}>Edit</Button>
              {ch.creator_status !== "approved" && <Button size="sm" variant="quiet" onClick={generate}>{Icon.refresh()} Rewrite</Button>}
            </div>
          )}
        </div>
        <p className="small muted">{st.text}</p>
        {ch.creator_status === "approved" && <p className="small">Approved by <b>{ch.creator_name}</b> {ch.approved_at ? ago(ch.approved_at) : ""}.</p>}
        {ch.creator_notes && (
          <div style={{ background: "var(--surface-2)", borderRadius: 12, padding: "10px 14px" }}>
            <div className="tiny faint">Creator's note{ch.creator_name ? ` (${ch.creator_name})` : ""}</div>
            <div className="small" style={{ whiteSpace: "pre-wrap" }}>{ch.creator_notes}</div>
          </div>
        )}
        {canEdit && !edit && ch.creator_status !== "approved" && (
          <div className="stack" style={{ gap: 8 }}>
            {link && (
              <div className="row" style={{ background: "var(--surface-2)", borderRadius: 12, padding: "8px 8px 8px 14px" }}>
                <span className="grow ellipsis small mono">{link}</span>
                <Button size="sm" variant="quiet" onClick={() => navigator.clipboard?.writeText(link).then(() => toast("Copied"), () => {})}>{Icon.copy()}</Button>
              </div>
            )}
            <div className="row-wrap">
              <Button loading={busy === "send"} disabled={!!busy} onClick={send}>{Icon.link()} {ch.link_live ? "New link" : "Send to creator"}</Button>
              {ch.link_live && <Button variant="ghost" loading={busy === "off"} disabled={!!busy} onClick={revoke}>Turn off link</Button>}
            </div>
            {ch.link_live && !link && <p className="tiny faint">A link is live until {ch.link_expires_at ? new Date(ch.link_expires_at).toLocaleDateString() : "it expires"}. The full link is only shown once; tap "New link" to copy one again.</p>}
          </div>
        )}
      </motion.div>

      <AnimatePresence mode="wait" initial={false}>
        {edit ? (
          <motion.div key="edit" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <CharterEditor c={edit} onChange={setEdit} />
            <div className="row-wrap" style={{ position: "sticky", bottom: 12, marginTop: 16, padding: 10, background: "var(--glass)", backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)", borderRadius: 999, border: "1px solid var(--line)", justifyContent: "center" }}>
              <Button loading={busy === "save"} onClick={save}>{Icon.check()} Save{ch.sent_at ? " as new version" : ""}</Button>
              <Button variant="ghost" disabled={busy === "save"} onClick={() => setEdit(null)}>Cancel</Button>
            </div>
            {ch.sent_at && <p className="tiny faint" style={{ textAlign: "center", marginTop: 8 }}>The creator already saw version {ch.version}, so saving makes version {ch.version + 1}, which they'll need to approve again.</p>}
          </motion.div>
        ) : (
          <motion.div key="view" className="card pad-lg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <CharterDoc c={ch.content} handle={p.creator_handle} />
            {ch.content.self_check && <p className="tiny faint" style={{ marginTop: 16 }}><b>AI self-check:</b> {ch.content.self_check}</p>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Editor ──────────────────────────────────────────────────────────────
function CharterEditor({ c, onChange }: { c: CharterContent; onChange: (c: CharterContent) => void }) {
  const set = (patch: Partial<CharterContent>) => onChange({ ...c, ...patch });
  return (
    <div className="card pad-lg stack-lg">
      <div className="stack">
        <T label="Title" v={c.title} on={(v) => set({ title: v })} />
        <T label="Subtitle" v={c.subtitle} on={(v) => set({ subtitle: v })} />
        <T label="Promise" area v={c.promise} on={(v) => set({ promise: v })} />
        <T label="Who it's for" area v={c.audience} on={(v) => set({ audience: v })} />
        <div className="grid-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))" }}>
          <T label="Before" area v={c.transformation.before} on={(v) => set({ transformation: { ...c.transformation, before: v } })} />
          <T label="After" area v={c.transformation.after} on={(v) => set({ transformation: { ...c.transformation, after: v } })} />
        </div>
      </div>

      <div className="stack">
        <span className="eyebrow">Method (3–5 steps)</span>
        <T label="Method name" v={c.method.name} on={(v) => set({ method: { ...c.method, name: v } })} />
        {c.method.steps.map((s, i) => (
          <div key={i} className="card stack" style={{ boxShadow: "none" }}>
            <div className="row between"><b className="small">Step {i + 1}</b>
              {c.method.steps.length > 3 && <Button size="sm" variant="quiet" onClick={() => set({ method: { ...c.method, steps: c.method.steps.filter((_, j) => j !== i) } })}>Remove</Button>}
            </div>
            <T label="Name" v={s.name} on={(v) => set({ method: { ...c.method, steps: c.method.steps.map((x, j) => j === i ? { ...x, name: v } : x) } })} />
            <T label="What the reader does" area v={s.what} on={(v) => set({ method: { ...c.method, steps: c.method.steps.map((x, j) => j === i ? { ...x, what: v } : x) } })} />
            <T label="Why it works" area v={s.why} on={(v) => set({ method: { ...c.method, steps: c.method.steps.map((x, j) => j === i ? { ...x, why: v } : x) } })} />
          </div>
        ))}
        {c.method.steps.length < 5 && <Button variant="ghost" size="sm" onClick={() => set({ method: { ...c.method, steps: [...c.method.steps, { name: "", what: "", why: "" }] } })}>{Icon.plus(16)} Add a step</Button>}
      </div>

      <div className="stack">
        <span className="eyebrow">Chapters</span>
        {c.chapters.map((ch, i) => (
          <div key={i} className="card stack" style={{ boxShadow: "none" }}>
            <div className="row between"><b className="small">Chapter {i + 1}</b>
              {c.chapters.length > 3 && <Button size="sm" variant="quiet" onClick={() => set({ chapters: c.chapters.filter((_, j) => j !== i) })}>Remove</Button>}
            </div>
            <T label="Title" v={ch.title} on={(v) => set({ chapters: c.chapters.map((x, j) => j === i ? { ...x, title: v } : x) })} />
            <T label="The reader can…" area v={ch.outcome} on={(v) => set({ chapters: c.chapters.map((x, j) => j === i ? { ...x, outcome: v } : x) })} />
            <T label="Worksheet" v={ch.worksheet} on={(v) => set({ chapters: c.chapters.map((x, j) => j === i ? { ...x, worksheet: v } : x) })} />
          </div>
        ))}
        {c.chapters.length < 12 && <Button variant="ghost" size="sm" onClick={() => set({ chapters: [...c.chapters, { title: "", outcome: "", worksheet: "" }] })}>{Icon.plus(16)} Add a chapter</Button>}
      </div>

      <div className="stack">
        <label className="field">
          <span className="label">Price (USD)</span>
          <input className="input mono" inputMode="decimal" value={String(c.price_usd)} onChange={(e) => set({ price_usd: Number(e.target.value.replace(/[^0-9.]/g, "")) || 0 })} />
        </label>
        <ListT label="Bonuses (one per line)" items={c.bonuses} on={(v) => set({ bonuses: v })} />
        <ListT label="What we'll ask the creator for (one per line)" items={c.creator_provides} on={(v) => set({ creator_provides: v })} />
        <ListT label="What this ebook doesn't promise (one per line)" items={c.not_included} on={(v) => set({ not_included: v })} />
      </div>
    </div>
  );
}

/** A list edited as lines. Keeps its own text so blank lines survive typing. */
function ListT({ label, items, on }: { label: string; items: string[]; on: (v: string[]) => void }) {
  const [raw, setRaw] = useState(items.join("\n"));
  return (
    <T label={label} area v={raw} on={(v) => { setRaw(v); on(v.split("\n").map((x) => x.trim()).filter(Boolean)); }} />
  );
}

/** First empty required field, or "". */
export function charterProblem(c: CharterContent): string {
  if (!c.title.trim() || !c.promise.trim() || !c.audience.trim()) return "Title, promise and who it's for can't be empty.";
  if (c.method.steps.length < 3 || c.method.steps.some((s) => !s.name.trim() || !s.what.trim())) return "Each of the 3–5 method steps needs a name and what the reader does.";
  if (c.chapters.length < 3 || c.chapters.some((x) => !x.title.trim())) return "Every chapter needs a title (at least 3 chapters).";
  if (!(c.price_usd >= 1 && c.price_usd <= 9999)) return "Price must be between $1 and $9,999.";
  return "";
}

function T({ label, v, on, area }: { label: string; v: string; on: (v: string) => void; area?: boolean }) {
  return (
    <label className="field">
      <span className="label">{label}</span>
      {area
        ? <textarea className="textarea" rows={2} style={{ minHeight: 64 }} value={v} onChange={(e) => on(e.target.value)} />
        : <input className="input" value={v} onChange={(e) => on(e.target.value)} />}
    </label>
  );
}
