import { tr, type Key } from "./i18n";
import { supabase } from "./supabase";

export type Profile = {
  emp_id: string;
  name: string;
  position: string;
  branch: string;
  cat: string;
  shift_in: string;
  shift_out: string;
  rest_day: string;
  dow: Record<string, { in?: string; out?: string }> | null;
  hist: { from: string; in: string; out: string }[] | null;
  start_date: string;
  annual_leave: string;
  phone: string;
};
export type RosterCell = { t: "shift" | "off" | "leave"; in?: string; out?: string; br?: string; note?: string };
export type Leave = { id: string; from_d: string; to_d: string; type: string; days: number };
export type LeaveStatus = "pending" | "approved" | "rejected";
export type LeaveRequest = {
  id: string;
  type: string;
  from_d: string;
  to_d: string;
  reason: string;
  status: LeaveStatus;
  decision_note: string;
  decided_at: string | null;
  created_at: string;
};
export type AppNotification = {
  id: string;
  kind: string;
  title: string;
  body: string;
  ref: string | null;
  read_at: string | null;
  created_at: string;
};

/** Stored in the database in Arabic (a constraint on leave_requests.type); shown translated. */
export const LEAVE_TYPES = ["سنوية", "مرضية", "بدون راتب", "أخرى"] as const;
const TYPE_KEYS: Record<string, Key> = {
  "سنوية": "type.annual",
  "مرضية": "type.sick",
  "بدون راتب": "type.unpaid",
  "أخرى": "type.other",
};
export const typeLabel = (type: string) => (TYPE_KEYS[type] ? tr(TYPE_KEYS[type]) : type);

/** Turns database/network errors into a short message in the current language. */
export function friendlyError(e: unknown): string {
  const msg = String((e as { message?: string })?.message || e || "");
  if (msg.includes("NOT_LINKED")) return tr("err.not_linked");
  if (msg.includes("OVERLAP")) return tr("err.overlap");
  if (msg.includes("BAD_RANGE")) return tr("err.bad_range");
  if (msg.includes("TOO_LONG")) return tr("err.too_long");
  if (msg.includes("TOO_MANY_PENDING")) return tr("err.too_many");
  if (/could not find the function|PGRST202|42883/i.test(msg)) return tr("err.not_enabled");
  if (msg.includes("SELF_SWAP")) return tr("err.self_swap");
  if (msg.includes("BAD_COLLEAGUE")) return tr("err.bad_colleague");
  if (msg.includes("BAD_DATE")) return tr("err.bad_date");
  if (msg.includes("DUPLICATE")) return tr("err.duplicate");
  if (msg.includes("ADV_PENDING")) return tr("err.adv_pending");
  if (msg.includes("BAD_AMOUNT")) return tr("err.bad_amount");
  if (/network|fetch/i.test(msg)) return tr("err.network");
  return tr("err.unexpected");
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data as T;
}

export async function getProfile(): Promise<Profile | null> {
  const rows = await rpc<Profile[]>("my_profile");
  return rows?.[0] ?? null;
}

export async function getRoster(from: string, to: string) {
  const rows = await rpc<{ d: string; cell: RosterCell }[]>("my_roster", { p_from: from, p_to: to });
  return Object.fromEntries((rows || []).map((r) => [r.d, r.cell])) as Record<string, RosterCell>;
}

export const getLeaves = (from: string, to: string) => rpc<Leave[]>("my_leaves", { p_from: from, p_to: to });

