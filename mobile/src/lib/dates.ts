// Dates are plain 'YYYY-MM-DD' strings, same as the HR web system.
export const DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
export const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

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
export const dayName = (s: string) => DAYS[parse(s).getDay()];
export const monthTitle = (s: string) => `${MONTHS[parse(s).getMonth()]} ${parse(s).getFullYear()}`;
export const shortDate = (s: string) => `${parse(s).getDate()} ${MONTHS[parse(s).getMonth()]}`;
export const longDate = (s: string) => `${dayName(s)} ${shortDate(s)}`;

/** '14:30' → '2:30 م' (same format as the web system). */
export function t12(t?: string) {
  if (!t) return "";
  let h = +t.slice(0, 2);
  const m = t.slice(3, 5);
  const x = h >= 12 ? "م" : "ص";
  h = h % 12 || 12;
  return `${h}${m && m !== "00" ? ":" + m : ""} ${x}`;
}

export function timeAgo(isoTs: string) {
  const s = Math.max(0, (Date.now() - new Date(isoTs).getTime()) / 1000);
  if (s < 60) return "الآن";
  if (s < 3600) return `قبل ${Math.floor(s / 60)} دقيقة`;
  if (s < 86400) return `قبل ${Math.floor(s / 3600)} ساعة`;
  const d = Math.floor(s / 86400);
  return d === 1 ? "أمس" : `قبل ${d} يوم`;
}
