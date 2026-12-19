import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { AuditPanel } from "../components/AuditPanel";
import { SamplePanel } from "../components/SamplePanel";
import { CharterPanel } from "../components/CharterPanel";
import { InterviewPanel } from "../components/InterviewPanel";
import { Button, ease, Icon, Page, Skeleton, useToast } from "../components/ui";
import { api } from "../lib/api";
import { initials, SOURCE_LABEL, STATUS_LABEL } from "../lib/format";
import type { AuditRow, CharterView, InterviewView, Product, SampleView } from "../lib/types";

export type ProductData = { product: Product; audit: AuditRow | null; sample: SampleView | null; charter: CharterView | null; interview: InterviewView | null; mine: boolean };

const STEPS = [
  { key: "audit", label: "Audit & opportunity" },
  { key: "sample", label: "Sample" },
  { key: "charter", label: "Charter" },
  { key: "interview", label: "Interview" },
  { key: "build", label: "Build", later: true },
  { key: "launch", label: "Launch kit", later: true },
  { key: "publish", label: "Publish", later: true },
] as const;
type StepKey = (typeof STEPS)[number]["key"];

export default function ProductPage() {
  const { id = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const [data, setData] = useState<ProductData | null>(null);
  const [step, setStep] = useState<StepKey>("audit");

  const load = useCallback(async () => {
    try {
      const d = await api<ProductData>("product", { id });
      setData(d);
      return d;
    } catch (e) {
      toast((e as Error).message, true);
      nav("/", { replace: true });
      return null;
    }
  }, [id, nav, toast]);

  useEffect(() => {
    load().then((d) => {
      if (!d || d.audit?.chosen_direction == null) return;
      setStep(d.charter?.creator_status === "approved" ? "interview" : d.charter ? "charter" : "sample");
    });
  }, [load]);

  const autoRun = params.get("run") === "audit";
  const clearAutoRun = useCallback(() => { if (autoRun) setParams({}, { replace: true }); }, [autoRun, setParams]);

  if (!data) {
    return <Page><div className="stack"><Skeleton h={56} w="60%" /><Skeleton h={40} /><Skeleton h={220} /></div></Page>;
  }
  const p = data.product;
  const chosen = data.audit?.chosen_direction != null;
  const isDone = (k: StepKey) => (k === "audit" && chosen) || (k === "sample" && !!data.sample?.link_live) || (k === "charter" && data.charter?.creator_status === "approved") || (k === "interview" && data.interview?.status === "completed");

  async function archive() {
    if (!confirm("Archive this product? Its preview link stops working.")) return;
    try { await api("product_archive", { id: p.id }); toast("Archived"); nav("/"); } catch (e) { toast((e as Error).message, true); }
  }

  return (
    <Page>
      <button className="btn quiet sm" onClick={() => nav("/")} style={{ marginLeft: -12, marginBottom: 8 }}>{Icon.back()} Products</button>

      <div className="row" style={{ marginBottom: 18, alignItems: "flex-start" }}>
        <span className="avatar lg">{initials(p.creator_name, p.creator_handle)}</span>
        <div className="grow stack" style={{ gap: 4 }}>
          <div className="row-wrap" style={{ alignItems: "center" }}>
            <span className="muted small">@{p.creator_handle}</span>
            <span className="tag">{SOURCE_LABEL[p.creator_source] || p.creator_source}</span>
            <span className="tag solid">{STATUS_LABEL[p.status]}</span>
          </div>
          <motion.h1 key={p.title || "none"} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease }}>
            {p.title || p.creator_name || "@" + p.creator_handle}
          </motion.h1>
          {!data.mine && <span className="tiny faint">Built by {p.owner_id}</span>}
        </div>
        {data.mine && <Button variant="quiet" size="sm" onClick={archive} className="hide-sm">Archive</Button>}
      </div>

      <div className="steps" role="tablist" style={{ marginBottom: 22 }}>
        {STEPS.map((s, i) => {
          const locked = "later" in s || ((s.key === "sample" || s.key === "charter") && !chosen) || (s.key === "interview" && data.charter?.creator_status !== "approved");
          return (
            <button key={s.key} role="tab" aria-selected={step === s.key}
              className={`step ${step === s.key ? "on" : ""} ${isDone(s.key) ? "done" : ""} ${locked ? "locked" : ""}`}
              onClick={() => !locked && setStep(s.key)}
              title={"later" in s ? "Coming in the next build phase" : !chosen && (s.key === "sample" || s.key === "charter") ? "Pick a direction first" : s.key === "interview" && data.charter?.creator_status !== "approved" ? "The creator needs to approve the charter first" : ""}>
              <span className="n">{isDone(s.key) ? Icon.check(12) : "later" in s ? Icon.lock(11) : i + 1}</span>
              {s.label}
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -14 }} transition={{ duration: 0.28, ease }}>
          {step === "audit" && (
            <AuditPanel data={data} canEdit={data.mine} autoRun={autoRun} onAutoRunStarted={clearAutoRun}
              onChange={load} onChosen={async () => { await load(); setStep("sample"); }} />
          )}
          {step === "sample" && <SamplePanel data={data} canEdit={data.mine} onChange={load} onNext={() => setStep("charter")} />}
          {step === "charter" && <CharterPanel data={data} canEdit={data.mine} onChange={load} />}
          {step === "interview" && <InterviewPanel data={data} canEdit={data.mine} onChange={load} />}
        </motion.div>
      </AnimatePresence>
    </Page>
  );
}
