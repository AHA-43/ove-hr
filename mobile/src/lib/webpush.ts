// Web Push for the browser / home-screen version of the app.
// The subscription is stored through security-definer RPCs (supabase/proposed/013_web_push.sql);
// the database then forwards each new notification to the worker (worker/index.ts), which sends it.
import { Platform } from "react-native";
import { getLang } from "./i18n";
import { supabase } from "./supabase";

/** VAPID public key; the private half lives only in the Cloudflare Worker's secrets. */
export const VAPID_PUBLIC = "BC57R-_yedDFbbJ2bPDugf5o0p_vLCLVG0jMMcVK_RbsFfpQtKhrdVO3gvJwxTXRU0dDGGXVKXb2jHmeUXdYY2w";

/** unsupported · install (iPhone: add to Home Screen first) · default (can ask) · denied · granted */
export type PushState = "unsupported" | "install" | "default" | "denied" | "granted";

const isWeb = Platform.OS === "web" && typeof window !== "undefined" && typeof navigator !== "undefined";
const isIOS = () =>
  isWeb && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
const standalone = () =>
  isWeb &&
  (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);

export function pushState(): PushState {
  if (!isWeb) return "unsupported";
  if (isIOS() && !standalone()) return "install";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "granted") return "granted";
  if (Notification.permission === "denied") return "denied";
  return "default";
}

let registration: Promise<ServiceWorkerRegistration | null> | null = null;
export function registerServiceWorker() {
  if (!isWeb || !("serviceWorker" in navigator)) return Promise.resolve(null);
  return (registration ??= navigator.serviceWorker.register("/sw.js").catch(() => null));
}

function toBytes(b64u: string) {
  const s = atob(b64u.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64u.length + 3) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
function toB64u(buf: ArrayBuffer) {
  let s = "";
  for (const x of new Uint8Array(buf)) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function currentSubscription(create: boolean): Promise<PushSubscription | null> {
  const ok = await registerServiceWorker();
  if (!ok) return null;
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  // A subscription made with an older server key can't receive our pushes: replace it.
  const key = sub?.options?.applicationServerKey;
  if (sub && key && toB64u(key) !== VAPID_PUBLIC) {
    await sub.unsubscribe().catch(() => {});
    sub = null;
  }
  if (!sub && create) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(VAPID_PUBLIC) });
  return sub;
}

async function save(sub: PushSubscription) {
  const j = sub.toJSON();
  const { error } = await supabase.rpc("save_web_push", {
    p_endpoint: j.endpoint,
    p_p256dh: j.keys?.p256dh,
    p_auth: j.keys?.auth,
    p_lang: getLang(),
    p_ua: navigator.userAgent.slice(0, 200),
  });
  if (error) throw error;
}

/** Call from a tap: iPhone only shows the permission prompt in response to a user gesture. */
export async function enablePush(): Promise<PushState> {
  if (pushState() !== "default" && pushState() !== "granted") return pushState();
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return pushState();
  const sub = await currentSubscription(true);
  if (!sub) throw new Error("subscribe failed");
  await save(sub);
  return "granted";
}

/** After sign-in, on start and on language change: keeps the stored device (owner + language) current. */
export async function syncPush() {
  if (pushState() !== "granted") return;
  const sub = await currentSubscription(true).catch(() => null);
  if (sub) await save(sub).catch(() => {});
}

/** Before sign-out: this device stops receiving the signed-out employee's notifications. */
export async function forgetPush() {
  if (!isWeb || pushState() !== "granted") return;
  const sub = await currentSubscription(false).catch(() => null);
  if (sub) await supabase.rpc("delete_web_push", { p_endpoint: sub.endpoint }).then(() => {}, () => {});
}

export async function sendTestPush() {
  const { error } = await supabase.rpc("send_test_push");
  if (error) throw error;
}

export function clearAppBadge() {
  const n = isWeb ? (navigator as Navigator & { clearAppBadge?: () => Promise<void> }) : null;
  n?.clearAppBadge?.().catch(() => {});
}

/** The service worker asks an open window to move to the tapped notification's screen. */
export function onPushNavigate(go: (path: string) => void) {
  if (!isWeb || !("serviceWorker" in navigator)) return () => {};
  const h = (e: MessageEvent) => {
    if (e.data?.type === "navigate" && typeof e.data.url === "string") {
      try {
        go(new URL(e.data.url).pathname);
      } catch {
        /* ignore */
      }
    }
  };
  navigator.serviceWorker.addEventListener("message", h);
  return () => navigator.serviceWorker.removeEventListener("message", h);
}
