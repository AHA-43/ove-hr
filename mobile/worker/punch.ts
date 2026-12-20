// App punching: WebAuthn (phone biometrics) verified here, branch geofence, server time (SQL punch_record).
//
// POST /api/punch/challenge  → { challenge, status }            (Authorization: Bearer <Supabase access token>)
// POST /api/punch/register   → bind this phone's passkey to the employee (once; HR resets it)
// POST /api/punch            → verify passkey signature + location, then record the punch
//
// Two ways to bind a phone (both ES256 / P-256, one phone per employee, reset by HR):
//   • "device" (only for phones already linked this way; new phones use the passkey): a non-extractable key made by the browser and kept on the phone. No fingerprint or
//     face prompt: each punch is signed silently, and the server checks the signature and that the phone is inside the branch.
//   • "passkey" (WebAuthn, phone biometrics): the default for every new phone.

export interface PunchEnv {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  PUSH_HOOK_SECRET: string;
}

const enc = new TextEncoder();
const b64u = (buf: ArrayBuffer | Uint8Array) => {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const unb64u = (s: string) => {
  const t = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(t + "===".slice((t.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json" } });

async function hmac(secret: string, data: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}
async function makeChallenge(env: PunchEnv, uid: string) {
  const body = b64u(enc.encode(JSON.stringify({ u: uid, e: Date.now() + 5 * 60_000, n: b64u(crypto.getRandomValues(new Uint8Array(16))) })));
  return `${body}.${await hmac(env.PUSH_HOOK_SECRET, body)}`;
}
async function checkChallenge(env: PunchEnv, ch: string, uid: string) {
  const [body, sig] = String(ch || "").split(".");
  if (!body || !sig || sig !== (await hmac(env.PUSH_HOOK_SECRET, body))) return false;
  try {
    const p = JSON.parse(new TextDecoder().decode(unb64u(body)));
    return p.u === uid && Date.now() < p.e;
  } catch {
    return false;
  }
}

/** The signed-in Supabase user behind the bearer token. */
async function userOf(req: Request, env: PunchEnv): Promise<string | null> {
  const auth = req.headers.get("authorization") || "";
  if (!/^Bearer \S+$/.test(auth)) return null;
  const r = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: env.SUPABASE_ANON_KEY, authorization: auth } });
  if (!r.ok) return null;
  const u = (await r.json()) as { id?: string };
  return u.id || null;
}
async function rpc<T>(env: PunchEnv, fn: string, args: Record<string, unknown>): Promise<T> {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: env.SUPABASE_ANON_KEY, "content-type": "application/json" },
    body: JSON.stringify({ p_secret: env.PUSH_HOOK_SECRET, ...args }),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  return (await r.json()) as T;
}
type Win = { state: "none" | "before" | "open" | "after"; opens?: string; closes?: string; before?: number; after?: number };
type Today = { win?: Win; d: string; next: "in" | "out" | "break_end" | "done"; can_break: boolean; break_since: string | null; punches: { kind: string; ts: string }[] };
type Ctx = { today?: Today; ok: boolean; reason?: string; emp?: string; branch?: string; enabled?: boolean; lat?: number; lng?: number; radius?: number; any_place?: boolean; cred_id?: string; public_key?: string };

/** clientDataJSON must be for this ceremony, this challenge and this site. */
function checkClientData(raw: Uint8Array, type: string, challenge: string, origin: string) {
  const c = JSON.parse(new TextDecoder().decode(raw)) as { type?: string; challenge?: string; origin?: string };
  return c.type === type && c.challenge === b64u(enc.encode(challenge)) && c.origin === origin;
}

/** ECDSA signatures from authenticators are DER; WebCrypto wants raw r||s (64 bytes for P-256). */
function derToRaw(der: Uint8Array) {
  let i = 2;
  const read = () => {
    if (der[i++] !== 0x02) throw new Error("bad sig");
    let len = der[i++]!;
    let v = der.slice(i, i + len);
    i += len;
    while (v.length > 32 && v[0] === 0) v = v.slice(1);
    const out = new Uint8Array(32);
    out.set(v, 32 - v.length);
    return out;
  };
  const r = read();
  const s = read();
  const raw = new Uint8Array(64);
  raw.set(r, 0);
  raw.set(s, 32);
  return raw;
}

const isDeviceKey = (credId: string) => credId.startsWith("dev:");
/** How a NEW phone links itself: "passkey" = Face ID / fingerprint prompt (the original way); "device" = hidden per-phone key. */
const NEW_REGISTRATION_MODE: "passkey" | "device" = "passkey";
const spki = (b64: string) => crypto.subtle.importKey("spki", unb64u(b64), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
/** A browser-made signature (WebCrypto gives raw r||s, 64 bytes) over `msg`. */
async function verifyRaw(publicKey: string, signature: string, msg: string) {
  try {
    const sig = unb64u(signature);
    if (sig.length !== 64) return false;
    return await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, await spki(publicKey), sig, enc.encode(msg));
  } catch {
    return false;
  }
}

const metres = (a: number, b: number, c: number, d: number) => {
  const R = 6371000, toR = Math.PI / 180;
  const x = Math.sin(((c - a) * toR) / 2) ** 2 + Math.cos(a * toR) * Math.cos(c * toR) * Math.sin(((d - b) * toR) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};

/** "iPhone · iOS 26.0" / "Android 14 · SM-S918B" from the User-Agent (kept short; shown to HR and to the employee). */
export function deviceLabel(ua: string) {
  const ios = ua.match(/iPhone|iPad/);
  if (ios) return `${ios[0]} · iOS ${(ua.match(/OS (\d+)[_.](\d+)/) || []).slice(1, 3).join(".") || ""}`.trim();
  const a = ua.match(/Android (\d+(?:\.\d+)?)/);
  if (a) return `Android ${a[1]}${ua.match(/;\s*([^;)]+?)\s+Build/)?.[1] ? " · " + ua.match(/;\s*([^;)]+?)\s+Build/)![1] : ""}`;
  return ua.slice(0, 60);
}

export async function handlePunch(req: Request, env: PunchEnv, path: string): Promise<Response> {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const origin = new URL(req.url).origin;
  if ((req.headers.get("origin") || origin) !== origin) return json({ error: "origin" }, 403);
  const uid = await userOf(req, env);
  if (!uid) return json({ error: "AUTH" }, 401);
  let body: Record<string, any> = {};
  try {
    body = path === "/api/punch/challenge" ? {} : ((await req.json()) as Record<string, any>);
  } catch {
    return json({ error: "BAD_REQUEST" }, 400);
  }
  const ctx = await rpc<Ctx>(env, "punch_ctx", { p_uid: uid });
  if (!ctx.ok) return json({ error: ctx.reason || "NO_EMPLOYEE" }, 403);

  if (path === "/api/punch/challenge") {
    return json({
      challenge: await makeChallenge(env, uid),
      enabled: !!ctx.enabled && (!!ctx.any_place || ctx.lat != null),
      registered: !!ctx.cred_id,
      cred_id: ctx.cred_id || null,
      // A phone that already has a hidden device key keeps it; every new registration asks for Face ID / fingerprint.
      mode: ctx.cred_id && isDeviceKey(ctx.cred_id) ? "device" : NEW_REGISTRATION_MODE,
      today: ctx.today ?? null,
      branch: ctx.branch,
      radius: ctx.radius,
      // HR can let a person punch from anywhere (no location asked).
      anyPlace: !!ctx.any_place,
      // Branch point, only for a registered phone: lets the app say "you are in the branch" before the tap.
      geo: !ctx.any_place && ctx.cred_id && ctx.enabled && ctx.lat != null && ctx.lng != null ? { lat: ctx.lat, lng: ctx.lng } : null,
    });
  }
  if (!(await checkChallenge(env, body.challenge, uid))) return json({ error: "CHALLENGE" }, 400);

  if (path === "/api/punch/register") {
    if (ctx.cred_id) return json({ error: "ALREADY_REGISTERED" }, 409);
    if (body.mode === "device") {
      if (NEW_REGISTRATION_MODE !== "device") return json({ error: "MODE" }, 400);
      const credId = String(body.credId || "");
      if (!/^dev:[A-Za-z0-9_-]{16,64}$/.test(credId)) return json({ error: "KEY" }, 400);
      try {
        await spki(String(body.publicKey));
      } catch {
        return json({ error: "KEY" }, 400);
      }
      // Proof the phone really holds the private key.
      if (!(await verifyRaw(String(body.publicKey), String(body.signature || ""), `reg|${body.challenge}`))) return json({ error: "SIGNATURE" }, 400);
      const saved = await rpc<boolean>(env, "punch_key_save", {
        p_uid: uid,
        p_cred: credId,
        p_pub: String(body.publicKey),
        p_device: deviceLabel(String(req.headers.get("user-agent") || "")),
      });
      return saved ? json({ ok: true }) : json({ error: "ALREADY_REGISTERED" }, 409);
    }
    if (body.alg !== -7) return json({ error: "ALG" }, 400);
    const cd = unb64u(String(body.clientDataJSON || ""));
    if (!checkClientData(cd, "webauthn.create", body.challenge, origin)) return json({ error: "CLIENT_DATA" }, 400);
    try {
      await crypto.subtle.importKey("spki", unb64u(String(body.publicKey)), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    } catch {
      return json({ error: "KEY" }, 400);
    }
    const saved = await rpc<boolean>(env, "punch_key_save", {
      p_uid: uid,
      p_cred: String(body.credId || ""),
      p_pub: String(body.publicKey),
      p_device: String(req.headers.get("user-agent") || "").slice(0, 120),
    });
    return saved ? json({ ok: true }) : json({ error: "ALREADY_REGISTERED" }, 409);
  }

  if (path === "/api/punch") {
    if (!ctx.enabled || (!ctx.any_place && (ctx.lat == null || ctx.lng == null))) return json({ error: "DISABLED" }, 403);
    if (!ctx.cred_id || !ctx.public_key) return json({ error: "NOT_REGISTERED" }, 403);
    if (String(body.credId) !== ctx.cred_id) return json({ error: "OTHER_PHONE" }, 403);
    const intent = body.intent === "break" ? "break" : "main";
    if (isDeviceKey(ctx.cred_id)) {
      // 1) Device key: this phone signed this challenge, this place and this action (no biometric prompt).
      const msg = `${body.challenge}|${body.lat}|${body.lng}|${intent}`;
      if (!(await verifyRaw(ctx.public_key, String(body.signature || ""), msg))) return json({ error: "SIGNATURE" }, 400);
    } else {
      const cd = unb64u(String(body.clientDataJSON || ""));
      const ad = unb64u(String(body.authenticatorData || ""));
      if (!checkClientData(cd, "webauthn.get", body.challenge, origin)) return json({ error: "CLIENT_DATA" }, 400);
      const rpHash = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(new URL(origin).hostname)));
      if (ad.length < 37 || rpHash.some((x, i) => ad[i] !== x)) return json({ error: "RP" }, 400);
      if ((ad[32]! & 0x05) !== 0x05) return json({ error: "USER_VERIFICATION" }, 400);
      const key = await crypto.subtle.importKey("spki", unb64u(ctx.public_key), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
      const cdHash = new Uint8Array(await crypto.subtle.digest("SHA-256", cd));
      const signed = new Uint8Array(ad.length + cdHash.length);
      signed.set(ad, 0);
      signed.set(cdHash, ad.length);
      let good = false;
      try {
        good = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, derToRaw(unb64u(String(body.signature || ""))), signed);
      } catch {
        good = false;
      }
      if (!good) return json({ error: "SIGNATURE" }, 400);
    }
    // 2) Location: inside the branch circle (GPS accuracy gives up to 50 m of slack).
    // The location is mandatory on every punch: real, fresh and with a measured accuracy. Nothing is assumed.
    const anyPlace = !!ctx.any_place;
    const lat = Number(body.lat), lng = Number(body.lng), acc = Number(body.accuracy), at = Number(body.locTs);
    if (!anyPlace && (body.lat == null || body.lng == null || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)))
      return json({ error: "LOCATION" }, 400);
    if (!anyPlace && (!Number.isFinite(acc) || acc <= 0)) return json({ error: "LOCATION" }, 400);
    if (!anyPlace && (!Number.isFinite(at) || Math.abs(Date.now() - at) > 5 * 60_000)) return json({ error: "LOCATION_STALE" }, 400);
    const dist = anyPlace ? null : Math.round(metres(lat, lng, ctx.lat as number, ctx.lng as number));
    const radius = ctx.radius || 100;
    let reason = "";
    if (anyPlace) reason = "";
    else if (acc > 300) reason = "LOW_ACCURACY";
    else if (dist! - Math.min(acc, 50) > radius) reason = "OUTSIDE";
    const res = await rpc<{ ok: boolean; ts?: string; dup?: boolean; kind?: string; error?: string; today?: Today }>(env, "punch_record", {
      p_intent: intent,
      p_device: deviceLabel(String(req.headers.get("user-agent") || "")),
      p_uid: uid,
      p_ok: !reason,
      p_reason: reason,
      p_lat: anyPlace ? null : lat,
      p_lng: anyPlace ? null : lng,
      p_acc: anyPlace ? null : acc,
      p_dist: dist,
    });
    if (reason) return json({ error: reason, distance: dist, radius }, 403);
    if (res.error) return json({ error: res.error, win: (res as { win?: Win }).win ?? null }, 409);
    return json({ ok: true, ts: res.ts, kind: res.kind, dup: !!res.dup, distance: dist, today: res.today ?? null });
  }
  return json({ error: "not found" }, 404);
}
