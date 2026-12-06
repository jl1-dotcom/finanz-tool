"use client";
import { animate, useInView, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { formatEUR, formatSignedPercent, type Cents } from "@/core/money";
import { HIDDEN, usePrivacy } from "./privacy";

export function Card({ title, subtitle, action, children, className = "" }: { title?: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`glass p-5 sm:p-6 ${className}`}>
      {(title || action) && (
        <header className="mb-4 flex items-start justify-between gap-3">
          <div>
            {title && <h2 className="text-sm font-medium tracking-wide text-muted">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-faint">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

/** Zählt beim Einblenden hoch (Cent → EUR). Respektiert prefers-reduced-motion. */
export function CountUp({ cents, round, className = "" }: { cents: Cents; round?: boolean; className?: string }) {
  const { hidden } = usePrivacy();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const shown = useRef(reduce ? cents : 0);
  const [v, setV] = useState(shown.current);
  useEffect(() => {
    if (reduce) { shown.current = cents; setV(cents); return; }
    if (!inView) return;
    // vom zuletzt angezeigten Wert zum neuen Wert (beim ersten Einblenden von 0)
    const c = animate(shown.current, cents, { duration: 1.1, ease: [0.16, 1, 0.3, 1], onUpdate: (x) => { shown.current = Math.round(x); setV(shown.current); } });
    return () => c.stop();
  }, [cents, inView, reduce]);
  return <span ref={ref} className={`num ${className}`} aria-label={hidden ? "Betrag ausgeblendet" : formatEUR(cents, { round })}>{hidden ? HIDDEN : formatEUR(v, { round })}</span>;
}

export function Delta({ label, ratio, cents }: { label: string; ratio: number | null; cents?: Cents }) {
  const { hidden } = usePrivacy();
  if (ratio === null) return null;
  const up = ratio >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <div className={`flex items-center gap-1.5 text-sm ${up ? "text-pos" : "text-neg"}`}>
      <Icon className="size-4" aria-hidden />
      <span className="num font-medium">{formatSignedPercent(ratio)}</span>
      {cents !== undefined && <span className="num text-xs opacity-80">({hidden ? HIDDEN : `${cents > 0 ? "+" : ""}${formatEUR(cents, { round: true })}`})</span>}
      <span className="text-xs text-faint">{label}</span>
    </div>
  );
}

export const RANGES = [
  { id: "1J", months: 12 }, { id: "3J", months: 36 }, { id: "5J", months: 60 }, { id: "Alles", months: Infinity },
] as const;
export type RangeId = (typeof RANGES)[number]["id"];

export function RangeTabs({ value, onChange, label }: { value: RangeId; onChange: (r: RangeId) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={`Zeitraum ${label}`} className="flex rounded-full border border-[var(--card-edge)] p-0.5 text-xs">
      {RANGES.map((r) => (
        <button key={r.id} role="radio" aria-checked={value === r.id} onClick={() => onChange(r.id)}
          className={`rounded-full px-3 py-1 transition-colors ${value === r.id ? "bg-[var(--accent)] font-semibold text-[#04120c]" : "text-muted hover:text-fg"}`}>
          {r.id}
        </button>
      ))}
    </div>
  );
}