export async function getLeaveRequests(): Promise<LeaveRequest[]> {
  const { data, error } = await supabase
    .from("leave_requests")
    .select("id,type,from_d,to_d,reason,status,decision_note,decided_at,created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data || []) as LeaveRequest[];
}

export const submitLeaveRequest = (type: string, from: string, to: string, reason: string) =>
  rpc<string>("submit_leave_request", { p_type: type, p_from: from, p_to: to, p_reason: reason });

export const cancelLeaveRequest = (id: string) => rpc<void>("cancel_leave_request", { p_id: id });

export async function getNotifications(): Promise<AppNotification[]> {
  const { data, error } = await supabase
    .from("notifications")
    .select("id,kind,title,body,ref,read_at,created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data || []) as AppNotification[];
}

export async function markAllRead() {
  const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
  if (error) throw error;
}

export const savePushToken = (token: string, platform: string) =>
  rpc<void>("register_push_token", { p_token: token, p_platform: platform });

export const removePushToken = (token: string) => supabase.from("push_tokens").delete().eq("token", token);

// ---------- Phase 2: documents, attendance, shift swaps ----------
export type Details = {
  cat: string;
  nationality: string;
  status: string;
  hc_end: string;
  iq_end: string;
  grace: number;
};
export type AttendanceRec = {
  d: string;
  punches: string[];
  man: { in?: string; out?: string } | null;
  appr: { late?: boolean; early?: boolean } | null;
};
export type Colleague = { emp_id: string; name: string; branch: string };
export type SwapRequest = {
  id: string;
  colleague_emp: string;
  d: string;
  note: string;
  status: LeaveStatus;
  decision_note: string;
  created_at: string;
};

export async function getDetails(): Promise<Details | null> {
  const rows = await rpc<Details[]>("my_details");
  return rows?.[0] ?? null;
}

export type Ids = {
  name_en: string;
  nationality: string;
  iq_no: string;
  iq_end: string;
  passport: string;
  contract_no: string;
  start_date: string;
  end_date: string;
};

/** The employee's own official numbers (iqama, passport, contract). Only they and HR can see them. */
export async function getIds(): Promise<Ids | null> {
  const rows = await rpc<Ids[]>("my_ids");
  return rows?.[0] ?? null;
}

export const getAttendance =(from: string, to: string) =>
  rpc<AttendanceRec[]>("my_attendance", { p_from: from, p_to: to });

export const getColleagues = () => rpc<Colleague[]>("my_colleagues");

export async function getSwaps(): Promise<SwapRequest[]> {
  const { data, error } = await supabase
    .from("shift_swaps")
    .select("id,colleague_emp,d,note,status,decision_note,created_at")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data || []) as SwapRequest[];
}

export const submitSwap = (colleague: string, d: string, note: string) =>
  rpc<string>("submit_shift_swap", { p_colleague: colleague, p_date: d, p_note: note });

export const cancelSwap = (id: string) => rpc<void>("cancel_shift_swap", { p_id: id });

// ---------- Policy documents (e.g. the disciplinary penalties policy) ----------
type Bi = { ar: string; en: string };
export type PolicyBody = {
  note: Bi;
  basis: Bi;
  steps: Bi[];
  codes: Record<string, Bi & { k: "warn" | "pct" | "days" | "heavy" | "fire" }>;
  plus: Record<string, Bi>;
  sections: { id: string; ar: string; en: string; items: { n: number; ar: string; en: string; p: string[]; plus?: string }[] }[];
};
export type Policy = { title: string; body: PolicyBody; updated_at: string };

/** Policy text is served only to linked employees (database function), never bundled with the app. */
export async function getPolicy(key: string): Promise<Policy | null> {
  const rows = await rpc<Policy[]>("get_policy", { p_key: key });
  return rows?.[0] ?? null;
}

/** Localises text that the database trigger stored in Arabic (title by kind, body by known patterns). */
export function localizeNotification(n: AppNotification): { title: string; body: string } {
  const titleKey = `notif.${n.kind}` as Key;
  const known = [
    "leave_approved",
    "leave_rejected",
    "schedule_published",
    "swap_approved",
    "swap_rejected",
    "swap_assigned",
    "advance_approved",
    "advance_rejected",
    "penalty",
  ].includes(n.kind);
  const title = known ? tr(titleKey) : n.title;
  const b = n.body || "";
  const D = "(\\d{4}-\\d{2}-\\d{2})";
  let m: RegExpMatchArray | null;
  if ((m = b.match(new RegExp(`^(.+?) · ${D} إلى ${D}(?: · (.+))?$`))))
    return { title, body: [tr("notif.body_leave", { type: typeLabel(m[1]), from: m[2], to: m[3] }), m[4]].filter(Boolean).join(" · ") };
  if ((m = b.match(/^سلفة ([\d.]+) ريال · (\d+) شهر(?: · (.+))?$/)))
    return { title, body: [tr("notif.body_advance", { amount: m[1], months: m[2] }), m[3]].filter(Boolean).join(" · ") };
  if ((m = b.match(new RegExp(`^جدول الأسبوع الذي يبدأ ${D}$`)))) return { title, body: tr("notif.body_schedule", { date: m[1] }) };
  if ((m = b.match(new RegExp(`^بدّلت الإدارة ورديتك مع (.*) يوم ${D}$`))))
    return { title, body: tr("notif.body_swap_assigned", { name: m[1], date: m[2] }) };
  if ((m = b.match(new RegExp(`^مع (.*) · ${D}(?: · (.+))?$`))))
    return { title, body: [tr("notif.body_swap", { name: m[1], date: m[2] }), m[3]].filter(Boolean).join(" · ") };
  return { title, body: b };
}

/** Roster/leave notes: known system notes are translated, notes typed by HR are shown as written. */
export function noteLabel(note: string): string {
  if (note === "راحة أسبوعية") return tr("cell.weekly_rest");
  return typeLabel(note);
}

/** Bengali / Nepali wording of the policy, stored as a separate row ('penalties.bn' / 'penalties.ne'). */
export type PolicyTx = {
  note: string;
  basis: string;
  steps: string[];
  codes: Record<string, string>;
  plus: Record<string, string>;
  sections: { id: string; t: string; items: { n: number; t: string }[] }[];
};

/** Returns null when the translation hasn't been published (the screen then falls back to English + Arabic). */
export async function getPolicyTx(lang: "bn" | "ne"): Promise<PolicyTx | null> {
  try {
    const p = await getPolicy(`penalties.${lang}`);
    return (p?.body as unknown as PolicyTx) ?? null;
  } catch {
    return null;
  }
}

// ---------- Salary advances (سلفة) ----------
export type AdvanceRequest = {
  id: string;
  amount: number;
  months: number;
  reason: string;
  status: LeaveStatus;
  decision_note: string;
  created_at: string;
};

export async function getAdvances(): Promise<AdvanceRequest[]> {
  const { data, error } = await supabase
    .from("advance_requests")
    .select("id,amount,months,reason,status,decision_note,created_at")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return ((data || []) as AdvanceRequest[]).map((r) => ({ ...r, amount: Number(r.amount) }));
}

export const submitAdvance = (amount: number, months: number, reason: string) =>
  rpc<string>("submit_advance_request", { p_amount: amount, p_months: months, p_reason: reason });

export const cancelAdvance = (id: string) => rpc<void>("cancel_advance_request", { p_id: id });

/** Amount in riyals, without trailing ".00". */
export const sar = (n: number) => (Math.round(n * 100) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });

