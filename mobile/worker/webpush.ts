// Web Push for Cloudflare Workers using only WebCrypto:
//  - payload encryption: RFC 8291 (Message Encryption for Web Push) with RFC 8188 aes128gcm
//  - sender authentication: RFC 8292 (VAPID, ES256 JWT)

const enc = new TextEncoder();
type Bytes = Uint8Array<ArrayBuffer>;
const utf8 = (x: string): Bytes => new Uint8Array(enc.encode(x));

export function b64uDecode(s: string): Bytes {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
export function b64uEncode(a: ArrayBuffer | Uint8Array): string {
  const u = a instanceof Uint8Array ? a : new Uint8Array(a);
  let s = "";
  for (const x of u) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function concat(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
async function hmac(key: Bytes, data: Bytes): Promise<Bytes> {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, data));
}

export type Subscription = { endpoint: string; p256dh: string; auth: string };

/**
 * Encrypts one push message (single record, so rs only needs to exceed the record length).
 * `salt` and `serverKeys` are injectable for the RFC 8291 test vector; production uses fresh random ones.
 */
export async function encryptPayload(
  sub: Pick<Subscription, "p256dh" | "auth">,
  plaintext: Uint8Array,
  opts: { salt?: Bytes; serverKeys?: CryptoKeyPair; rs?: number } = {},
): Promise<Bytes> {
  const uaPublic = b64uDecode(sub.p256dh);
  const authSecret = b64uDecode(sub.auth);
  const salt = opts.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const keys =
    opts.serverKeys ??
    ((await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair);
  const asPublic = new Uint8Array((await crypto.subtle.exportKey("raw", keys.publicKey)) as ArrayBuffer);
  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, keys.privateKey, 256));

  // RFC 8291 §3.4: IKM = HKDF(auth_secret, ecdh_secret, "WebPush: info" || 0x00 || ua_public || as_public, 32)
  const prkKey = await hmac(authSecret, ecdhSecret);
  const ikm = await hmac(prkKey, concat(utf8("WebPush: info\0"), uaPublic, asPublic, new Uint8Array([1])));
  // RFC 8188 §2.2: CEK and NONCE from HKDF(salt, IKM)
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(utf8("Content-Encoding: aes128gcm\0"), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, concat(utf8("Content-Encoding: nonce\0"), new Uint8Array([1])))).slice(0, 12);

  const record = concat(plaintext, new Uint8Array([2])); // 0x02 = padding delimiter of the last record
  const aes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, record));

  const rs = opts.rs ?? 4096;
  const header = new Uint8Array(16 + 4 + 1 + asPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, rs);
  header[20] = asPublic.length;
  header.set(asPublic, 21);
  return concat(header, cipher);
}

/** VAPID JWT (ES256): WebCrypto's ECDSA signature is already the raw r||s form JWS expects. */
export async function vapidAuth(endpoint: string, privateJwk: JsonWebKey, publicRaw: string, subject: string): Promise<string> {
  const header = b64uEncode(utf8(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64uEncode(
    utf8(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })),
  );
  const key = await crypto.subtle.importKey("jwk", privateJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, utf8(`${header}.${claims}`));
  return `vapid t=${header}.${claims}.${b64uEncode(sig)}, k=${publicRaw}`;
}

export type SendResult = { endpoint: string; status: number };

export async function sendPush(
  sub: Subscription,
  payload: object,
  vapid: { privateJwk: JsonWebKey; publicRaw: string; subject: string },
  opts: { ttl?: number; urgency?: "very-low" | "low" | "normal" | "high"; topic?: string } = {},
): Promise<SendResult> {
  const body = await encryptPayload(sub, utf8(JSON.stringify(payload)));
  const headers: Record<string, string> = {
    Authorization: await vapidAuth(sub.endpoint, vapid.privateJwk, vapid.publicRaw, vapid.subject),
    "Content-Encoding": "aes128gcm",
    "Content-Type": "application/octet-stream",
    TTL: String(opts.ttl ?? 86400),
    Urgency: opts.urgency ?? "high",
  };
  if (opts.topic) headers.Topic = opts.topic;
  try {
    const r = await fetch(sub.endpoint, { method: "POST", headers, body });
    return { endpoint: sub.endpoint, status: r.status };
  } catch {
    return { endpoint: sub.endpoint, status: 0 };
  }
}
