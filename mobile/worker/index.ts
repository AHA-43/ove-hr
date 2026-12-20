// Cloudflare Worker for ove-hr: serves the exported web app (./dist) and sends Web Push.
//
// POST /api/push  (called only by the database trigger public.push_on_notification via pg_net)
//   headers: x-push-secret
//   body: { subs: [{ endpoint, p256dh, auth, lang }], n: { id, kind, title, body }, badge?: number }
// Each subscriber gets the notification worded in their own app language.
import { ar } from "../src/lib/i18n/ar";
import { bn } from "../src/lib/i18n/bn";
import { en, type Key } from "../src/lib/i18n/en";
import { ne } from "../src/lib/i18n/ne";
import { localizeWith, targetOf, type Tr } from "../src/lib/notifText";
import { sendPush, type SendResult, type Subscription } from "./webpush";
import { handlePunch } from "./punch";

interface Env {
  ASSETS: { fetch(req: Request): Promise<Response> };
  PUSH_HOOK_SECRET: string;
  VAPID_PRIVATE_JWK: string;
  VAPID_PUBLIC: string;
  VAPID_SUBJECT: string;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  /** Local testing only: allow any https/http endpoint. */
  PUSH_ALLOW_ANY?: string;
}

type Sub = Subscription & { lang?: string };
type Body = { subs?: Sub[]; n?: { id?: string; kind?: string; title?: string; body?: string | null }; badge?: number };

const DICTS: Record<string, Record<Key, string>> = { ar, en, bn, ne };
const trFor =
  (lang: string): Tr =>
  (key, vars) => {
    let s = DICTS[lang]?.[key] ?? en[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
    return s;
  };

// Only real push services (prevents the endpoint being used to call arbitrary URLs).
const PUSH_HOSTS = [/\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];
const allowed = (endpoint: string, env: Env) => {
  try {
    const u = new URL(endpoint);
    if (env.PUSH_ALLOW_ANY === "1") return u.protocol === "https:" || u.protocol === "http:";
    return u.protocol === "https:" && PUSH_HOSTS.some((r) => r.test(u.hostname));
  } catch {
    return false;
  }
};

function safeEqual(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}

const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json" } });

async function handlePush(req: Request, env: Env): Promise<Response> {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  if (!safeEqual(req.headers.get("x-push-secret") ?? "", env.PUSH_HOOK_SECRET ?? "")) return json({ error: "forbidden" }, 403);
  let b: Body;
  try {
    b = (await req.json()) as Body;
  } catch {
    return json({ error: "bad json" }, 400);
  }
  const n = b.n;
  const subs = (b.subs ?? []).filter((s) => s && s.endpoint && s.p256dh && s.auth && allowed(s.endpoint, env)).slice(0, 20);
  if (!n?.kind || !subs.length) return json({ sent: 0, results: [] });

  const vapid = { privateJwk: JSON.parse(env.VAPID_PRIVATE_JWK) as JsonWebKey, publicRaw: env.VAPID_PUBLIC, subject: env.VAPID_SUBJECT };
  const results: SendResult[] = await Promise.all(
    subs.map((s) => {
      const lang = s.lang && DICTS[s.lang] ? s.lang : "ar";
      const text = localizeWith(trFor(lang), { kind: n.kind ?? "", title: n.title ?? "", body: n.body ?? "" });
      const payload = {
        title: text.title,
        body: text.body,
        url: targetOf(n.kind ?? ""),
        tag: n.id ?? undefined,
        badge: typeof b.badge === "number" ? b.badge : undefined,
        lang,
        dir: lang === "ar" ? "rtl" : "ltr",
      };
      return sendPush(s, payload, vapid, { ttl: 4 * 86400, urgency: "high" });
    }),
  );

  // Subscriptions the push service says are gone (unsubscribed / expired) are removed.
  const gone = results.filter((r) => r.status === 404 || r.status === 410);
  await Promise.all(
    gone.map((r) =>
      fetch(`${env.SUPABASE_URL}/rest/v1/rpc/push_sub_gone`, {
        method: "POST",
        headers: { apikey: env.SUPABASE_ANON_KEY, "content-type": "application/json" },
        body: JSON.stringify({ p_endpoint: r.endpoint, p_secret: env.PUSH_HOOK_SECRET }),
      }).catch(() => null),
    ),
  );
  return json({ sent: results.filter((r) => r.status >= 200 && r.status < 300).length, results: results.map((r) => ({ host: new URL(r.endpoint).host, status: r.status })) });
}

async function hook(env: Env, fn: "remind_tomorrow_hook" | "remind_shift_hook" | "backup_hook" | "celebrations_hook") {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: env.SUPABASE_ANON_KEY, "content-type": "application/json" },
    body: JSON.stringify({ p_secret: env.PUSH_HOOK_SECRET }),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
}

export default {
  // "0 16 * * *" = 19:00 Riyadh: tomorrow's day off / leave + document expiry.
  // "*/5 * * * *": shifts starting soon / missing clock-in reminders (SQL remind_shift_hook).
  async scheduled(event: { cron?: string }, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }) {
    // "0 1 * * *" = every day 04:00 Riyadh: backup of all HR data (SQL backup_hook, keeps the last 30).
    // "0 3 * * *" = 06:00 Riyadh: birthdays, work anniversaries, occasions, welcomes, probation reminders.
    const fn = event.cron === "0 16 * * *" ? "remind_tomorrow_hook" : event.cron === "0 1 * * *" ? "backup_hook" : event.cron === "0 3 * * *" ? "celebrations_hook" : "remind_shift_hook";
    ctx.waitUntil(hook(env, fn));
  },
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/api/health") return json({ ok: true, service: "ove-hr", ts: new Date().toISOString() });
    if (url.pathname === "/api/push") return handlePush(req, env);
    if (url.pathname === "/api/punch" || url.pathname.startsWith("/api/punch/")) {
      try {
        return await handlePunch(req, env, url.pathname);
      } catch {
        return json({ error: "SERVER" }, 500);
      }
    }
    return env.ASSETS.fetch(req);
  },
};
