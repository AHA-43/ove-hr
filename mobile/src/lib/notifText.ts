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
  "رخصة العمل": "doc.work_permit",
  "الهوية الوطنية": "doc.national_id",
  "مستند": "doc.other",
  "خطاب": "doc.letter",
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
  "perm_approved",
  "perm_rejected",
  "letter_ready",
  "letter_rejected",
  "reminder_off",
  "reminder_leave",
  "reminder_shift",
  "doc_expiry",
  "absent_nudge",
  "contract_new",
  "reminder_out",
  "other_approved",
  "other_rejected",
  "punch_req_approved",
  "punch_req_rejected",
  "birthday",
  "anniversary",
  "occasion",
  "kudos",
  "welcome",
  "objection_accepted",
  "objection_rejected",
  "iban_approved",
  "iban_rejected",
  "late_warning",
] as const;

/** Dates never break across lines (non-breaking hyphens inside YYYY-MM-DD). */
const keepDates = (s: string) => s.replace(/(\d{4})-(\d{2})-(\d{2})/g, "$1\u2011$2\u2011$3");

export function localizeWith(t: Tr, n: NotificationLike): { title: string; body: string } {
  const r = localizeRaw(t, n);
  return { title: r.title, body: keepDates(r.body) };
}

function localizeRaw(t: Tr, n: NotificationLike): { title: string; body: string } {
  const known = (KNOWN_KINDS as readonly string[]).includes(n.kind);
  const title = known ? t(`notif.${n.kind}` as Key) : n.title;
  const b = n.body || "";
  const D = "(\\d{4}-\\d{2}-\\d{2})";
  const join = (...p: (string | undefined)[]) => p.filter(Boolean).join(" · ");
  let m: RegExpMatchArray | null;
  if (n.kind === "test") return { title, body: t("notif.body_test") };
  if (n.kind === "birthday") return { title, body: t("notif.body_birthday", { name: b }) };
  if (n.kind === "late_warning") return { title, body: t("notif.body_late_warning", { n: b }) };
  if (n.kind === "welcome") return { title, body: t("notif.body_welcome", { name: b }) };
  if (n.kind === "anniversary") {
    const [name = "", y = "1"] = b.split("|");
    return { title, body: t("notif.body_anniversary", { name, years: +y === 1 ? t("notif.years_1") : t("notif.years_n", { n: y }) }) };
  }
  if (n.kind === "occasion") {
    const k = `notif.occ_${b}` as Key;
    return { title: n.title && n.title !== "مناسبة" ? n.title : t("notif.occasion"), body: ["national", "founding", "ramadan", "eid_fitr", "eid_adha"].includes(b) ? t(k) : b };
  }
  if (n.kind === "kudos") {
    const i = b.indexOf("|");
    const from = i < 0 ? "" : b.slice(0, i);
    const raw = i < 0 ? b : b.slice(i + 1);
    const msg = /^k[123]$/.test(raw) ? t(`notif.${raw}` as Key) : raw;
    return { title, body: t("notif.body_kudos", { from: from === "الإدارة" ? t("notif.from_hr") : from, msg }) };
  }
  if ((m = b.match(/^انتهى دوامك الساعة (\d{1,2}:\d{2})$/))) return { title, body: t("notif.body_out", { t: m[1] ?? "" }) };
  if (n.kind.startsWith("punch_req_") && (m = b.match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})(?: · (.+))?$/)))
    return { title, body: join(t("notif.body_punch_req", { date: m[1] ?? "", t: m[2] ?? "" }), m[3]) };
  if ((m = b.match(/^بدأ دوامك الساعة (\d{1,2}:\d{2})\./))) return { title, body: t("notif.body_absent", { t: m[1] ?? "" }) };
  if ((m = b.match(/^الساعة (\d{1,2}:\d{2})(?: · (.+))?$/))) return { title, body: join(t("notif.body_shift", { t: m[1] ?? "" }), m[2]) };
  if ((m = b.match(new RegExp(`^(الإقامة|الشهادة الصحية|رخصة العمل|العقد|الهوية الوطنية) · ينتهي ${D} · (\\d+) يوم$`))))
    return { title, body: t("notif.body_doc_exp", { doc: t(DOC_KEYS[m[1] ?? ""] ?? "doc.other"), date: m[2] ?? "", n: m[3] ?? "" }) };
  if ((m = b.match(new RegExp(`^يوم راحة ${D}$`)))) return { title, body: t("notif.body_off", { date: m[1] ?? "" }) };
  if ((m = b.match(new RegExp(`^(تأخير|خروج مبكر) · ${D} · (\\d+) د(?: · (.+))?$`))))
    return {
      title,
      body: join(t("notif.body_perm", { kind: t(m[1] === "تأخير" ? "perm.late" : "perm.early"), date: m[2] ?? "", n: m[3] ?? "" }), m[4]),
    };
  if ((m = b.match(/^(تعريف بالراتب|تعريف بالعمل)(?: · (.+))?$/)))
    return { title, body: join(t(m[1] === "تعريف بالراتب" ? "letter.salary" : "letter.employment"), m[2]) };
  if ((m = b.match(new RegExp(`^(.+?) · ${D} إلى ${D}(?: · (.+))?$`))))
    return { title, body: join(t("notif.body_leave", { type: typeLabelWith(t, m[1] ?? ""), from: m[2] ?? "", to: m[3] ?? "" }), m[4]) };
  if ((m = b.match(/^سلفة ([\d.]+) ريال · (\d+) شهر(?: · (.+))?$/)))
    return { title, body: join(t("notif.body_advance", { amount: m[1] ?? "", months: m[2] ?? "" }), m[3]) };
  if ((m = b.match(new RegExp(`^جدول الأسبوع الذي يبدأ ${D}$`)))) return { title, body: t("notif.body_schedule", { date: m[1] ?? "" }) };
  if ((m = b.match(new RegExp(`^بدّلت الإدارة (?:ورديتك|دوامك) مع (.*) يوم ${D}$`))))
    return { title, body: t("notif.body_swap_assigned", { name: m[1] ?? "", date: m[2] ?? "" }) };
  if ((m = b.match(new RegExp(`^مع (.*) · ${D}(?: · (.+))?$`))))
    return { title, body: join(t("notif.body_swap", { name: m[1] ?? "", date: m[2] ?? "" }), m[3]) };
  if ((m = b.match(/^شهر (\d{4}-\d{2}) · الصافي ([\d.,]+) ريال$/)))
    return { title, body: t("notif.body_payslip", { month: m[1] ?? "", net: m[2] ?? "" }) };
  if ((m = b.match(/^(الشهادة الصحية|الإقامة|جواز السفر|العقد|خطاب|مستند)(?: · (.+))?$/)))
    return { title, body: join(t(DOC_KEYS[m[1] ?? ""] ?? "doc.other"), m[2]) };
  return { title, body: b };
}

