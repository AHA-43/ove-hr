import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { getProfile, removePushToken, type Profile } from "./api";
import { useI18n } from "./i18n";
import { currentPushToken, registerForPush } from "./push";
import { forgetPush, syncPush } from "./webpush";
import { clearOffline } from "./offline";
import { supabase } from "./supabase";

type Link = "loading" | "linked" | "unlinked" | "error";
type Ctx = {
  ready: boolean;
  session: Session | null;
  profile: Profile | null;
  link: Link;
  reloadProfile: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthCtx = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  // Profile state is tagged with the user it belongs to, so a different (or no) user reads as "loading".
  const [state, setState] = useState<{ uid: string | null; profile: Profile | null; link: Link }>({
    uid: null,
    profile: null,
    link: "loading",
  });
  const userId = session?.user.id ?? null;
  const mine = state.uid === userId && userId !== null;
  const profile = mine ? state.profile : null;
  const link: Link = mine ? state.link : "loading";

  const loadProfile = useCallback(async (uid: string) => {
    try {
      const p = await getProfile();
      setState({ uid, profile: p, link: p ? "linked" : "unlinked" });
    } catch {
      setState({ uid, profile: null, link: "error" });
    }
  }, []);

  // Manual retry (e.g. after HR adds the email): show loading, then fetch again.
  const reloadProfile = useCallback(async () => {
    if (!userId) return;
    setState({ uid: userId, profile: null, link: "loading" });
    await loadProfile(userId);
  }, [userId, loadProfile]);

  // Silent re-read of the profile (branch, shift info) on pull-to-refresh; keeps the screen as it is if it fails.
  const refreshProfile = useCallback(async () => {
    if (!userId) return;
    try {
      const p = await getProfile();
      if (p) setState({ uid: userId, profile: p, link: "linked" });
    } catch {}
  }, [userId]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // A new login reads as "loading" automatically (state is tagged by user), so just fetch.
  useEffect(() => {
    if (!userId) return;
    let active = true;
    getProfile().then(
      (p) => active && setState({ uid: userId, profile: p, link: p ? "linked" : "unlinked" }),
      () => active && setState({ uid: userId, profile: null, link: "error" }),
    );
    return () => {
      active = false;
    };
  }, [userId]);

  const { lang } = useI18n();
  useEffect(() => {
    if (link === "linked") registerForPush();
  }, [link]);
  // Web Push: keep this device's subscription tied to the signed-in employee and their language.
  useEffect(() => {
    if (link === "linked") syncPush();
  }, [link, lang]);

  const signOut = useCallback(async () => {
    const t = currentPushToken();
    if (t) await removePushToken(t);
    await forgetPush();
    clearOffline();
    await supabase.auth.signOut();
  }, []);

  return (
    <AuthCtx.Provider value={{ ready, session, profile, link, reloadProfile, refreshProfile, signOut }}>{children}</AuthCtx.Provider>
  );
}

export function useAuth() {
  const c = useContext(AuthCtx);
  if (!c) throw new Error("useAuth outside AuthProvider");
  return c;
}
