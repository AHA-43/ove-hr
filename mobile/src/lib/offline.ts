// Offline copy of what the employee last saw (schedule, balance, payslips...).
// Every successful read is kept on the phone; when the network is down the last copy is shown.
// Cleared on sign-out so nothing stays behind on a shared phone.
import { Platform } from "react-native";

const PFX = "ove.c:";
const MAX = 160_000; // skip anything unusually large

let offlineSince: number | null = null;
const listeners = new Set<(off: boolean) => void>();
export const isOffline = () => offlineSince !== null;
export function onOfflineChange(f: (off: boolean) => void) {
  listeners.add(f);
  return () => void listeners.delete(f);
}
function setOffline(off: boolean) {
  if (off === (offlineSince !== null)) return;
  offlineSince = off ? Date.now() : null;
  listeners.forEach((f) => f(off));
}

const store = () => (Platform.OS === "web" && typeof localStorage !== "undefined" ? localStorage : null);

export function save(key: string, value: unknown) {
  try {
    const s = JSON.stringify({ at: Date.now(), v: value });
    if (s.length <= MAX) store()?.setItem(PFX + key, s);
  } catch {
    /* quota / private mode */
  }
}
export function load<T>(key: string): { at: number; v: T } | null {
  try {
    const s = store()?.getItem(PFX + key);
    return s ? JSON.parse(s) : null;
  } catch {
    return null;
  }
}
export function clearOffline() {
  const s = store();
  if (!s) return;
  for (let i = s.length - 1; i >= 0; i--) {
    const k = s.key(i);
    if (k?.startsWith(PFX)) s.removeItem(k);
  }
}

/** A fetch failure (no network), not an error answered by the server. */
export function isNetworkError(e: unknown) {
  const m = String((e as { message?: string })?.message ?? e ?? "");
  return /failed to fetch|network|load failed|fetch failed|networkerror|timeout/i.test(m) || (typeof navigator !== "undefined" && navigator.onLine === false);
}

/** Runs `fn`; keeps the result; on a network failure returns the last kept result instead. */
export async function withOffline<T>(key: string, fn: () => Promise<T>): Promise<T> {
  // The phone says it has no network: skip the attempt and show the saved copy straight away.
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    const c = load<T>(key);
    if (c) {
      setOffline(true);
      return c.v;
    }
  }
  try {
    const v = await fn();
    save(key, v);
    setOffline(false);
    return v;
  } catch (e) {
    if (isNetworkError(e)) {
      const c = load<T>(key);
      if (c) {
        setOffline(true);
        return c.v;
      }
    }
    throw e;
  }
}
