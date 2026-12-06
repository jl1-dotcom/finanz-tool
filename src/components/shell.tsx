"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { CalendarDays, Eye, EyeOff, Landmark, LayoutDashboard, Moon, PiggyBank, Receipt, Sun, Target, Database } from "lucide-react";
import { StoreProvider, useStore } from "@/lib/store";
import { AuthGate, useAuth } from "./auth-gate";
import { PrivacyProvider, usePrivacy } from "./privacy";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/monat", label: "Monat", icon: CalendarDays },
  { href: "/haushalt", label: "Haushalt", icon: Receipt },
  { href: "/vermoegen", label: "Vermögen", icon: Landmark },
  { href: "/sparplan", label: "Sparplan", icon: PiggyBank },
  { href: "/ziele", label: "Ziele", icon: Target },
  { href: "/daten", label: "Daten", icon: Database },
];

function SyncBadge() {
  const { sync } = useStore();
  const { signOut } = useAuth();
  if (!sync.remote) return null;
  const label = { saved: "Gespeichert", saving: "Speichert …", error: "Speichern fehlgeschlagen", loading: "Lade …", local: "" }[sync.status];
  return (
    <div className="flex items-center gap-2 text-xs text-muted" role="status" aria-live="polite">
      <span className={sync.status === "error" ? "text-[var(--neg)]" : ""} title={sync.error}>{label}</span>
      <button className="underline" onClick={signOut}>Abmelden</button>
    </div>
  );
}

function Toggles() {
  const { hidden, toggle } = usePrivacy();
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  useEffect(() => { setTheme((document.documentElement.dataset.theme as "dark" | "light") ?? "dark"); }, []);
  const flip = () => {
    const n = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = n; localStorage.setItem("theme", n); setTheme(n);
  };
  const btn = "grid size-10 place-items-center rounded-full border border-[var(--card-edge)] text-muted transition-colors hover:text-fg";
  return (
    <div className="flex gap-2">
      <button onClick={toggle} className={btn} aria-pressed={hidden} aria-label={hidden ? "Beträge einblenden" : "Beträge ausblenden"} title="Beträge ausblenden">
        {hidden ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
      <button onClick={flip} className={btn} aria-label={theme === "dark" ? "Zum hellen Modus wechseln" : "Zum dunklen Modus wechseln"}>
        {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
      </button>
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const reduce = useReducedMotion();
  return (
    <PrivacyProvider><AuthGate><StoreProvider>
      <a href="#main" className="skip">Zum Inhalt springen</a>
      <div className="mx-auto flex max-w-[1400px] gap-6 px-4 pb-28 pt-5 lg:px-8 lg:pb-10">
        <aside className="sticky top-5 hidden h-[calc(100dvh-2.5rem)] w-56 shrink-0 flex-col lg:flex">
          <div className="glass flex h-full flex-col p-4">
            <div className="mb-6 flex items-center gap-2 px-2 pt-1">
              <span className="grid size-8 place-items-center rounded-xl bg-gradient-to-br from-accent to-accent2 text-[#04120c] font-bold">€</span>
              <span className="font-semibold tracking-tight">Finanzen</span>
            </div>
            <nav aria-label="Hauptnavigation" className="flex flex-col gap-1">
              {NAV.map(({ href, label, icon: Icon }) => {
                const active = path === href;
                return (
                  <Link key={href} href={href} aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${active ? "bg-[var(--card)] text-fg ring-1 ring-[var(--card-edge-top)]" : "text-muted hover:text-fg"}`}>
                    <Icon className={`size-4 ${active ? "text-accent" : ""}`} aria-hidden />{label}
                  </Link>
                );
              })}
            </nav>
            <div className="mt-auto space-y-2 px-1"><SyncBadge /><Toggles /></div>
          </div>
        </aside>
        <div className="min-w-0 flex-1">
          <div className="mb-4 flex items-center justify-between lg:hidden">
            <span className="flex items-center gap-2 font-semibold"><span className="grid size-8 place-items-center rounded-xl bg-gradient-to-br from-accent to-accent2 text-[#04120c] font-bold">€</span>Finanzen</span>
            <div className="flex items-center gap-3"><SyncBadge /><Toggles /></div>
          </div>
          <motion.main id="main" key={path} initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}>
            {children}
          </motion.main>
        </div>
      </div>
      <nav aria-label="Hauptnavigation mobil" className="glass fixed inset-x-3 bottom-3 z-40 flex justify-around p-1.5 lg:hidden">
        {NAV.slice(0, 5).map(({ href, label, icon: Icon }) => {
          const active = path === href;
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`flex min-w-14 flex-col items-center gap-0.5 rounded-xl px-2 py-1.5 text-[11px] ${active ? "text-accent" : "text-muted"}`}>
              <Icon className="size-5" aria-hidden />{label}
            </Link>
          );
        })}
      </nav>
    </StoreProvider></AuthGate></PrivacyProvider>
  );
}
