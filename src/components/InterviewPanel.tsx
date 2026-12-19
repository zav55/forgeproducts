import { motion } from "framer-motion";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ago } from "../lib/format";
import type { InterviewQuestion } from "../lib/types";
import type { ProductData } from "../pages/ProductPage";
import { Working } from "./AuditPanel";
import { Button, ease, Icon, Item, Stagger, useToast } from "./ui";

const WORKING = ["Reading the approved charter…", "Finding what only the creator knows…", "Writing friendly questions…"];
const STATUS: Record<string, string> = {
  draft: "Not sent yet. Edit the questions, then send the link.",
  sent: "Sent. Waiting for the creator to start.",
  in_progress: "The creator is answering. Answers show up here as they save.",
  completed: "The creator sent their answers.",
};

export function InterviewPanel({ data, canEdit, onChange }: { data: ProductData; canEdit: boolean; onChange: () => Promise<unknown> }) {
  const toast = useToast();
  const { me } = useAuth();
  const [busy, setBusy] = useState<"" | "gen" | "save" | "send" | "off" | string>("");
  const [edit, setEdit] = useState<InterviewQuestion[] | null>(null);
  const [link, setLink] = useState("");
  const iv = data.interview;
  const p = data.product;
  const approved = data.charter?.creator_status === "approved";

  const run = async (key: string, fn: () => Promise<void>) => { setBusy(key); try { await fn(); } catch (e) { toast((e as Error).message, true); } setBusy(""); };

  if (!approved) {
    return (
      <div className="card pad-lg stack" style={{ gap: 10 }}>
        <span className="eyebrow">Step 5 · Interview</span>
        <h2>Waiting for the charter</h2>
        <p className="muted">The interview questions come from the approved charter. Send the charter to @{p.creator_handle} and wait for their approval first.</p>
      </div>
    );
  }
  if (busy === "gen") return <Working lines={WORKING} />;
  if (!iv) {
    return (
      <div className="card pad-lg stack" style={{ alignItems: "flex-start", gap: 14 }}>
        <span className="eyebrow">Step 5 · Interview</span>
        <h2>Get @{p.creator_handle}'s real expertise</h2>
        <p className="muted">The AI writes about 10 questions from the approved charter: their story, real examples, the exact steps they use. The creator answers on their phone by typing or sending voice notes, which are turned into text with your Gemini key.</p>
        {!me?.gemini_key && <p className="small">Add your Gemini key in <Link to="/settings">Settings</Link> so voice notes can be turned into text.</p>}
        {canEdit && <Button size="lg" onClick={() => run("gen", async () => { await api("interview_generate", { id: p.id }); await onChange(); toast("Questions ready"); })}>{Icon.spark()} Write the questions</Button>}
      </div>
    );
  }

  const started = iv.answered > 0;
  return (
    <div className="stack-lg">
      <motion.div className="card stack" style={{ gap: 12 }} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease }}>
        <div className="row between" style={{ flexWrap: "wrap", gap: 8 }}>
          <div className="row" style={{ gap: 10 }}>
            <span className="score" style={{ fontSize: 30 }}>{iv.answered}<span className="faint" style={{ fontSize: 18 }}>/{iv.total}</span></span>
            <div className="small"><div style={{ fontWeight: 600 }}>answered</div><div className="faint">updated {ago(iv.updated_at)}</div></div>
          </div>
          <span className={`tag ${iv.status === "completed" ? "solid" : ""}`}>{iv.status === "completed" && Icon.check(12)} {iv.status.replace("_", " ")}</span>
        </div>
        <div className="bar"><i style={{ width: `${(iv.answered / Math.max(1, iv.total)) * 100}%` }} /></div>
        <p className="small muted">{STATUS[iv.status]}</p>
        {!me?.gemini_key && <p className="small">No Gemini key saved, so voice notes stay as audio until you add one in <Link to="/settings">Settings</Link>.</p>}
        {canEdit && (
          <div className="stack" style={{ gap: 8 }}>
            {link && (
              <div className="row" style={{ background: "var(--surface-2)", borderRadius: 12, padding: "8px 8px 8px 14px" }}>
                <span className="grow ellipsis small mono">{link}</span>
                <Button size="sm" variant="quiet" onClick={() => navigator.clipboard?.writeText(link).then(() => toast("Copied"), () => {})}>{Icon.copy()}</Button>
              </div>
            )}
            <div className="row-wrap">
              <Button loading={busy === "send"} disabled={!!busy} onClick={() => run("send", async () => {
                const r = await api<{ url: string }>("interview_send", { id: p.id }); setLink(r.url);
                try { await navigator.clipboard.writeText(r.url); toast("Link copied. Send it to the creator."); } catch { toast("Link ready"); }
                await onChange();
              })}>{Icon.link()} {iv.link_live ? "New link" : "Send to creator"}</Button>
              {iv.link_live && <Button variant="ghost" loading={busy === "off"} disabled={!!busy} onClick={() => run("off", async () => { await api("interview_link_revoke", { id: p.id }); setLink(""); await onChange(); toast("Link turned off"); })}>Turn off link</Button>}
              {!edit && iv.status !== "completed" && <Button variant="ghost" onClick={() => setEdit(iv.questions.map((q) => ({ ...q })))}>Edit questions</Button>}
              {!started && !edit && <Button variant="quiet" onClick={() => { if (confirm("Write new questions? These will be replaced.")) run("gen", async () => { await api("interview_generate", { id: p.id }); await onChange(); }); }}>{Icon.refresh()} Rewrite</Button>}
              <Button variant="quiet" onClick={onChange}>{Icon.refresh()} Refresh answers</Button>
            </div>
          </div>
        )}
      </motion.div>

      {edit ? (
        <div className="card pad-lg stack">
          <span className="eyebrow">Questions (3–15)</span>
          {edit.map((q, i) => (
            <div key={q.id} className="card stack" style={{ boxShadow: "none" }}>
              <div className="row between"><b className="small">Question {i + 1}</b>
                {edit.length > 3 && <Button size="sm" variant="quiet" onClick={() => setEdit(edit.filter((_, j) => j !== i))}>Remove</Button>}
              </div>
              <textarea className="textarea" rows={2} style={{ minHeight: 60 }} value={q.q} onChange={(e) => setEdit(edit.map((x, j) => j === i ? { ...x, q: e.target.value } : x))} aria-label={`Question ${i + 1}`} />
              <input className="input" value={q.why} placeholder="Why we ask (shown to the creator)" onChange={(e) => setEdit(edit.map((x, j) => j === i ? { ...x, why: e.target.value } : x))} />
            </div>
          ))}
          {edit.length < 15 && <Button variant="ghost" size="sm" onClick={() => setEdit([...edit, { id: "new" + Date.now(), q: "", why: "", chapter: "" }])}>{Icon.plus(16)} Add a question</Button>}
          <div className="row-wrap">
            <Button loading={busy === "save"} onClick={() => {
              if (edit.some((q) => !q.q.trim())) { toast("A question can't be empty.", true); return; }
              run("save", async () => { await api("interview_save_questions", { id: p.id, questions: edit }); setEdit(null); await onChange(); toast("Saved"); });
            }}>{Icon.check()} Save questions</Button>
            <Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button>
          </div>
          {started && <p className="tiny faint">Answers stay with their question. A removed question's answer is kept but no longer shown.</p>}
        </div>
      ) : (
        <Stagger className="stack" gap={0.04}>
          {iv.questions.map((q, i) => {
            const a = iv.answers[q.id];
            const has = !!(a && (a.text?.trim() || a.transcript?.trim() || a.audio_path));
            return (
              <Item key={q.id} className="card stack" style={{ gap: 10 }}>
                <div className="row" style={{ alignItems: "flex-start", gap: 12 }}>
                  <span className="avatar" style={{ width: 30, height: 30, fontSize: 13, background: has ? "var(--ink)" : "var(--surface-2)", color: has ? "var(--bg)" : "var(--ink-3)" }}>{has ? Icon.check(13) : i + 1}</span>
                  <div className="grow stack" style={{ gap: 2 }}>
                    <b>{q.q}</b>
                    {q.chapter && <span className="tiny faint">For: {q.chapter}</span>}
                  </div>
                </div>
                {a?.text?.trim() && <p className="small" style={{ whiteSpace: "pre-wrap", paddingLeft: 42 }}>{a.text}</p>}
                {a?.audio_path && (
                  <div className="stack" style={{ gap: 6, paddingLeft: 42 }}>
                    {a.audio_url && <audio controls preload="none" src={a.audio_url} style={{ width: "100%", maxWidth: 420 }} />}
                    <div className="small muted" style={{ whiteSpace: "pre-wrap" }}>
                      {a.transcript ? <><span className="tiny faint">Transcript: </span>{a.transcript}</>
                        : a.transcript_status === "no_key" ? "Not written out yet: add your Gemini key in Settings, then tap Transcribe."
                        : a.transcript_status === "pending" ? "Transcribing…" : "Couldn't write it out yet."}
                    </div>
                    {canEdit && !a.transcript && (
                      <Button size="sm" variant="ghost" loading={busy === "t" + q.id} disabled={!!busy}
                        onClick={() => run("t" + q.id, async () => { await api("interview_transcribe", { id: p.id, qid: q.id }); await onChange(); })}>Transcribe</Button>
                    )}
                  </div>
                )}
                {!has && <p className="tiny faint" style={{ paddingLeft: 42 }}>No answer yet.</p>}
              </Item>
            );
          })}
        </Stagger>
      )}
    </div>
  );
}
