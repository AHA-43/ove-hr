// Dates are plain 'YYYY-MM-DD' strings, same as the HR web system.
import { getLang, tr, type Lang } from "./i18n";

const NAMES: Record<Lang, { days: string[]; short: string[]; months: string[] }> = {
  ar: {
    days: ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"],
    short: ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"],
    months: ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"],
  },
  en: {
    days: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
    short: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    months: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  },
  bn: {
    days: ["রবিবার", "সোমবার", "মঙ্গলবার", "বুধবার", "বৃহস্পতিবার", "শুক্রবার", "শনিবার"],
    short: ["রবি", "সোম", "মঙ্গল", "বুধ", "বৃহঃ", "শুক্র", "শনি"],
    months: ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"],
  },
  ne: {
    days: ["आइतबार", "सोमबार", "मङ्गलबार", "बुधबार", "बिहीबार", "शुक्रबार", "शनिबार"],
    short: ["आइत", "सोम", "मङ्गल", "बुध", "बिही", "शुक्र", "शनि"],
    months: ["जनवरी", "फेब्रुअरी", "मार्च", "अप्रिल", "मे", "जुन", "जुलाई", "अगस्ट", "सेप्टेम्बर", "अक्टोबर", "नोभेम्बर", "डिसेम्बर"],
  },
};
const names = () => NAMES[getLang()];
export const dayNames = () => names().days;
export const dayShortNames = () => names().short;

const p2 = (n: number) => String(n).padStart(2, "0");
export const iso = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const parse = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const today = () => iso(new Date());
export const addDays = (s: string, n: number) => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};
export const diffDays = (a: string, b: string) => Math.round((parse(a).getTime() - parse(b).getTime()) / 864e5);
export const weekStart = (s: string) => addDays(s, -parse(s).getDay()); // weeks start Sunday, like the web system
export const weekDays = (ws: string) => Array.from({ length: 7 }, (_, i) => addDays(ws, i));
export const monthDays = (s: string) => {
  const d = parse(s);
  const n = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return Array.from({ length: n }, (_, i) => `${s.slice(0, 7)}-${p2(i + 1)}`);
};
export const addMonths = (s: string, n: number) => {
  const d = parse(s);
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  return iso(d);
};
export const dayName = (s: string) => names().days[parse(s).getDay()];
export const monthTitle = (s: string) => `${names().months[parse(s).getMonth()]} ${parse(s).getFullYear()}`;
export const shortDate = (s: string) => `${parse(s).getDate()} ${names().months[parse(s).getMonth()]}`;
export const longDate = (s: string) => `${dayName(s)} ${shortDate(s)}`;

/** '14:30' → '2:30 PM' (م/ص in Arabic). */
export function t12(t?: string) {
  if (!t) return "";
  let h = +t.slice(0, 2);
  const m = t.slice(3, 5);
  const x = getLang() === "ar" ? (h >= 12 ? "م" : "ص") : h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}${m && m !== "00" ? ":" + m : ""} ${x}`;
}

export function timeAgo(isoTs: string) {
  const s = Math.max(0, (Date.now() - new Date(isoTs).getTime()) / 1000);
  if (s < 60) return tr("ago.now");
  if (s < 3600) return tr("ago.min", { n: Math.floor(s / 60) });
  if (s < 86400) return tr("ago.hour", { n: Math.floor(s / 3600) });
  const d = Math.floor(s / 86400);
  return d === 1 ? tr("ago.yesterday") : tr("ago.day", { n: d });
}

/** '3 days' / '1 day' in the current language. */
export const daysLabel = (n: number) => tr(n === 1 ? "unit.day_one" : "unit.day_many", { n });

const HIJRI_LOCALE: Record<Lang, string> = {
  ar: "ar-SA-u-ca-islamic-umalqura-nu-latn",
  en: "en-u-ca-islamic-umalqura",
  bn: "bn-u-ca-islamic-umalqura-nu-latn",
  ne: "ne-u-ca-islamic-umalqura-nu-latn",
};
/** Umm al-Qura (Saudi) Hijri date, e.g. '3 جمادى الأولى 1448 هـ'. Empty where Intl lacks the calendar. */
export function hijriDate(s: string) {
  try {
    const f = new Intl.DateTimeFormat(HIJRI_LOCALE[getLang()], { day: "numeric", month: "long", year: "numeric" });
    if (!f.resolvedOptions().calendar.startsWith("islamic")) return "";
    const d = new Date(`${s}T12:00:00`);
    if (getLang() === "ar" || getLang() === "en") return f.format(d);
    // Bengali / Nepali era names read oddly; keep day, month and year only.
    return f
      .formatToParts(d)
      .filter((p) => p.type !== "era")
      .map((p) => p.value)
      .join("")
      .replace(/[\s,]+$/, "");
  } catch {
    return "";
  }
}
