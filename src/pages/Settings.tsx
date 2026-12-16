import { useState } from "react";
import { Button, Page, useToast } from "../components/ui";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { getTheme, setTheme, type Theme } from "../lib/theme";

export default function Settings() {
  const { me, refresh, signOut } = useAuth();
  const toast = useToast();
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [theme, setT] = useState<Theme>(getTheme());

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try { await api("key_save", { gemini_key: key.trim() }); setKey(""); await refresh(); toast("Gemini key saved"); }
    catch (err) { toast((err as Error).message, true); }
    setBusy(false);
  }
  async function remove() {
    if (!confirm("Remove your Gemini key? Covers and voice notes will stop working until you add one.")) return;
    setBusy(true);
    try { await api("key_delete"); await refresh(); toast("Key removed"); } catch (err) { toast((err as Error).message, true); }
    setBusy(false);
  }

  return (
    <Page>
      <div className="stack" style={{ gap: 6, marginBottom: 20 }}>
        <span className="eyebrow">Settings</span>
        <h1>Your account</h1>
      </div>
      <div className="stack-lg" style={{ maxWidth: 560 }}>
        <div className="card pad-lg stack">
          <div className="row between">
            <div>
              <div style={{ fontWeight: 600 }}>{me?.email}</div>
              <div className="small faint">Workspace {me?.workspace}{me?.admin ? " · Admin" : ""}</div>
            </div>
            <Button variant="ghost" size="sm" onClick={signOut}>Sign out</Button>
          </div>
        </div>

        <form className="card pad-lg stack" onSubmit={save}>
          <h3>Gemini key</h3>
          <p className="small muted">Used for cover images and voice-note transcription, billed to your own Google account. It's encrypted on our server and never shown again.</p>
          {me?.gemini_key && (
            <div className="row between small">
              <span>Saved key ending in <b className="mono">{me.gemini_key.hint}</b></span>
              <Button type="button" variant="quiet" size="sm" onClick={remove} disabled={busy}>Remove</Button>
            </div>
          )}
          <input className="input mono" type="password" autoComplete="off" placeholder={me?.gemini_key ? "Paste a new key to replace it" : "Paste your Gemini API key"}
            value={key} onChange={(e) => setKey(e.target.value)} aria-label="Gemini API key" />
          <Button type="submit" loading={busy} disabled={key.trim().length < 20}>Save key</Button>
          <p className="tiny faint">Get one at aistudio.google.com → Get API key.</p>
        </form>

        <div className="card pad-lg stack">
          <h3>Look</h3>
          <div className="row-wrap">
            {(["dark", "light"] as Theme[]).map((t) => (
              <button key={t} className={`chip ${theme === t ? "on" : ""}`} onClick={() => { setTheme(t); setT(t); }}>
                {t === "dark" ? "Black" : "White"}
              </button>
            ))}
          </div>
        </div>

        <p className="tiny faint">AI text model: {me?.ai_model}</p>
      </div>
    </Page>
  );
}
