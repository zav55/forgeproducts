import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { ago, fmtMoney } from "../lib/format";
import type { Direction } from "../lib/types";
import type { ProductData } from "../pages/ProductPage";
import { Button, ease, Icon, Item, Sheet, Stagger, useToast } from "./ui";

const WORKING = [
  "Reading their captions…",
  "Listening to what the audience asks…",
  "Finding what nobody sells them yet…",
  "Scoring three ebook ideas…",
];

export function Working({ lines }: { lines: string[] }) {
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI((x) => Math.min(x + 1, lines.length - 1)), 3200); return () => clearInterval(t); }, [lines.length]);
  return (
    <div className="card pad-lg stack" style={{ alignItems: "center", textAlign: "center", padding: "44px 20px" }}>
      <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 2.4, ease: "linear" }}
        style={{ width: 44, height: 44, borderRadius: 22, border: "2px solid var(--line-2)", borderTopColor: "var(--ink)" }} />
      <AnimatePresence mode="wait">
        <motion.p key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.3 }} style={{ fontWeight: 550 }}>
          {lines[i]}
        </motion.p>
      </AnimatePresence>
      <p className="faint small">This takes about half a minute.</p>
    </div>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  if (!items?.length) return null;
  return (
    <div className="stack" style={{ gap: 8 }}>
      <span className="eyebrow">{title}</span>
      <ul style={{ margin: 0, paddingLeft: 18 }} className="stack muted">
        {items.map((x, i) => <li key={i} style={{ paddingLeft: 4 }}>{x}</li>)}
      </ul>
    </div>
  );
}

