// App punching (web): phone passkey (fingerprint / Face ID) + GPS, verified by the worker (worker/punch.ts).
import { Platform } from "react-native";
import { supabase } from "./supabase";

export type PunchKind = "in" | "out" | "break_start" | "break_end";
export type PunchWin = { state: "none" | "before" | "open" | "after"; opens?: string; closes?: string; before?: number; after?: number };
export type PunchToday = { win?: PunchWin; d: string; next: "in" | "out" | "break_end" | "done"; can_break: boolean; break_since: string | null; punches: { kind: PunchKind; ts: string }[] };
export type PunchStatus = { enabled: boolean; registered: boolean; cred_id: string | null; branch?: string; radius?: number; challenge: string; today: PunchToday | null; geo?: { lat: number; lng: number } | null };
export class PunchError extends Error {
  constructor(public code: string, public info: Record<string, unknown> = {}) {
    super(code);
  }
}

const enc = new TextEncoder();
const b64u = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s: string) => {
  const t = s.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(t + "===".slice((t.length + 3) % 4)), (c) => c.charCodeAt(0));
};

export const punchSupported = () =>
  Platform.OS === "web" && typeof window !== "undefined" && !!window.PublicKeyCredential && !!navigator.credentials && "geolocation" in navigator;

async function post(path: string, body?: unknown) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new PunchError("AUTH");
  const r = await fetch(path, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });
  const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) throw new PunchError(String(j.error || "SERVER"), j);
  return j;
}

export const punchStatus = () => post("/api/punch/challenge") as Promise<PunchStatus>;

/** First time on this phone: create a passkey bound to the employee. */
export async function registerPhone(name: string) {
  const st = await punchStatus();
  const { data } = await supabase.auth.getUser();
  const uid = data.user?.id || "user";
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: enc.encode(st.challenge),
      rp: { id: location.hostname, name: "OVE HR" },
      user: { id: enc.encode(uid), name: name || "OVE", displayName: name || "OVE" },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }],
      authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "preferred" },
      timeout: 60_000,
      attestation: "none",
    },
  })) as PublicKeyCredential | null;
  if (!cred) throw new PunchError("CANCELLED");
  const res = cred.response as AuthenticatorAttestationResponse;
  const spki = res.getPublicKey?.();
  if (!spki || res.getPublicKeyAlgorithm?.() !== -7) throw new PunchError("UNSUPPORTED");
  await post("/api/punch/register", { challenge: st.challenge, credId: b64u(cred.rawId), clientDataJSON: b64u(res.clientDataJSON), publicKey: b64u(spki), alg: -7 });
}

function position(): Promise<GeolocationPosition> {
  return new Promise((ok, no) =>
    navigator.geolocation.getCurrentPosition(ok, (e) => no(new PunchError(e.code === 1 ? "LOCATION_DENIED" : "LOCATION")), {
      enableHighAccuracy: true,
      timeout: 20_000,
      maximumAge: 0,
    }),
  );
}

/** Location + fingerprint/face → the worker records the punch at server time. */
export async function punchNow(intent: "main" | "break" = "main") {
  const [pos, st] = await Promise.all([position(), punchStatus()]);
  if (!st.enabled) throw new PunchError("DISABLED");
  if (!st.registered || !st.cred_id) throw new PunchError("NOT_REGISTERED");
  const cred = (await navigator.credentials.get({
    publicKey: {
      challenge: enc.encode(st.challenge),
      rpId: location.hostname,
      allowCredentials: [{ type: "public-key", id: unb64u(st.cred_id) }],
      userVerification: "required",
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;
  if (!cred) throw new PunchError("CANCELLED");
  const r = cred.response as AuthenticatorAssertionResponse;
  return (await post("/api/punch", {
    challenge: st.challenge,
    intent,
    credId: b64u(cred.rawId),
    clientDataJSON: b64u(r.clientDataJSON),
    authenticatorData: b64u(r.authenticatorData),
    signature: b64u(r.signature),
    lat: pos.coords.latitude,
    lng: pos.coords.longitude,
    accuracy: pos.coords.accuracy,
  })) as { ok: boolean; ts: string; kind: PunchKind; dup: boolean; distance: number; today: PunchToday | null };
}

/** Distance from the branch right now (no punch): same tolerance as the server (GPS accuracy gives up to 50 m). */
export type Where = { dist: number; acc: number; inside: boolean; weak: boolean };
const metres = (a: number, b: number, c: number, d: number) => {
  const R = 6371000, k = Math.PI / 180;
  const x = Math.sin(((c - a) * k) / 2) ** 2 + Math.cos(a * k) * Math.cos(c * k) * Math.sin(((d - b) * k) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};
export function whereAmI(geo: { lat: number; lng: number }, radius: number): Promise<Where> {
  return new Promise((ok, no) =>
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const dist = Math.round(metres(p.coords.latitude, p.coords.longitude, geo.lat, geo.lng));
        const acc = Math.round(p.coords.accuracy || 0);
        ok({ dist, acc, weak: acc > 200, inside: acc <= 200 && dist - Math.min(acc, 50) <= radius });
      },
      (e) => no(new PunchError(e.code === 1 ? "LOCATION_DENIED" : "LOCATION")),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    ),
  );
}
/** True when the browser already allows location (so checking it shows no prompt). */
export async function locationGranted() {
  try {
    const p = await (navigator.permissions?.query({ name: "geolocation" as PermissionName }) ?? Promise.resolve(null));
    return p?.state === "granted";
  } catch {
    return false;
  }
}
