import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { AppState, Platform } from "react-native";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

if (!url || !key) {
  throw new Error("Missing EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_KEY. Copy .env.example to .env.");
}

// "Remember me": on the web the session lives in localStorage (survives closing the browser)
// or, when switched off on the login screen, in sessionStorage (ends with the browser session).
const REMEMBER_KEY = "ove.remember";
function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}
export const getRemember = () =>
  Platform.OS !== "web" || safe(() => window.localStorage.getItem(REMEMBER_KEY) !== "0", true);
export function setRemember(on: boolean) {
  if (Platform.OS === "web") safe(() => window.localStorage.setItem(REMEMBER_KEY, on ? "1" : "0"), undefined);
}
const webStorage = {
  getItem: (k: string) =>
    safe(() => window.localStorage.getItem(k) ?? window.sessionStorage.getItem(k), null),
  setItem: (k: string, v: string) =>
    safe(() => {
      const [keep, drop] = getRemember()
        ? [window.localStorage, window.sessionStorage]
        : [window.sessionStorage, window.localStorage];
      keep.setItem(k, v);
      drop.removeItem(k);
    }, undefined),
  removeItem: (k: string) =>
    safe(() => {
      window.localStorage.removeItem(k);
      window.sessionStorage.removeItem(k);
    }, undefined),
};

export const supabase = createClient(url, key, {
  auth: {
    storage: Platform.OS === "web" && typeof window !== "undefined" ? webStorage : AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
  // No built-in 1s+2s+4s retry: when the phone is offline the app should show its saved copy at once (see offline.ts).
  db: { retry: false },
});

// Refresh tokens only while the app is in the foreground.
if (Platform.OS !== "web") {
  AppState.addEventListener("change", (state) => {
    if (state === "active") supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