export function AuditPanel({ data, canEdit, autoRun, onAutoRunStarted, onChange, onChosen }: {
  data: ProductData; canEdit: boolean; autoRun: boolean;
  onAutoRunStarted: () => void; onChange: () => Promise<unknown>; onChosen: () => Promise<void>;
}) {
  const toast = useToast();
  const [running, setRunning] = useState(false);
  const [edit, setEdit] = useState<{ i: number; d: Direction } | null>(null);
  const [saving, setSaving] = useState(false);
  const started = useRef(false);
  const a = data.audit;

  async function run() {
    setRunning(true);
    try { await api("audit_run", { id: data.product.id }); await onChange(); toast("Audit ready"); }
    catch (e) { toast((e as Error).message, true); }
    setRunning(false);
  }

  useEffect(() => {
    if (autoRun && !a && canEdit && !started.current) { started.current = true; onAutoRunStarted(); run(); }
  }, [autoRun]); // eslint-disable-line react-hooks/exhaustive-deps

  async function choose() {
    if (!edit) return;
    setSaving(true);
    try {
      await api("direction_choose", {
        id: data.product.id, index: edit.i,
        edits: { title: edit.d.title, promise: edit.d.promise, audience: edit.d.audience, problem: edit.d.problem, price_usd: edit.d.price_usd },
      });
      setEdit(null);
      toast("Direction chosen");
      await onChosen();
    } catch (e) { toast((e as Error).message, true); }
    setSaving(false);
  }

  if (running) return <Working lines={WORKING} />;

  if (!a) {
    return (
      <div className="card pad-lg stack" style={{ alignItems: "flex-start", gap: 14 }}>
        <span className="eyebrow">Step 2 · Audit & opportunity</span>
        <h2>Find the ebook @{data.product.creator_handle}'s audience wants</h2>
        <p className="muted">We read what Forge saved (captions, comments, scans, notes, Deal Room) and suggest three ebooks, each scored, with a promise and a price.</p>
        {canEdit && <Button size="lg" onClick={run}>{Icon.spark()} Run the audit</Button>}
      </div>
    );
  }

  const au = a.audit;
  return (
    <div className="stack-lg">
      <div className="row between">
        <h2>Three ebooks for @{data.product.creator_handle}</h2>
        {canEdit && <Button variant="quiet" size="sm" onClick={run}>{Icon.refresh()} <span className="hide-sm">Run again</span></Button>}
      </div>

      <Stagger className="grid-3" gap={0.08}>
        {a.directions.map((d, i) => {
          const picked = a.chosen_direction === i;
          return (
            <Item key={i} className={`card stack ${picked ? "selected" : ""}`} style={{ gap: 14 }}>
              <div className="row between" style={{ alignItems: "flex-start" }}>
                <div className="stack" style={{ gap: 2 }}>
                  <span className="eyebrow">Option {i + 1}{i === 0 ? " · best" : ""}</span>
                  <span className="score">{d.score}</span>
                </div>
                <span className="tag solid mono">{fmtMoney(d.price_usd)}</span>
              </div>
              <div className="stack" style={{ gap: 6 }}>
                <h3>{d.title}</h3>
                <p className="muted small">{d.promise}</p>
              </div>
              <div className="stack" style={{ gap: 8 }}>
                {(["demand", "fit", "proof", "ease"] as const).map((k) => (
                  <div key={k} className="row small" style={{ gap: 10 }}>
                    <span className="faint" style={{ width: 54, textTransform: "capitalize" }}>{k}</span>
                    <div className="bar grow"><i style={{ width: `${Math.max(0, Math.min(10, d.score_parts[k])) * 10}%` }} /></div>
                    <span className="mono" style={{ width: 18, textAlign: "right" }}>{d.score_parts[k]}</span>
                  </div>
                ))}
              </div>
              <ol className="small muted" style={{ margin: 0, paddingLeft: 18 }}>
                {d.method_steps.map((s, j) => <li key={j}>{s}</li>)}
              </ol>
              <p className="small"><b>Why:</b> <span className="muted">{d.why}</span></p>
              {d.risks && <p className="small"><b>Watch out:</b> <span className="muted">{d.risks}</span></p>}
              <div className="grow" />
              {canEdit && (
                <Button variant={picked ? "primary" : "ghost"} block onClick={() => setEdit({ i, d: { ...d } })}>
                  {picked ? <>{Icon.check()} Chosen · edit</> : "Choose this one"}
                </Button>
              )}
            </Item>
          );
        })}
      </Stagger>

      <motion.div className="card pad-lg stack-lg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25, duration: 0.4, ease }}>
        <div className="row between"><h3>Creator audit</h3><span className="tiny faint">{ago(a.created_at)}</span></div>
        <div className="stack" style={{ gap: 8 }}>
          <span className="eyebrow">Their audience</span>
          <p className="muted">{au.audience}</p>
        </div>
        <div className="grid-3">
          <List title="What they ask" items={au.they_ask} />
          <List title="What they struggle with" items={au.struggles} />
          <List title="Gaps nobody fills" items={au.gaps} />
        </div>
        {au.content_that_works?.length > 0 && (
          <div className="stack" style={{ gap: 8 }}>
            <span className="eyebrow">Content that works</span>
            {au.content_that_works.map((c, i) => <p key={i} className="small"><b>{c.theme}.</b> <span className="muted">{c.evidence}</span></p>)}
          </div>
        )}
        <div className="grid-3">
          <List title="Products they already have" items={au.existing_products?.length ? au.existing_products : ["None found"]} />
          <List title="Missing data" items={au.missing_data} />
          {au.voice && <div className="stack" style={{ gap: 8 }}><span className="eyebrow">Their voice</span><p className="muted small">{au.voice}</p></div>}
        </div>
        <p className="tiny faint">Built from {a.source_refs.length} Forge record{a.source_refs.length === 1 ? "" : "s"}.</p>
      </motion.div>

      <Sheet open={!!edit} onClose={() => !saving && setEdit(null)} label="Edit direction">
        {edit && (
          <div className="stack">
            <span className="eyebrow">Option {edit.i + 1} · edit anything</span>
            <Field label="Title" value={edit.d.title} onChange={(v) => setEdit({ ...edit, d: { ...edit.d, title: v } })} />
            <Field label="Promise" area value={edit.d.promise} onChange={(v) => setEdit({ ...edit, d: { ...edit.d, promise: v } })} />
            <Field label="Who it's for" area value={edit.d.audience} onChange={(v) => setEdit({ ...edit, d: { ...edit.d, audience: v } })} />
            <Field label="Problem it solves" area value={edit.d.problem} onChange={(v) => setEdit({ ...edit, d: { ...edit.d, problem: v } })} />
            <label className="field">
              <span className="label">Price (USD)</span>
              <input className="input mono" inputMode="decimal" value={String(edit.d.price_usd)}
                onChange={(e) => setEdit({ ...edit, d: { ...edit.d, price_usd: Number(e.target.value.replace(/[^0-9.]/g, "")) || 0 } })} />
            </label>
            <Button size="lg" block loading={saving} onClick={choose}>Use this direction {Icon.arrow()}</Button>
          </div>
        )}
      </Sheet>
    </div>
  );
}

function Field({ label, value, onChange, area }: { label: string; value: string; onChange: (v: string) => void; area?: boolean }) {
  return (
    <label className="field">
      <span className="label">{label}</span>
      {area
        ? <textarea className="textarea" rows={2} style={{ minHeight: 64 }} value={value} onChange={(e) => onChange(e.target.value)} />
        : <input className="input" value={value} onChange={(e) => onChange(e.target.value)} />}
    </label>
  );
}
