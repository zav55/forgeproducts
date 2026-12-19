import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Button, ease, Icon, Skeleton } from "../components/ui";
import { publicApi } from "../lib/api";
import { ssGet, ssSet } from "../lib/storage";
import { supabase } from "../lib/supabase";
import { fmtTime, MAX_SECONDS, startRecording, type Recorder } from "../lib/wav";

type Answer = { text: string; has_audio: boolean; transcript: string; transcript_status: string };
type View = {
  handle: string; name: string | null; title: string | null;
  questions: { id: string; q: string; why: string }[];
  answers: Record<string, Answer>; status: string;
};

// The creator's interview: one question per screen, answer by typing or a voice
// note. Saves as they go. No login; signed 14-day link; noindex.
export default function PublicInterview() {
  const { token = "" } = useParams();
  const [v, setV] = useState<View | null>(null);
  const [err, setErr] = useState("");
  const [i, setI] = useState(0);                 // question index; = length means "finish" screen
  const [dir, setDir] = useState(1);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const seenKey = "fp_seen_i_" + token.slice(-16);
    publicApi<View>("interview_view", { token, count: !ssGet(seenKey) })
      .then((r) => {
        setV(r); ssSet(seenKey, "1");
        if (r.status === "completed") setDone(true);
        // Start at the first unanswered question.
        const first = r.questions.findIndex((q) => !hasAnswer(r.answers[q.id]));
        setI(first < 0 ? 0 : first);
        document.title = "Interview · " + (r.title || "your ebook");
      })
      .catch((e) => setErr(e.message));
  }, [token]);

  const setAnswers = useCallback((answers: Record<string, Answer>) => setV((x) => (x ? { ...x, answers } : x)), []);
  const go = (n: number) => { setDir(n > i ? 1 : -1); setI(n); window.scrollTo({ top: 0, behavior: "smooth" }); };

  if (err) {
    return (
      <div className="shell" style={{ display: "grid", placeItems: "center", padding: 24, textAlign: "center" }}>
        <div className="stack" style={{ alignItems: "center", maxWidth: 360 }}>{Icon.lock(26)}<h2>This link isn't available</h2><p className="muted">{err}</p></div>
      </div>
    );
  }
  if (!v) return <div className="wrap page stack" style={{ maxWidth: 640 }}><Skeleton h={10} /><Skeleton h={80} /><Skeleton h={160} /></div>;

  const total = v.questions.length;
  const answered = v.questions.filter((q) => hasAnswer(v.answers[q.id])).length;

  if (done) {
    return (
      <div className="shell" style={{ display: "grid", placeItems: "center", padding: 24 }}>
        <motion.div className="stack" style={{ alignItems: "center", textAlign: "center", maxWidth: 420 }} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5, ease }}>
          <span className="avatar lg" style={{ background: "var(--ink)", color: "var(--bg)" }}>{Icon.check(22)}</span>
          <h2>Thank you{v.name ? `, ${v.name.split(" ")[0]}` : ""}!</h2>
          <p className="muted">Your answers are saved. We'll turn them into your ebook, in your own words, and send it to you to check.</p>
          <Button variant="ghost" onClick={() => { setDone(false); go(0); }}>Look at my answers again</Button>
        </motion.div>
      </div>
    );
  }

  const finishing = i >= total;
  const q = v.questions[Math.min(i, total - 1)];
  return (
    <div className="shell">
      <div style={{ position: "sticky", top: 0, zIndex: 30, background: "var(--glass)", backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)", borderBottom: "1px solid var(--line)" }}>
        <div className="wrap" style={{ maxWidth: 640, padding: "12px 16px" }}>
          <div className="row between small"><span className="muted">Interview for {v.title || "your ebook"}</span><span className="mono">{answered}/{total}</span></div>
          <div className="bar" style={{ marginTop: 8 }}><i style={{ width: `${(answered / Math.max(1, total)) * 100}%`, animation: "none", transition: "width 500ms var(--ease-out)" }} /></div>
        </div>
      </div>

      <main className="wrap page" style={{ maxWidth: 640, paddingTop: 24 }}>
        {i === 0 && answered === 0 && (
          <p className="small muted" style={{ marginBottom: 18 }}>
            Hi{v.name ? ` ${v.name.split(" ")[0]}` : ""}! {total} short questions so your ebook sounds like you and uses your real stories. Type or tap the mic and just talk. Everything saves as you go, so you can stop and come back with the same link.
          </p>
        )}
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          {finishing ? (
            <motion.div key="finish" className="stack-lg" custom={dir} variants={slide} initial="enter" animate="center" exit="exit">
              <h2>All done?</h2>
              <p className="muted">You answered {answered} of {total}. {answered < total ? "You can still go back and add more, or send what you have." : "Send your answers when you're ready."}</p>
              <FinishButton token={token} onDone={() => setDone(true)} />
              <Button variant="ghost" onClick={() => go(total - 1)}>{Icon.back()} Back</Button>
            </motion.div>
          ) : (
            <motion.div key={q.id} custom={dir} variants={slide} initial="enter" animate="center" exit="exit">
              <QuestionCard token={token} n={i + 1} total={total} q={q} a={v.answers[q.id]} onAnswers={setAnswers}
                onBack={i > 0 ? () => go(i - 1) : undefined} onNext={() => go(i + 1)} />
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}

const slide = {
  enter: (d: number) => ({ opacity: 0, x: 30 * d }),
  center: { opacity: 1, x: 0, transition: { duration: 0.32, ease } },
  exit: (d: number) => ({ opacity: 0, x: -30 * d, transition: { duration: 0.2 } }),
};
const hasAnswer = (a?: Answer) => !!a && (!!a.text.trim() || a.has_audio);

function QuestionCard({ token, n, total, q, a, onAnswers, onBack, onNext }: {
  token: string; n: number; total: number; q: { id: string; q: string; why: string }; a?: Answer;
  onAnswers: (x: Record<string, Answer>) => void; onBack?: () => void; onNext: () => void;
}) {
  const [text, setText] = useState(a?.text || "");
  const [saved, setSaved] = useState<"" | "saving" | "saved" | "error">("");
  const timer = useRef<number | undefined>(undefined);
  const lastSent = useRef(a?.text || "");

  const save = useCallback(async (value: string) => {
    if (value === lastSent.current) return;
    setSaved("saving");
    try {
      const r = await publicApi<{ answers: Record<string, Answer> }>("interview_answer", { token, qid: q.id, text: value });
      lastSent.current = value; onAnswers(r.answers); setSaved("saved");
    } catch { setSaved("error"); }
  }, [token, q.id, onAnswers]);

  useEffect(() => () => window.clearTimeout(timer.current), []);
  const onType = (value: string) => {
    setText(value); setSaved("");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => save(value), 1200);
  };
  const next = async () => { window.clearTimeout(timer.current); await save(text); onNext(); };

  return (
    <div className="stack-lg">
      <div className="stack" style={{ gap: 8 }}>
        <span className="eyebrow">Question {n} of {total}</span>
        <h2 style={{ fontSize: "clamp(22px, 5.5vw, 28px)", lineHeight: 1.2 }}>{q.q}</h2>
        {q.why && <p className="small faint">{q.why}</p>}
      </div>

      <VoiceNote token={token} qid={q.id} a={a} onAnswers={onAnswers} />

      <label className="field">
        <span className="label">Or type your answer</span>
        <textarea className="textarea" rows={6} value={text} onChange={(e) => onType(e.target.value)} onBlur={() => save(text)}
          placeholder="Write it like you'd say it to a friend. Real examples and stories help most." />
      </label>
      <div className="tiny faint" style={{ minHeight: 16 }}>{saved === "saving" ? "Saving…" : saved === "saved" ? "Saved" : saved === "error" ? "Couldn't save. Check your connection." : ""}</div>

      <div className="row" style={{ gap: 10 }}>
        {onBack && <Button variant="ghost" size="lg" onClick={async () => { await save(text); onBack(); }}>{Icon.back()}</Button>}
        <Button size="lg" className="grow" onClick={next}>{n === total ? "Finish" : hasAnswer(a) || text.trim() ? "Next" : "Skip for now"} {Icon.arrow()}</Button>
      </div>
    </div>
  );
}

function VoiceNote({ token, qid, a, onAnswers }: { token: string; qid: string; a?: Answer; onAnswers: (x: Record<string, Answer>) => void }) {
  const [state, setState] = useState<"idle" | "rec" | "up" | "err">("idle");
  const [secs, setSecs] = useState(0);
  const [level, setLevel] = useState(0);
  const [msg, setMsg] = useState("");
  const rec = useRef<Recorder | null>(null);
  const raf = useRef(0);

  useEffect(() => () => { rec.current?.cancel(); cancelAnimationFrame(raf.current); }, []);

  async function start() {
    setMsg("");
    try {
      rec.current = await startRecording((s) => setSecs(s), () => stop());
      setState("rec"); setSecs(0);
      const tick = () => { setLevel(rec.current?.level() || 0); raf.current = requestAnimationFrame(tick); };
      tick();
    } catch {
      setState("err"); setMsg("We couldn't use your microphone. Allow it in your browser settings, or type instead.");
    }
  }
  async function stop() {
    const r = rec.current; if (!r) return;
    rec.current = null; cancelAnimationFrame(raf.current);
    setState("up");
    try {
      const blob = await r.stop();
      if (blob.size < 2000) { setState("idle"); setMsg("That was too short. Try again."); return; }
      const up = await publicApi<{ path: string; token: string }>("interview_audio_upload", { token, qid, mime: "audio/wav" });
      const { error } = await supabase.storage.from("fp_files").uploadToSignedUrl(up.path, up.token, blob, { contentType: "audio/wav" });
      if (error) throw new Error("upload");
      const done = await publicApi<{ answers: Record<string, Answer>; transcribed: boolean }>("interview_audio_done", { token, qid, path: up.path });
      onAnswers(done.answers); setState("idle");
      if (!done.transcribed) setMsg("Voice note saved. We'll turn it into text on our side.");
    } catch {
      setState("err"); setMsg("The voice note didn't upload. Check your connection and try again.");
    }
  }

  const rec_ = state === "rec";
  return (
    <div className="card stack" style={{ gap: 12, alignItems: "center", textAlign: "center", padding: 22 }}>
      <motion.button type="button" onClick={rec_ ? stop : start} disabled={state === "up"} aria-label={rec_ ? "Stop recording" : "Record a voice note"}
        animate={{ scale: rec_ ? 1 + level * 0.18 : 1 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}
        style={{ width: 84, height: 84, borderRadius: 42, border: 0, cursor: "pointer", display: "grid", placeItems: "center",
          background: rec_ ? "var(--bg)" : "var(--ink)", color: rec_ ? "var(--ink)" : "var(--bg)",
          boxShadow: rec_ ? "0 0 0 3px var(--ink), 0 0 0 12px var(--surface-3)" : "0 0 0 8px var(--surface-2)" }}>
        {state === "up" ? <span className="spin" style={{ width: 24, height: 24, borderRadius: 12, border: "3px solid currentColor", borderRightColor: "transparent", animation: "spin .7s linear infinite" }} />
          : rec_ ? <span style={{ width: 24, height: 24, borderRadius: 5, background: "currentColor" }} />
          : <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0014 0M12 18v3" /></svg>}
      </motion.button>
      <div className="small">
        {rec_ ? <b className="mono">{fmtTime(secs)} / {fmtTime(MAX_SECONDS)} · tap to stop</b>
          : state === "up" ? "Saving your voice note…"
          : a?.has_audio ? "Voice note saved. Tap to record a new one."
          : "Tap and just talk. Up to 4 minutes."}
      </div>
      {a?.has_audio && state !== "rec" && (
        <div className="small muted" style={{ textAlign: "left", width: "100%", background: "var(--surface-2)", borderRadius: 12, padding: "10px 14px" }}>
          <div className="tiny faint" style={{ marginBottom: 4 }}>What we heard</div>
          {a.transcript ? a.transcript : a.transcript_status === "pending" ? "Turning it into text…" : "Saved. We'll write it out on our side."}
        </div>
      )}
      {msg && <p className="tiny" role="status">{msg}</p>}
    </div>
  );
}

function FinishButton({ token, onDone }: { token: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  return (
    <div className="stack">
      <Button size="lg" block loading={busy} onClick={async () => {
        setBusy(true); setMsg("");
        try { await publicApi("interview_complete", { token }); onDone(); } catch (e) { setMsg((e as Error).message); }
        setBusy(false);
      }}>{Icon.check()} Send my answers</Button>
      {msg && <p className="small" role="alert">{msg}</p>}
    </div>
  );
}
