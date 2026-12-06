"use client";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { formatEUR, type Cents } from "@/core/money";

export const HIDDEN = "•••• €";
const Ctx = createContext<{ hidden: boolean; toggle: () => void }>({ hidden: false, toggle: () => {} });
export const usePrivacy = () => useContext(Ctx);

export function PrivacyProvider({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => { setHidden(localStorage.getItem("hide-amounts") === "1"); }, []);
  const toggle = useCallback(() => setHidden((h) => { localStorage.setItem("hide-amounts", h ? "0" : "1"); return !h; }), []);
  return <Ctx.Provider value={{ hidden, toggle }}>{children}</Ctx.Provider>;
}

/** Zeigt Cent als EUR; ausgeblendet: unscharf + Screenreader-Text neutral. */
export function Amount({ cents, round, className }: { cents: Cents; round?: boolean; className?: string }) {
  const { hidden } = usePrivacy();
  if (hidden) return <span className={`num ${className ?? ""}`} aria-label="Betrag ausgeblendet">{HIDDEN}</span>;
  return <span className={`num ${className ?? ""}`}>{formatEUR(cents, { round })}</span>;
}
