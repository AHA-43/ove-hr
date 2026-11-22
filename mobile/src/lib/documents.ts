// Document expiry rules, same as the HR web engine (needsHC / needsIQ / dstat).
import type { Details } from "./api";
import { diffDays, today } from "./dates";
import { colors } from "./theme";

export type DocLevel = "expired" | "soon" | "warn" | "ok" | "missing";
export type DocStatus = { label: string; text: string; level: DocLevel; days: number | null };

/** Health certificate is required for active branch staff. */
export const needsHC = (d: Details) => d.status !== "inactive" && d.cat === "موظف فرع";
/** Iqama tracking applies to active non-Saudi branch staff. */
export const needsIQ = (d: Details) => d.status !== "inactive" && d.cat === "موظف فرع" && d.nationality !== "سعودي";

function status(label: string, end: string): DocStatus {
  if (!end) return { label, text: "لم يُدخل تاريخ الانتهاء", level: "missing", days: null };
  const days = diffDays(end, today());
  if (days < 0) return { label, text: `منتهية منذ ${-days} يوم`, level: "expired", days };
  if (days <= 30) return { label, text: `تنتهي بعد ${days} يوم`, level: "soon", days };
  if (days <= 60) return { label, text: `تنتهي بعد ${days} يوم`, level: "warn", days };
  return { label, text: `سارية (${days} يوم)`, level: "ok", days };
}

/** The employee's tracked documents with their status. */
export function documentsOf(d: Details | null): DocStatus[] {
  if (!d) return [];
  const out: DocStatus[] = [];
  if (needsHC(d)) out.push(status("الشهادة الصحية", d.hc_end));
  if (needsIQ(d)) out.push(status("الإقامة", d.iq_end));
  return out;
}

/** Documents that need attention now: expired, within 60 days, or missing a date. */
export const alertsOf = (d: Details | null) => documentsOf(d).filter((x) => x.level !== "ok");

export function toneOf(level: DocLevel) {
  if (level === "expired") return { fg: colors.danger, bg: colors.dangerBg };
  if (level === "soon" || level === "missing") return { fg: colors.warning, bg: colors.warningBg };
  if (level === "warn") return { fg: colors.warning, bg: colors.warningBg };
  return { fg: colors.success, bg: colors.successBg };
}
