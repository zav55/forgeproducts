import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { CoverPreview, EstimateCard, Prose } from "../components/SamplePanel";
import { ease, Icon, Item, Skeleton, Stagger } from "../components/ui";
import { publicApi } from "../lib/api";
import { ssGet, ssSet } from "../lib/storage";
import type { Estimate } from "../lib/types";

type View = {
  handle: string; watermark: string; title: string; subtitle: string;
  toc: { title: string; summary: string }[]; intro: string; fans_ask: string[];
  chapter: { number: number; title: string } | null;
  estimate: Estimate; cover_url: string | null; pdf_url: string | null;
};

// What the creator sees. Private: no login, signed 14-day link, noindex.
export default function PublicSample() {
  const { token = "" } = useParams();
  const [v, setV] = useState<View | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    const seenKey = "fp_seen_" + token.slice(-16);
    const count = !ssGet(seenKey);
    publicApi<View>("sample_view", { token, count })
      .then((r) => { setV(r); ssSet(seenKey, "1"); document.title = `${r.title} · sample for @${r.handle}`; })
      .catch((e) => setErr(e.message));
  }, [token]);

  if (err) {
    return (
      <div className="shell" style={{ display: "grid", placeItems: "center", padding: 24, textAlign: "center" }}>
        <div className="stack" style={{ alignItems: "center", maxWidth: 360 }}>
          <div className="empty icon" style={{ border: 0, padding: 0 }}>{Icon.lock(22)}</div>
          <h2>This preview isn't available</h2>
          <p className="muted">{err}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="shell">
      {v && <div className="watermark">{v.watermark}</div>}
      <main className="wrap page" style={{ maxWidth: 720 }}>
        {!v ? (
          <div className="stack"><Skeleton h={360} r={14} /><Skeleton h={28} w="70%" /><Skeleton h={80} /></div>
        ) : (
          <div className="stack-lg">
            <motion.div initial={{ opacity: 0, y: 16, rotate: -1.5 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ duration: 0.7, ease }}
              style={{ maxWidth: 300, width: "78%", margin: "8px auto 4px" }}>
              <CoverPreview c={v} handle={v.handle} url={v.cover_url} />
            </motion.div>

            <motion.div className="stack" style={{ textAlign: "center", alignItems: "center", gap: 8 }}
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, duration: 0.5, ease }}>
              <span className="eyebrow">An ebook idea made for @{v.handle}</span>
              <h1>{v.title}</h1>
              <p className="muted" style={{ maxWidth: 520 }}>{v.subtitle}</p>
              {v.pdf_url && (
                <a className="btn lg" href={v.pdf_url} target="_blank" rel="noopener noreferrer" style={{ marginTop: 10 }}>
                  {Icon.book(18)} Open the preview PDF
                </a>
              )}
            </motion.div>

            <section className="card pad-lg stack">
              <span className="eyebrow">Your audience keeps asking for</span>
              <Stagger className="stack" gap={0.06}>
                {v.fans_ask.map((x, i) => (
                  <Item key={i} className="row" style={{ alignItems: "flex-start" }}>
                    <span style={{ marginTop: 3 }}>{Icon.check()}</span><span>{x}</span>
                  </Item>
                ))}
              </Stagger>
            </section>

            <section className="card pad-lg stack">
              <span className="eyebrow">What's inside</span>
              <ol style={{ margin: 0, paddingLeft: 20 }} className="stack">
                {v.toc.map((t, i) => <li key={i}><b>{t.title}</b><div className="muted small">{t.summary}</div></li>)}
              </ol>
            </section>

            <section className="card pad-lg stack">
              <span className="eyebrow">From the introduction</span>
              <Prose text={v.intro} forCreator />
              {v.chapter && <p className="small faint">The PDF also has a full sample of Chapter {v.chapter.number}: {v.chapter.title}.</p>}
            </section>

            <EstimateCard e={v.estimate} />

            <p className="tiny faint" style={{ textAlign: "center" }}>
              This is a private sample made from your public posts. It is not for sale and has not been published anywhere.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