// ---------- Branch manager view (read-only; only for employees HR marked as branch managers) ----------
export type TeamMember = Profile & { emp_id: string; nationality?: string; iq_end?: string; hc_end?: string };

export async function isBranchManager(): Promise<boolean> {
  try {
    return !!(await rpc<boolean>("is_branch_manager"));
  } catch {
    return false;
  }
}

export async function getTeamWeek(from: string, to: string) {
  const [team, roster, leaves, att] = await Promise.all([
    rpc<TeamMember[]>("mgr_team"),
    rpc<{ emp_id: string; d: string; cell: RosterCell }[]>("mgr_roster", { p_from: from, p_to: to }),
    rpc<(Leave & { emp_id: string })[]>("mgr_leaves", { p_from: from, p_to: to }),
    rpc<{ emp_id: string; d: string; punches: string[] }[]>("mgr_attendance", { p_from: from, p_to: to }),
  ]);
  const rosterBy: Record<string, Record<string, RosterCell>> = {};
  for (const r of roster || []) (rosterBy[r.emp_id] ??= {})[r.d] = r.cell;
  const leavesBy: Record<string, Leave[]> = {};
  for (const l of leaves || []) (leavesBy[l.emp_id] ??= []).push(l);
  const punchBy: Record<string, string[]> = {};
  for (const a of att || []) punchBy[`${a.emp_id}|${a.d}`] = [...(a.punches || [])].sort();
  return { team: team || [], rosterBy, leavesBy, punchBy };
}
