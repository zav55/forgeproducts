export const fmtNum = (n: number | null | undefined) => {
  const v = Number(n || 0);
  if (v >= 1_000_000) return (v / 1_000_000).toFixed(v >= 10_000_000 ? 0 : 1).replace(/\.0$/, "") + "M";
  if (v >= 1_000) return (v / 1_000).toFixed(v >= 10_000 ? 0 : 1).replace(/\.0$/, "") + "K";
  return String(Math.round(v));
};
export const fmtMoney = (n: number | null | undefined) => "$" + Math.round(Number(n || 0)).toLocaleString("en-US");
export function ago(iso: string | null | undefined): string {
  if (!iso) return "";
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60); if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24); if (d < 30) return `${d}d ago`;
  return new Date(iso).toLocaleDateString();
}
export const initials = (name: string | null | undefined, handle: string) =>
  ((name || handle || "?").replace(/[^a-zA-Z0-9 ]/g, " ").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("") || "?");

export const STATUS_LABEL: Record<string, string> = {
  audit: "Audit", sample: "Sample", charter: "Charter", interview: "Interview",
  building: "Building", launch_kit: "Launch kit", published: "Published", archived: "Archived",
};
export const SOURCE_LABEL: Record<string, string> = {
  pipeline: "Pipeline", vault: "Vault", clip_queue: "Clip queue", deal_room: "Deal Room",
};
