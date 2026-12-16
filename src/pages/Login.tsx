import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { Button, ease } from "../components/ui";
import { useAuth } from "../lib/auth";
import { FN_BASE, SUPABASE_ANON_KEY, TOKEN_KEY } from "../lib/config";
import { lsSet } from "../lib/storage";
import { supabase } from "../lib/supabase";

// Same sign-in as the ForgeOS web app: an emailed code (Supabase Auth), then
// ForgeOS's verify-email function checks the plan and returns the signed
// ForgeOS session token, saved under the same key (forgeos_session_token).

const REASONS: Record<string, string> = {
  no_subscription: "We couldn't find an active Forge plan for this email.",
  expired: "Your Forge plan has ended. Renew it, then sign in again.",
  team_invite: "You have a team invite waiting. Accept it in the ForgeOS app first, then sign in here.",
  not_signed_in: "The code didn't sign you in. Ask for a new one.",
  lookup_failed: "We couldn't check your plan just now. Try again in a minute.",
};

export default function Login() {
  const { refresh } = useAuth();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [slow, setSlow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  // Same as ForgeOS: email + password, or an emailed code when the password is empty.
  async function next(e?: React.FormEvent) {
    e?.preventDefault();
    const em = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { setMsg("Enter a valid email."); return; }
    setBusy(true); setMsg("");
    if (password) {
      const { data, error } = await supabase.auth.signInWithPassword({ email: em, password });
      setPassword("");
      if (error || !data.session) {
        setBusy(false);
        setMsg(/rate|too many/i.test(error?.message || "") ? "Too many tries. Wait a minute, or leave the password empty to get a code."
          : "Wrong email or password. No password yet? Leave it empty to get a code.");
        return;
      }
      await finish(data.session.access_token);
      return;
    }
    // The project's email sender is slow (minutes): Supabase can time out (522)
    // even though the email still goes out. Only a real refusal stops here;
    // on a timeout we still open the code screen.
    // Don't keep people waiting ~100 s: after 15 s, treat it as slow and move on
    // (the request keeps going in the background and the email still arrives).
    const send = supabase.auth.signInWithOtp({ email: em, options: { shouldCreateUser: true } });
    const timedOut = new Promise<{ error: { message: string; status: number } }>((r) =>
      setTimeout(() => r({ error: { message: "timeout", status: 522 } }), 15000));
    const { error } = await Promise.race([send, timedOut]);
    setBusy(false);
    if (error) {
      const m = String(error.message || "") + " " + String((error as { status?: number }).status || "");
      if (/rate|seconds/i.test(m)) { setMsg("Too many tries. Wait a minute and try again."); return; }
      if (!/52\d|50\d|timeout|fetch|network/i.test(m)) { setMsg("We couldn't send the code. Try again, or sign in with your ForgeOS password."); return; }
      setSlow(true);
    } else {
      setSlow(false);
    }
    setEmail(em); setStep("code");
  }

  /** Supabase session -> ForgeOS verify-email -> the signed ForgeOS session token. */
  async function finish(accessToken: string) {
    try {
      const r = await fetch(FN_BASE + "verify-email", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${accessToken}`, apikey: SUPABASE_ANON_KEY },
        body: "{}",
      });
      const ent = await r.json().catch(() => null);
      await supabase.auth.signOut({ scope: "local" });
      if (!ent?.valid || !ent.session_token) { setMsg(REASONS[ent?.reason] || REASONS.lookup_failed); setBusy(false); return; }
      lsSet(TOKEN_KEY, ent.session_token);
      await refresh();
    } catch {
      setMsg(REASONS.lookup_failed); setBusy(false);
    }
  }

  async function verify(e?: React.FormEvent) {
    e?.preventDefault();
    const c = code.replace(/\s+/g, "");
    if (!/^\d{6,10}$/.test(c)) { setMsg("Enter the code from the email."); return; }
    setBusy(true); setMsg("");
    try {
      const { data, error } = await supabase.auth.verifyOtp({ email, token: c, type: "email" });
      if (error || !data.session) throw new Error("code");
      await finish(data.session.access_token);
    } catch {
      setMsg("That code is wrong or expired. Try again or get a new one.");
      setBusy(false);
    }
  }

  return (
    <div className="shell" style={{ display: "grid", placeItems: "center", padding: "24px 16px" }}>
      <motion.div
        initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease }}
        style={{ width: "100%", maxWidth: 400 }} className="stack-lg"
      >
        <div className="stack" style={{ alignItems: "center", textAlign: "center", gap: 14 }}>
          <span className="brand-mark" style={{ width: 52, height: 52, borderRadius: 16, fontSize: 24 }}>F</span>
          <h1>Forge Products</h1>
          <p className="muted">Turn a creator's know-how into a finished ebook, ready to sell on Whop.</p>
        </div>

        <div className="card pad-lg">
          <AnimatePresence mode="wait" initial={false}>
            {step === "email" ? (
              <motion.form key="email" onSubmit={next} className="stack"
                initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.25, ease }}>
                <label className="field">
                  <span className="label">Your Forge email</span>
                  <input className="input" type="email" inputMode="email" autoComplete="email" autoFocus
                    placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                </label>
                <label className="field">
                  <span className="label">ForgeOS password <span className="faint">(optional)</span></span>
                  <input className="input" type="password" autoComplete="current-password"
                    placeholder="Leave empty to get a code" value={password} onChange={(e) => setPassword(e.target.value)} />
                </label>
                <Button type="submit" size="lg" block loading={busy}>{password ? "Sign in" : "Send me a code"}</Button>
                <p className="faint small" style={{ textAlign: "center" }}>Same account as ForgeOS.</p>
              </motion.form>
            ) : (
              <motion.form key="code" onSubmit={verify} className="stack"
                initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 12 }} transition={{ duration: 0.25, ease }}>
                <p className="muted small">
                  {slow ? "The code email is on its way to " : "We sent a code to "}<b style={{ color: "var(--ink)" }}>{email}</b>.
                  {slow ? " It can take a few minutes, so check spam too. You can also go back and use your ForgeOS password." : ""}
                </p>
                <input className="input code-input" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={10}
                  placeholder="••••••" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} aria-label="Code from the email" />
                <Button type="submit" size="lg" block loading={busy}>Sign in</Button>
                <Button type="button" variant="quiet" block onClick={() => { setStep("email"); setCode(""); setMsg(""); }}>Use a different email</Button>
              </motion.form>
            )}
          </AnimatePresence>
          <AnimatePresence>
            {msg && (
              <motion.p role="alert" className="small" style={{ marginTop: 12, textAlign: "center" }}
                initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
                {msg}
              </motion.p>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
