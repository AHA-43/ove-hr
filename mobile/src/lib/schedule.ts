// Port of the HR web engine's cellOf()/shiftOn() for a single employee.
// Priority (same as web): roster entry → recorded leave → weekly rest day → dated shift history → weekday override → base shift.
import { parse } from "./dates";
import type { Profile, RosterCell, Leave } from "./api";

export type Cell =
  | { t: "shift"; in: string; out: string; br: string; note: string }
  | { t: "off"; in: ""; out: ""; br: string; note: string }
  | { t: "leave"; in: ""; out: ""; br: string; note: string };

export function baseShift(p: Profile, d: string): { in: string; out: string } | null {
  let h: { from: string; in: string; out: string } | null = null;
  [...(p.hist || [])].sort((a, b) => (a.from < b.from ? -1 : 1)).forEach((x) => {
    if (x.from <= d) h = x;
  });
  let i: string | undefined;
  let o: string | undefined;
  if (h) {
    i = (h as { in: string }).in;
    o = (h as { out: string }).out;
  } else {
    const dw = p.dow?.[String(parse(d).getDay())];
    if (dw?.in && dw?.out) {
      i = dw.in;
      o = dw.out;
    } else {
      i = p.shift_in;
      o = p.shift_out;
    }
  }
  return i && o ? { in: i, out: o } : null;
}

export function cellOf(p: Profile, d: string, roster: Record<string, RosterCell>, leaves: Leave[]): Cell | null {
  const r = roster[d];
  if (r) {
    if (r.t === "shift") return { t: "shift", in: r.in || "", out: r.out || "", br: r.br || "", note: r.note || "" };
    return { t: r.t, in: "", out: "", br: r.br || "", note: r.note || "" } as Cell;
  }
  const lv = leaves.find((l) => l.from_d <= d && l.to_d >= d);
  if (lv) return { t: "leave", in: "", out: "", br: "", note: lv.type };
  if (p.rest_day !== "" && p.rest_day != null && parse(d).getDay() === +p.rest_day)
    return { t: "off", in: "", out: "", br: "", note: "راحة أسبوعية" };
  const sh = baseShift(p, d);
  if (sh) return { t: "shift", in: sh.in, out: sh.out, br: "", note: "" };
  return null;
}

/** Shift times for a day: an explicit roster shift wins, otherwise the base shift (web engine shiftOn). */
export function shiftOn(p: Profile, d: string, roster: Record<string, RosterCell>): { in: string; out: string } | null {
  const r = roster[d];
  if (r && r.t === "shift" && r.in && r.out) return { in: r.in, out: r.out };
  return baseShift(p, d);
}
