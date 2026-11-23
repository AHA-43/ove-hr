// Pure notification wording, shared by the app and the push worker (worker/index.ts).
// Notifications are stored in Arabic by database triggers; known kinds are re-worded in the reader's language.
// Keep this file free of React Native imports: the Cloudflare Worker bundles it too.
import type { Key } from "./i18n/en";

export type Tr = (key: Key, vars?: Record<string, string | number>) => string;
export type NotificationLike = { kind: string; title: string; body: string | null };

const TYPE_KEYS: Record<string, Key> = {
  "سنوية": "type.annual",
  "مرضية": "type.sick",
  "بدون راتب": "type.unpaid",
  "أخرى": "type.other",
};
export const typeLabelWith = (t: Tr, type: string) => (TYPE_KEYS[type] ? t(TYPE_KEYS[type]) : type);

const DOC_KEYS: Record<string, Key> = {
  "الشهادة الصحية": "doc.health",
  "الإقامة": "doc.iqama",
  "جواز السفر": "doc.passport",
  "العقد": "doc.contract",
  "مستند": "doc.other",
};

/** Kinds whose title comes from the dictionary; anything else (e.g. announcements) keeps the stored title. */
export const KNOWN_KINDS = [
  "leave_approved",
  "leave_rejected",
  "schedule_published",
  "swap_approved",
  "swap_rejected",
  "swap_assigned",
  "advance_approved",
  "advance_rejected",
  "penalty",
  "payslip",
  "doc_approved",
  "doc_rejected",
  "test",
] as const;

export function localizeWith(t: Tr, n: NotificationLike): { title: string; body: string } {
  const known = (KNOWN_KINDS as readonly string[]).includes(n.kind);
  const title = known ? t(`notif.${n.kind}` as Key) : n.title;
  const b = n.body || "";
  const D = "(\\d{4}-\\d{2}-\\d{2})";
  const join = (...p: (string | undefined)[]) => p.filter(Boolean).join(" · ");
  let m: RegExpMatchArray | null;
  if (n.kind === "test") return { title, body: t("notif.body_test") };
  if ((m = b.match(new RegExp(`^(.+?) · ${D} إلى ${D}(?: · (.+))?$`))))
    return { title, body: join(t("notif.body_leave", { type: typeLabelWith(t, m[1] ?? ""), from: m[2] ?? "", to: m[3] ?? "" }), m[4]) };
  if ((m = b.match(/^سلفة ([\d.]+) ريال · (\d+) شهر(?: · (.+))?$/)))
    return { title, body: join(t("notif.body_advance", { amount: m[1] ?? "", months: m[2] ?? "" }), m[3]) };
  if ((m = b.match(new RegExp(`^جدول الأسبوع الذي يبدأ ${D}$`)))) return { title, body: t("notif.body_schedule", { date: m[1] ?? "" }) };
  if ((m = b.match(new RegExp(`^بدّلت الإدارة ورديتك مع (.*) يوم ${D}$`))))
    return { title, body: t("notif.body_swap_assigned", { name: m[1] ?? "", date: m[2] ?? "" }) };
  if ((m = b.match(new RegExp(`^مع (.*) · ${D}(?: · (.+))?$`))))
    return { title, body: join(t("notif.body_swap", { name: m[1] ?? "", date: m[2] ?? "" }), m[3]) };
  if ((m = b.match(/^شهر (\d{4}-\d{2}) · الصافي ([\d.,]+) ريال$/)))
    return { title, body: t("notif.body_payslip", { month: m[1] ?? "", net: m[2] ?? "" }) };
  if ((m = b.match(/^(الشهادة الصحية|الإقامة|جواز السفر|العقد|مستند)(?: · (.+))?$/)))
    return { title, body: join(t(DOC_KEYS[m[1] ?? ""] ?? "doc.other"), m[2]) };
  return { title, body: b };
}

/** Where tapping a notification should take the employee. */
export function targetOf(kind: string): string {
  if (kind === "schedule_published" || kind.startsWith("swap_")) return "/schedule";
  if (kind === "penalty") return "/penalties";
  if (kind === "payslip") return "/payslips";
  if (kind.startsWith("doc_")) return "/documents";
  if (kind === "announcement") return "/";
  if (kind.startsWith("leave_") || kind.startsWith("advance_")) return "/leave";
  return "/notifications";
}
