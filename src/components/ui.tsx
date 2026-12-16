import { AnimatePresence, motion, type HTMLMotionProps } from "framer-motion";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export const ease = [0.25, 1, 0.5, 1] as const;

/** Page enter/exit: a short fade and lift. */
export function Page({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <motion.main
      className={`wrap page ${className}`}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.32, ease }}
    >
      {children}
    </motion.main>
  );
}

/** Children appear one after another. */
export function Stagger({ children, className = "", gap = 0.05 }: { children: ReactNode; className?: string; gap?: number }) {
  return (
    <motion.div className={className} initial="hide" animate="show" variants={{ show: { transition: { staggerChildren: gap } } }}>
      {children}
    </motion.div>
  );
}
export function Item(props: HTMLMotionProps<"div">) {
  return (
    <motion.div
      variants={{ hide: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { duration: 0.35, ease } } }}
      {...props}
    />
  );
}

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "quiet";
  size?: "sm" | "md" | "lg";
  block?: boolean;
  loading?: boolean;
};
export function Button({ variant = "primary", size = "md", block, loading, className = "", children, disabled, ...rest }: BtnProps) {
  const cls = ["btn", variant !== "primary" && variant, size !== "md" && size, block && "block", className].filter(Boolean).join(" ");
  return (
    <button className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading && <span className="spin" aria-hidden />}
      {children}
    </button>
  );
}

export function Skeleton({ h = 16, w = "100%", r }: { h?: number; w?: number | string; r?: number }) {
  return <div className="skel" style={{ height: h, width: w, borderRadius: r }} aria-hidden />;
}

export function Sheet({ open, onClose, children, label }: { open: boolean; onClose: () => void; children: ReactNode; label: string }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  const wide = typeof window !== "undefined" && window.innerWidth >= 760;
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="scrim" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} />
          <motion.div
            className="sheet" role="dialog" aria-modal="true" aria-label={label}
            initial={wide ? { opacity: 0, scale: 0.96, x: "-50%", y: "-48%" } : { y: "100%" }}
            animate={wide ? { opacity: 1, scale: 1, x: "-50%", y: "-50%" } : { y: 0 }}
            exit={wide ? { opacity: 0, scale: 0.97, x: "-50%", y: "-48%" } : { y: "100%" }}
            transition={{ type: "spring", stiffness: 420, damping: 38 }}
            drag={wide ? false : "y"} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => { if (info.offset.y > 120 || info.velocity.y > 600) onClose(); }}
          >
            <div className="grip" />
            {children}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

// ── Toasts ────────────────────────────────────────────────────────────────
type Toast = { id: number; text: string; err?: boolean };
const ToastCtx = createContext<(text: string, err?: boolean) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((text: string, err?: boolean) => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x.slice(-2), { id, text, err }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), err ? 5200 : 2800);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" aria-live="polite">
        <AnimatePresence>
          {items.map((t) => (
            <motion.div key={t.id} className={`toast ${t.err ? "err" : ""}`} role={t.err ? "alert" : "status"}
              initial={{ opacity: 0, y: 16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 500, damping: 34 }}>
              {t.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}

// ── Icons (1.6px strokes, currentColor) ─────────────────────────────────
const P = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
export const Icon = {
  plus: (s = 18) => <svg width={s} height={s} viewBox="0 0 24 24" {...P}><path d="M12 5v14M5 12h14" /></svg>,
  back: (s = 18) => <svg width={s} height={s} viewBox="0 0 24 24" {...P}><path d="M15 6l-6 6 6 6" /></svg>,
  arrow: (s = 18) => <svg width={s} height={s} viewBox="0 0 24 24" {...P}><path d="M5 12h14M13 6l6 6-6 6" /></svg>,
  search: (s = 18) => <svg width={s} height={s} viewBox="0 0 24 24" {...P}><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4-4" /></svg>,
  book: (s = 22) => <svg width={s} height={s} viewBox="0 0 24 24" {...P}><path d="M5 4.5h10a3 3 0 013 3V20H8a3 3 0 01-3-3z" /><path d="M5 17a3 3 0 013-3h10" /></svg>,
  spark: (s = 18) => <svg width={s} height={s} viewBox="0 0 24 24" {...P}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M18 6l-2.5 2.5M8.5 15.5L6 18" /></svg>,
  eye: (s = 16) => <svg width={s} height={s} viewBox="0 0 24 24" {...P}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>,
  copy: (s = 16) => <svg width={s} height={s} viewBox="0 0 24 24" {...P}><rect x="8" y="8" width="12" height="12" rx="3" /><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2" /></svg>,
  download: (s = 16) => <svg width={s} height={s} viewBox="0 0 24 24" {...P}><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>,
  check: (s = 16) => <svg width={s} height={s} viewBox="0 0 24 24" {...P}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>,
  lock: (s = 14) => <svg width={s} height={s} viewBox="0 0 24 24" {...P}><rect x="5" y="11" width="14" height="9" rx="2.5" /><path d="M8 11V8a4 4 0 018 0v3" /></svg>,
  refresh: (s = 16) => <svg width={s} height={s} viewBox="0 0 24 24" {...P}><path d="M20 11a8 8 0 10-2.3 5.7M20 5v6h-6" /></svg>,
  link: (s = 16) => <svg width={s} height={s} viewBox="0 0 24 24" {...P}><path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1" /></svg>,
  image: (s = 16) => <svg width={s} height={s} viewBox="0 0 24 24" {...P}><rect x="3.5" y="4.5" width="17" height="15" rx="3" /><circle cx="9" cy="10" r="1.8" /><path d="M20 16l-5-5-8 8" /></svg>,
};
