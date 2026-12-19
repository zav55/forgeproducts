import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { CharterDoc } from "../components/CharterDoc";
import { Button, ease, Icon, Skeleton } from "../components/ui";
import { publicApi } from "../lib/api";
import { ssGet, ssSet } from "../lib/storage";
import type { CharterContent, CharterStatus } from "../lib/types";

type View = {
  handle: string; name: string | null; version: number; content: CharterContent;
  status: CharterStatus; notes: string | null; approved_by: string | null; approved_at: string | null;
};

// What the creator sees: read the plan, then approve it or ask for changes.
// No login; signed 14-day link; noindex.
export default function PublicCharter() {
  const { token = "" } = useParams();
  const [v, setV] = useState<View | null>(null);
  const [err, setErr] = useState("");
  const [mode, setMode] = useState<"" | "approve" | "changes">("");
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [done, setDone] = useState<"" | "approved" | "changes">("");

  useEffect(() => {
    const seenKey = "fp_seen_c_" + token.slice(-16);
    publicApi<View>("charter_view", { token, count: !ssGet(seenKey) })
      .then((r) => { setV(r); ssSet(seenKey, "1"); document.title = `${r.content.title} · charter`; })
      .catch((e) => setErr(e.message));
  }, [token]);

  async function respond() {
    setBusy(true); setMsg("");
    try {
      const r = await publicApi<{ status: "approved" | "changes" }>("charter_respond", { token, decision: mode, name: name.trim(), notes: notes.trim() });
      setDone(r.status);
    } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  }

  if (err) {
    return (
      <div className="shell" style={{ display: "grid", placeItems: "center", padding: 24, textAlign: "center" }}>
        <div className="stack" style={{ alignItems: "center", maxWidth: 360 }}>
          {Icon.lock(26)}
          <h2>This link isn't available</h2>
          <p className="muted">{err}</p>
        </div>
      </div>
    );
  }
  if (!v) return <div className="wrap page stack" style={{ maxWidth: 720 }}><Skeleton h={40} w="70%" /><Skeleton h={120} /><Skeleton h={220} /></div>;

  const approved = done === "approved" || v.status === "approved";
  return (
    <div className="shell">
      <main className="wrap page" style={{ maxWidth: 720, paddingBottom: 160 }}>
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease }} className="stack-lg">
          <p className="small muted">Hi{v.name ? ` ${v.name.split(" ")[0]}` : ""}! Here's the plan for your ebook. Read it, then approve it or tell us what to change. Nothing is published or sold until you agree.</p>
          <CharterDoc c={v.content} handle={v.handle} />
          <p className="tiny faint">Version {v.version}. Prices and plans can still change before launch if you ask.</p>
        </motion.div>
      </main>

      <div style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 40, background: "var(--glass)", backdropFilter: "blur(18px)", WebkitBackdropFilter: "blur(18px)", borderTop: "1px solid var(--line)", padding: "14px 16px calc(14px + env(safe-area-inset-bottom))" }}>
        <div style={{ maxWidth: 720, margin: "0 auto" }}>
          <AnimatePresence mode="wait" initial={false}>
            {approved ? (
              <motion.div key="ok" className="row" style={{ justifyContent: "center", gap: 10 }} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
                <span className="avatar" style={{ width: 32, height: 32, background: "var(--ink)", color: "var(--bg)" }}>{Icon.check()}</span>
                <b>Approved{v.approved_by && !done ? ` by ${v.approved_by}` : ""}. Thank you! We'll be in touch for a short interview.</b>
              </motion.div>
            ) : done === "changes" ? (
              <motion.div key="ch" style={{ textAlign: "center" }} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                <b>Thanks, we got your notes.</b> <span className="muted">You'll get an updated version to look at.</span>
              </motion.div>
            ) : !mode ? (
              <motion.div key="pick" className="row" style={{ gap: 10 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                <Button size="lg" className="grow" onClick={() => setMode("approve")}>{Icon.check()} Approve</Button>
                <Button size="lg" variant="ghost" className="grow" onClick={() => setMode("changes")}>Ask for changes</Button>
              </motion.div>
            ) : (
              <motion.div key="form" className="stack" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
                {mode === "approve" ? (
                  <input className="input" autoFocus placeholder="Type your name to approve" value={name} onChange={(e) => setName(e.target.value)} aria-label="Your name" />
                ) : (
                  <textarea className="textarea" autoFocus rows={3} placeholder="What would you like to change?" value={notes} onChange={(e) => setNotes(e.target.value)} aria-label="Your notes" />
                )}
                {msg && <p className="small" role="alert">{msg}</p>}
                <div className="row" style={{ gap: 10 }}>
                  <Button size="lg" className="grow" loading={busy} onClick={respond}
                    disabled={mode === "approve" ? name.trim().length < 2 : notes.trim().length < 3}>
                    {mode === "approve" ? "Approve the charter" : "Send my notes"}
                  </Button>
                  <Button size="lg" variant="quiet" disabled={busy} onClick={() => { setMode(""); setMsg(""); }}>Back</Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