/** Where tapping a notification should take the employee. */
export function targetOf(kind: string): string {
  if (kind === "reminder_out") return "/";
  if (kind === "schedule_published" || kind.startsWith("swap_") || kind.startsWith("reminder_")) return "/schedule";
  if (kind === "contract_new" || kind === "contract_signed") return "/contracts";
  if (kind.startsWith("punch_req_")) return "/punch-request";
  if (kind.startsWith("other_")) return "/leave";
  // Owner alerts open the admin site's matching page (the owner subscribes from the admin site).
  if (kind === "owner_req") return "/inbox";
  if (kind === "absent_owner" || kind === "owner_daily") return "/insights";
  if (kind === "letter_ready") return "/documents";
  if (kind === "penalty" || kind.startsWith("objection_")) return "/my-penalties";
  if (kind.startsWith("iban_")) return "/iban";
  if (kind === "late_warning") return "/attendance";
  if (kind === "payslip") return "/payslips";
  if (kind.startsWith("doc_")) return "/documents";
  if (kind === "announcement") return "/announcements";
  if (kind.startsWith("absent")) return "/";
  if (kind === "birthday" || kind === "anniversary" || kind === "occasion" || kind === "kudos" || kind === "welcome") return "/";
  if (kind === "owner_probation") return "/employees";
  if (kind.startsWith("leave_") || kind.startsWith("advance_") || kind.startsWith("perm_") || kind.startsWith("letter_")) return "/leave";
  return "/notifications";
}
