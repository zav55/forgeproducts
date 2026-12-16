import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Icon, Item, Page, Sheet, Skeleton, Stagger, useToast } from "../components/ui";
import { api } from "../lib/api";
import { fmtNum, initials, SOURCE_LABEL } from "../lib/format";
import type { CreatorDetail, ForgeCreator, Source } from "../lib/types";

const SOURCES: (Source | "all")[] = ["all", "pipeline", "vault", "clip_queue", "deal_room"];

export default function NewProduct() {
  const nav = useNavigate();
  const toast = useToast();
  const [list, setList] = useState<ForgeCreator[] | null>(null);
  const [q, setQ] = useState("");
  const [src, setSrc] = useState<Source | "all">("all");
  const [pick, setPick] = useState<ForgeCreator | null>(null);
  const [detail, setDetail] = useState<CreatorDetail | null>(null);
  const [busy, setBusy] = useState<"" | "scan" | "create">("");

  const load = () =>
    api<{ creators: ForgeCreator[] }>("creators")
      .then((r) => setList(r.creators))
      .catch((e) => { setList([]); toast(e.message, true); });
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase().replace(/^@/, "");
    return (list || []).filter((c) =>
      (src === "all" || c.source === src) &&
      (!s || c.handle.includes(s) || (c.name || "").toLowerCase().includes(s) || (c.niche || "").toLowerCase().includes(s)));
  }, [list, q, src]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: list?.length || 0 };
    for (const x of list || []) c[x.source] = (c[x.source] || 0) + 1;
    return c;
  }, [list]);

  async function open(c: ForgeCreator) {
    setPick(c); setDetail(null);
    try {
      setDetail((await api<{ creator: CreatorDetail }>("creator", { source: c.source, ref: c.ref })).creator);
    } catch (e) { toast((e as Error).message, true); setPick(null); }
  }

  async function scan(deep: boolean) {
    if (!pick) return;
    setBusy("scan");
    try {
      await api("scan", { handle: pick.handle, deep });
      toast(deep ? "Deep scan done" : "Scan done. Saved to your Pipeline.");
      await load();
      setDetail((await api<{ creator: CreatorDetail }>("creator", { source: pick.source, ref: pick.ref })).creator);
    } catch (e) { toast((e as Error).message, true); }
    setBusy("");
  }

  async function create() {
    if (!pick) return;
    setBusy("create");
    try {
      const r = await api<{ product: { id: string } }>("product_create", { source: pick.source, ref: pick.ref });
      nav(`/p/${r.product.id}?run=audit`);
    } catch (e) { toast((e as Error).message, true); setBusy(""); }
  }

  const ready = !!detail && (detail.has_captions || detail.has_comments || detail.has_deep);

  return (
    <Page>
      <button className="btn quiet sm" onClick={() => nav(-1)} style={{ marginLeft: -12, marginBottom: 8 }}>{Icon.back()} Back</button>
      <div className="stack" style={{ gap: 6, marginBottom: 18 }}>
        <span className="eyebrow">New product · Step 1</span>
        <h1>Pick a creator from Forge</h1>
        <p className="muted">Everything Forge already knows loads automatically.</p>
      </div>

      <div className="stack" style={{ position: "sticky", top: 60, zIndex: 5, background: "var(--bg)", paddingTop: 8, paddingBottom: 12 }}>
        <div style={{ position: "relative" }}>
          <span style={{ position: "absolute", left: 14, top: 15, color: "var(--ink-3)" }}>{Icon.search()}</span>
          <input className="input" style={{ paddingLeft: 42 }} placeholder="Search name, @handle or niche"
            value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search creators" />
        </div>
        <div className="row-wrap">
          {SOURCES.filter((s) => s === "all" || counts[s]).map((s) => (
            <button key={s} className={`chip ${src === s ? "on" : ""}`} onClick={() => setSrc(s)}>
              {s === "all" ? "All" : SOURCE_LABEL[s]} <span className="mono" style={{ opacity: 0.6 }}>{counts[s] || 0}</span>
            </button>
          ))}
        </div>
      </div>

      {list === null ? (
        <div className="grid">{[0, 1, 2, 3].map((i) => <div key={i} className="card row"><Skeleton h={42} w={42} r={21} /><div className="grow stack" style={{ gap: 8 }}><Skeleton h={16} w="60%" /><Skeleton h={12} w="35%" /></div></div>)}</div>
      ) : shown.length === 0 ? (
        <div className="empty">
          <div className="icon">{Icon.search(22)}</div>
          <h3>{list.length ? "No match" : "No creators in Forge yet"}</h3>
          <p className="muted" style={{ marginTop: 8 }}>
            {list.length ? "Try another name or source." : "Save creators with ForgeOS Scan or the extension, then come back."}
          </p>
        </div>
      ) : (
        <Stagger className="grid" key={src + q} gap={0.03}>
          {shown.slice(0, 120).map((c) => (
            <Item key={c.source + c.ref}>
              <button className="card tap row" onClick={() => open(c)} style={{ width: "100%", textAlign: "left" }}>
                <span className="avatar">{initials(c.name, c.handle)}</span>
                <div className="grow">
                  <div className="ellipsis" style={{ fontWeight: 600 }}>{c.name || "@" + c.handle}</div>
                  <div className="faint small ellipsis">@{c.handle}{c.niche ? " · " + c.niche : ""}</div>
                </div>
                <div className="stack" style={{ gap: 4, alignItems: "flex-end" }}>
                  <span className="mono" style={{ fontWeight: 600 }}>{c.followers ? fmtNum(c.followers) : "—"}</span>
                  <span className="tag">{SOURCE_LABEL[c.source]}</span>
                </div>
              </button>
            </Item>
          ))}
        </Stagger>
      )}

      <Sheet open={!!pick} onClose={() => { if (!busy) setPick(null); }} label="Creator">
        {pick && (
          <div className="stack-lg">
            <div className="row">
              <span className="avatar lg">{initials(pick.name, pick.handle)}</span>
              <div className="grow">
                <h2 className="ellipsis">{pick.name || "@" + pick.handle}</h2>
                <div className="muted small">@{pick.handle} · {SOURCE_LABEL[pick.source]}</div>
              </div>
            </div>

            {!detail ? (
              <div className="stack"><Skeleton h={64} /><Skeleton h={40} /></div>
            ) : (
              <>
                <div className="grid-3" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
                  <Stat k="Followers" v={detail.followers ? fmtNum(detail.followers) : "—"} />
                  <Stat k="Engagement" v={detail.engagement ? `${detail.engagement}%` : "—"} />
                  <Stat k="Niche" v={detail.niche || "—"} small />
                </div>
                <div className="stack" style={{ gap: 8 }}>
                  <Have ok={detail.has_captions} text="Captions saved" />
                  <Have ok={detail.has_comments} text="Audience comments saved" />
                  <Have ok={detail.has_deep} text="Deep scan" />
                  <Have ok={!!detail.deal_room} text={detail.deal_room ? `Deal Room: ${detail.deal_room.name}` : "No Deal Room yet"} />
                </div>
                {!ready && (
                  <p className="small muted">Forge has no captions or comments for this creator yet. Run ForgeOS Scan first (uses one of your daily scans and saves them to your Pipeline).</p>
                )}
                <div className="stack">
                  {ready ? (
                    <Button size="lg" block loading={busy === "create"} disabled={!!busy} onClick={create}>
                      {Icon.spark()} Start product
                    </Button>
                  ) : (
                    <Button size="lg" block loading={busy === "scan"} disabled={!!busy} onClick={() => scan(false)}>Run Forge Scan</Button>
                  )}
                  {ready && !detail.has_deep && (
                    <Button variant="ghost" block loading={busy === "scan"} disabled={!!busy} onClick={() => scan(true)}>
                      Run a deep scan first (better audit)
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </Sheet>
    </Page>
  );
}

function Stat({ k, v, small }: { k: string; v: string; small?: boolean }) {
  return (
    <div className="card" style={{ padding: 12, boxShadow: "none" }}>
      <div className="tiny faint">{k}</div>
      <div className={small ? "small ellipsis" : "mono"} style={{ fontWeight: 650, fontSize: small ? 13 : 18, marginTop: 2 }}>{v}</div>
    </div>
  );
}
function Have({ ok, text }: { ok: boolean; text: string }) {
  return (
    <div className="row small" style={{ color: ok ? "var(--ink)" : "var(--ink-3)" }}>
      <span style={{ width: 22, height: 22, borderRadius: 11, display: "grid", placeItems: "center", background: ok ? "var(--ink)" : "var(--surface-2)", color: ok ? "var(--bg)" : "var(--ink-3)" }}>
        {ok ? Icon.check(13) : <span className="dot" style={{ width: 4, height: 4 }} />}
      </span>
      {text}
    </div>
  );
}
