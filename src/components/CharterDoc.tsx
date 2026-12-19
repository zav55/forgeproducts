import { fmtMoney } from "../lib/format";
import type { CharterContent } from "../lib/types";
import { Item, Stagger } from "./ui";

/** The charter as the creator reads it. Shared by the builder view and the public link. */
export function CharterDoc({ c, handle }: { c: CharterContent; handle: string }) {
  return (
    <div className="stack-lg">
      <div className="stack" style={{ gap: 6 }}>
        <span className="eyebrow">Ebook charter for @{handle}</span>
        <h2 style={{ fontSize: "clamp(24px, 5vw, 32px)" }}>{c.title}</h2>
        <p className="muted">{c.subtitle}</p>
      </div>

      <div className="card stack" style={{ gap: 10 }}>
        <span className="eyebrow">The promise</span>
        <p style={{ fontSize: 17, fontWeight: 550, letterSpacing: "-0.01em" }}>{c.promise}</p>
        <p className="small muted"><b style={{ color: "var(--ink)" }}>For:</b> {c.audience}</p>
      </div>

      <div className="grid-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))" }}>
        <div className="card stack" style={{ gap: 6 }}>
          <span className="eyebrow">Before</span>
          <p className="muted">{c.transformation.before}</p>
        </div>
        <div className="card stack" style={{ gap: 6, background: "var(--ink)", color: "var(--bg)", borderColor: "var(--ink)" }}>
          <span className="eyebrow" style={{ color: "inherit", opacity: 0.6 }}>After</span>
          <p>{c.transformation.after}</p>
        </div>
      </div>

      <div className="stack">
        <span className="eyebrow">The method · {c.method.name}</span>
        <Stagger className="stack" gap={0.06}>
          {c.method.steps.map((s, i) => (
            <Item key={i} className="card row" style={{ alignItems: "flex-start", gap: 14 }}>
              <span className="avatar" style={{ width: 34, height: 34, fontSize: 14, background: "var(--ink)", color: "var(--bg)" }}>{i + 1}</span>
              <div className="stack" style={{ gap: 4 }}>
                <b>{s.name}</b>
                <span className="small muted">{s.what}</span>
                <span className="tiny faint">Why it works: {s.why}</span>
              </div>
            </Item>
          ))}
        </Stagger>
      </div>

      <div className="card stack">
        <span className="eyebrow">Chapters</span>
        <ol style={{ margin: 0, paddingLeft: 20 }} className="stack">
          {c.chapters.map((ch, i) => (
            <li key={i}>
              <b>{ch.title}</b>
              <div className="small muted">{ch.outcome}</div>
              <div className="tiny faint">Worksheet: {ch.worksheet}</div>
            </li>
          ))}
        </ol>
      </div>

      <div className="grid-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))" }}>
        <div className="card stack" style={{ gap: 6 }}>
          <span className="eyebrow">Format & price</span>
          <div className="score" style={{ fontSize: 28 }}>{fmtMoney(c.price_usd)}</div>
          <span className="small muted">Ebook (PDF) with worksheets, sold on Whop.</span>
        </div>
        {c.bonuses.length > 0 && <ListCard title="Bonuses" items={c.bonuses} />}
        <ListCard title="What we'll ask you for" items={c.creator_provides} />
      </div>
      {c.not_included.length > 0 && <ListCard title="What this ebook doesn't promise" items={c.not_included} />}
    </div>
  );
}

function ListCard({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="card stack" style={{ gap: 8 }}>
      <span className="eyebrow">{title}</span>
      <ul style={{ margin: 0, paddingLeft: 18 }} className="small muted stack">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
    </div>
  );
}
