// Simplified port of the HR web engine's analyze() for one employee's own day.
// Same rules for: shift window, in/out detection around the shift midpoint, lateness
// (grace applies to entry only), early leave, presence and documented break.
import type { AttendanceRec, Profile, RosterCell } from "./api";
import { getLang, tr } from "./i18n";
import { parse } from "./dates";
import { shiftOn } from "./schedule";

export type FlagKey =
  | "att.flag_no_shift"
  | "att.flag_missing_out"
  | "att.flag_missing_in"
  | "att.flag_early_ok"
  | "att.flag_late_ok";

export type DayAttendance = {
  d: string;
  shift: { in: string; out: string } | null;
  inT: Date | null;
  outT: Date | null;
  late: number; // minutes after shift start
  over: number; // lateness beyond the grace period
  early: number; // minutes left before shift end
  work: number; // minutes worked (minus a documented break)
  flags: FlagKey[];
  manual: boolean;
};

const mins = (t: string) => {
  const [h, m] = t.split(":");
  return +h * 60 + (+m || 0);
};

function shiftTimes(d: string, sh: { in: string; out: string }) {
  const S0 = parse(d);
  S0.setHours(0, mins(sh.in), 0, 0);
  const E0 = parse(d);
  E0.setHours(0, mins(sh.out), 0, 0);
  if (mins(sh.out) <= mins(sh.in)) E0.setDate(E0.getDate() + 1); // overnight shift
  return { S0, E0 };
}

export function analyzeDay(
  p: Profile,
  rec: AttendanceRec,
  roster: Record<string, RosterCell>,
  grace: number,
): DayAttendance {
  const sh = shiftOn(p, rec.d, roster);
  const r: DayAttendance = {
    d: rec.d,
    shift: sh,
    inT: null,
    outT: null,
    late: 0,
    over: 0,
    early: 0,
    work: 0,
    flags: [],
    manual: !!rec.man,
  };
  if (!sh) {
    r.flags.push("att.flag_no_shift");
    return r;
  }
  const { S0, E0 } = shiftTimes(rec.d, sh);
  const mid = new Date((+S0 + +E0) / 2);
  const P = [...(rec.punches || [])].sort().map((s) => new Date(s));
  let brMin = 0;

  if (rec.man) {
    r.inT = rec.man.in ? new Date(rec.man.in) : null;
    r.outT = rec.man.out ? new Date(rec.man.out) : null;
  } else if (P.length === 1) {
    if (P[0] < mid) {
      r.inT = P[0];
      r.flags.push("att.flag_missing_out");
    } else {
      r.outT = P[0];
      r.flags.push("att.flag_missing_in");
    }
  } else if (P.length >= 2) {
    const first = P[0];
    const last = P[P.length - 1];
    if (first < mid) r.inT = first;
    else r.flags.push("att.flag_missing_in");
    if (last >= mid) r.outT = last;
    else r.flags.push("att.flag_missing_out");
    const middle = P.slice(1, -1);
    if (r.inT && r.outT && middle.length === 2) {
      const bm = Math.round((+middle[1] - +middle[0]) / 6e4);
      if (bm >= 5 && bm <= 120) brMin = bm;
    }
  }

  if (r.inT) {
    r.late = Math.max(0, Math.round((+r.inT - +S0) / 6e4));
    r.over = Math.max(0, r.late - grace);
  }
  if (r.outT) r.early = Math.max(0, Math.round((+E0 - +r.outT) / 6e4));
  if (r.inT && r.outT) r.work = Math.round((+r.outT - +r.inT) / 6e4) - brMin;
  if (r.early > 0 && rec.appr?.early) r.flags.push("att.flag_early_ok");
  if (r.over > 0 && rec.appr?.late) r.flags.push("att.flag_late_ok");
  return r;
}

export const fmtMins = (m: number) => {
  const h = Math.floor(m / 60);
  const mm = m % 60;
  if (!h) return tr("unit.min", { n: mm });
  return mm ? tr("unit.hour_min", { h, m: mm }) : tr("unit.hour", { n: h });
};

export const hhmm = (d: Date | null) => {
  if (!d) return "—";
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, "0");
  const x = getLang() === "ar" ? (h >= 12 ? "م" : "ص") : h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${m} ${x}`;
};
