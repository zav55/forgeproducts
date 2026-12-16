import { motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button, Icon, Item, Page, Skeleton, Stagger, useToast } from "../components/ui";
import { api } from "../lib/api";
import { ago, fmtMoney, initials, STATUS_LABEL } from "../lib/format";
import type { Product, Status } from "../lib/types";

const FILTERS: (Status | "all")[] = ["all", "audit", "sample", "charter", "interview", "building", "launch_kit", "published"];

export default function Products({ scope }: { scope: "mine" | "all" }) {
  const nav = useNavigate();
  const toast = useToast();
  const [rows, setRows] = useState<Product[] | null>(null);
  const [filter, setFilter] = useState<Status | "all">("all");

  useEffect(() => {
    setRows(null);
    api<{ products: Product[] }>("products", { all: scope === "all" })
      .then((r) => setRows(r.products))
      .catch((e) => { setRows([]); toast(e.message, true); });
  }, [scope, toast]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows?.length || 0 };
    for (const r of rows || []) c[r.status] = (c[r.status] || 0) + 1;
    return c;
  }, [rows]);
  const shown = (rows || []).filter((r) => filter === "all" || r.status === filter);

  return (
    <Page>
      <div className="row between" style={{ marginBottom: 20, alignItems: "flex-end" }}>
        <div className="stack" style={{ gap: 6 }}>
          <span className="eyebrow">{scope === "all" ? "Admin" : "Your work"}</span>
          <h1>{scope === "all" ? "All products" : "Products"}</h1>
        </div>
        {scope === "mine" && (
          <Button onClick={() => nav("/new")}>{Icon.plus()} <span className="hide-sm">New product</span></Button>
        )}
      </div>

      {rows && rows.length > 0 && (
        <div className="row-wrap" style={{ marginBottom: 16 }}>
          {FILTERS.filter((f) => f === "all" || counts[f]).map((f) => (
            <button key={f} className={`chip ${filter === f ? "on" : ""}`} onClick={() => setFilter(f)}>
              {f === "all" ? "All" : STATUS_LABEL[f]} <span className="mono" style={{ opacity: 0.6 }}>{counts[f] || 0}</span>
            </button>
          ))}
        </div>
      )}

      {rows === null ? (
        <div className="grid">{[0, 1, 2].map((i) => <div key={i} className="card stack"><Skeleton h={42} w={42} r={21} /><Skeleton h={18} w="70%" /><Skeleton h={14} w="40%" /></div>)}</div>
      ) : rows.length === 0 ? (
        <motion.div className="empty" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }}>
          <div className="icon">{Icon.book()}</div>
          <h3>{scope === "all" ? "No products yet" : "Make your first product"}</h3>
          <p className="muted" style={{ margin: "8px auto 18px", maxWidth: 360 }}>
            Pick a creator Forge already knows. We'll read their content and suggest three ebooks their audience wants.
          </p>
          {scope === "mine" && <Button size="lg" onClick={() => nav("/new")}>{Icon.plus()} Pick a creator</Button>}
        </motion.div>
      ) : (
        <Stagger className="grid" key={filter}>
          {shown.map((p) => (
            <Item key={p.id}>
              <Link to={`/p/${p.id}`} className="card tap stack" style={{ textDecoration: "none", height: "100%" }}>
                <div className="row">
                  <span className="avatar">{initials(p.creator_name, p.creator_handle)}</span>
                  <div className="grow">
                    <div className="ellipsis" style={{ fontWeight: 600 }}>{p.creator_name || "@" + p.creator_handle}</div>
                    <div className="faint small ellipsis">@{p.creator_handle}</div>
                  </div>
                  <span className={`tag ${p.status === "published" ? "solid" : ""}`}>{STATUS_LABEL[p.status]}</span>
                </div>
                <div style={{ fontWeight: 600, letterSpacing: "-0.02em", fontSize: 16, minHeight: 24 }}>
                  {p.title || <span className="faint">Finding the right ebook…</span>}
                </div>
                <div className="row between small faint">
                  <span>{p.price ? fmtMoney(p.price) : "No price yet"} · {ago(p.updated_at)}</span>
                  {p.sample && p.sample.open_count > 0 && (
                    <span className="row" style={{ gap: 4, color: "var(--ink)" }}>{Icon.eye()} {p.sample.open_count}×</span>
                  )}
                </div>
                {scope === "all" && <div className="tiny faint ellipsis">Built by {p.owner_id}</div>}
              </Link>
            </Item>
          ))}
        </Stagger>
      )}
    </Page>
  );
}
