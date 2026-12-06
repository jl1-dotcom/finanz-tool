import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
/** Ohne Werte läuft die App im Demo-Modus (localStorage, synthetische Daten). */
export const supabaseConfigured = /^https?:\/\//.test(URL_) && KEY.length > 20;

let client: SupabaseClient | null = null;
export function getClient(): SupabaseClient | null {
  if (!supabaseConfigured) return null;
  return (client ??= createClient(URL_, KEY, { auth: { persistSession: true, autoRefreshToken: true } }));
}
