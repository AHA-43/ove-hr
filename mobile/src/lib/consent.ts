import { supabase } from "./supabase";

const KIND = "privacy";
const VERSION = 1;
const KEY = `ove.consent.${KIND}.${VERSION}`;

/** True once this person accepted the privacy summary (remembered on the phone, and recorded in the database). */
export async function hasConsent(): Promise<boolean> {
  try {
    if (globalThis.localStorage?.getItem(KEY)) return true;
  } catch {
    /* storage blocked */
  }
  const { data, error } = await supabase.from("app_consents").select("version").eq("kind", KIND).eq("version", VERSION).limit(1);
  if (error) throw error;
  const ok = !!data?.length;
  if (ok) remember();
  return ok;
}

export async function acceptConsent() {
  remember();
  const { error } = await supabase.from("app_consents").insert({ kind: KIND, version: VERSION } as never);
  if (error && !/duplicate|23505/i.test(error.message)) throw error;
}

function remember() {
  try {
    globalThis.localStorage?.setItem(KEY, new Date().toISOString());
  } catch {
    /* ignore */
  }
}
