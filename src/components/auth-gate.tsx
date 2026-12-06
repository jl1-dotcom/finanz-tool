"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { getClient, supabaseConfigured } from "@/lib/supabase";

type Auth = { client: SupabaseClient | null; signOut: () => void };
const Ctx = createContext<Auth>({ client: null, signOut: () => {} });
export const useAuth = () => useContext(Ctx);

type Stage = "loading" | "signin" | "enroll" | "challenge" | "ready";

/** Ohne Supabase-Konfiguration: Demo-Modus, keine Anmeldung. Mit Konfiguration: Passwort + TOTP-2FA (aal2) Pflicht. */
export function AuthGate({ children }: { children: ReactNode }) {
  if (!supabaseConfigured) return <Ctx.Provider value={{ client: null, signOut: () => {} }}>{children}</Ctx.Provider>;
  return <Gate>{children}</Gate>;
}

function Gate({ children }: { children: ReactNode }) {
  const client = getClient()!;
  const [stage, setStage] = useState<Stage>("loading");

  const evaluate = useCallback(async () => {
    const { data: s } = await client.auth.getSession();
    if (!s.session) return setStage("signin");
    const { data: a } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (a?.currentLevel === "aal2") return setStage("ready");
    setStage(a?.nextLevel === "aal2" ? "challenge" : "enroll");
  }, [client]);

  useEffect(() => {
    void evaluate();
    const { data } = client.auth.onAuthStateChange(() => { void evaluate(); });
    return () => data.subscription.unsubscribe();
  }, [client, evaluate]);

  const signOut = useCallback(() => { void client.auth.signOut(); }, [client]);
  if (stage === "ready") return <Ctx.Provider value={{ client, signOut }}>{children}</Ctx.Provider>;
  return (
    <main className="mx-auto grid min-h-dvh max-w-md place-items-center px-4">
      <div className="glass w-full p-6">
        <div className="mb-5 flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-xl bg-gradient-to-br from-accent to-accent2 font-bold text-[#04120c]">€</span>
          <span className="font-semibold tracking-tight">Finanzen</span>
        </div>
        {stage === "loading" && <p className="text-sm text-muted" role="status">Lade …</p>}
        {stage === "signin" && <SignIn client={client} />}
        {stage === "enroll" && <Enroll client={client} onSignOut={signOut} />}
        {stage === "challenge" && <Challenge client={client} onSignOut={signOut} />}
      </div>
    </main>
  );
}

function SignIn({ client }: { client: SupabaseClient }) {
  const [email, setEmail] = useState(""), [pw, setPw] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    const { error } = await client.auth.signInWithPassword({ email, password: pw });
    if (error) setErr("Anmeldung fehlgeschlagen.");
    setBusy(false);
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <h1 className="text-xl font-semibold">Anmelden</h1>
      <label className="block text-sm">E-Mail<input className="input mt-1 w-full" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="block text-sm">Passwort<input className="input mt-1 w-full" type="password" autoComplete="current-password" required value={pw} onChange={(e) => setPw(e.target.value)} /></label>
      {err && <p role="alert" className="text-sm text-[var(--neg)]">{err}</p>}
      <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Prüfe …" : "Weiter"}</button>
    </form>
  );
}

function CodeForm({ onVerify, label }: { onVerify: (code: string) => Promise<string | null>; label: string }) {
  const [code, setCode] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    const m = await onVerify(code.trim());
    if (m) setErr(m);
    setBusy(false);
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="block text-sm">6-stelliger Code<input className="input num mt-1 w-full tracking-widest" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value)} /></label>
      {err && <p role="alert" className="text-sm text-[var(--neg)]">{err}</p>}
      <button className="btn btn-primary w-full" disabled={busy || code.length !== 6}>{label}</button>
    </form>
  );
}

function Challenge({ client, onSignOut }: { client: SupabaseClient; onSignOut: () => void }) {
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold">Zwei-Faktor-Code</h1>
      <p className="text-sm text-muted">Code aus deiner Authenticator-App eingeben.</p>
      <CodeForm label="Bestätigen" onVerify={async (code) => {
        const { data: f } = await client.auth.mfa.listFactors();
        const factor = f?.totp[0];
        if (!factor) return "Kein 2FA-Faktor gefunden.";
        const { error } = await client.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
        if (error) return "Code ungültig.";
        await client.auth.refreshSession();
        return null;
      }} />
      <button className="text-xs text-muted underline" onClick={onSignOut}>Abmelden</button>
    </div>
  );
}

function Enroll({ client, onSignOut }: { client: SupabaseClient; onSignOut: () => void }) {
  const [info, setInfo] = useState<{ id: string; qr: string; secret: string } | null>(null), [err, setErr] = useState("");
  useEffect(() => {
    let off = false;
    (async () => {
      const { data: f } = await client.auth.mfa.listFactors();
      for (const x of f?.all ?? []) if (x.status === "unverified") await client.auth.mfa.unenroll({ factorId: x.id });
      const { data, error } = await client.auth.mfa.enroll({ factorType: "totp" });
      if (off) return;
      if (error || !data) setErr("2FA-Einrichtung nicht möglich."); else setInfo({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    })();
    return () => { off = true; };
  }, [client]);
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold">2FA einrichten</h1>
      <p className="text-sm text-muted">Scanne den QR-Code mit einer Authenticator-App und gib den angezeigten Code ein. Ohne 2FA sind keine Daten zugänglich.</p>
      {err && <p role="alert" className="text-sm text-[var(--neg)]">{err}</p>}
      {info && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={info.qr} alt="QR-Code für die Authenticator-App" className="mx-auto size-44 rounded-xl bg-white p-2" />
          <p className="break-all text-center text-xs text-faint">Oder Schlüssel manuell eingeben: <span className="num text-fg">{info.secret}</span></p>
          <CodeForm label="Aktivieren" onVerify={async (code) => {
            const { error } = await client.auth.mfa.challengeAndVerify({ factorId: info.id, code });
            if (error) return "Code ungültig.";
            await client.auth.refreshSession();
            return null;
          }} />
        </>
      )}
      <button className="text-xs text-muted underline" onClick={onSignOut}>Abmelden</button>
    </div>
  );
}
