import { tr, type Key } from "./i18n";
import { localizeWith, typeLabelWith } from "./notifText";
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
  mgr_at?: string | null;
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
export const typeLabel = (type: string) => typeLabelWith(tr, type);

/** Turns database/network errors into a short message in the current language. */
export function friendlyError(e: unknown): string {
  const msg = String((e as { message?: string })?.message || e || "");
  if (msg.includes("NOT_LINKED")) return tr("err.not_linked");
  if (msg.includes("OVERLAP")) return tr("err.overlap");
  if (msg.includes("BAD_RANGE")) return tr("err.bad_range");
  if (msg.includes("TOO_LONG")) return tr("err.too_long");
  if (msg.includes("PERMISSION_LIMIT")) return tr("err.perm_limit");
  if (msg.includes("BAD_IBAN")) return tr("err.bad_iban");
  if (msg.includes("TOO_LATE")) return tr("err.too_late");
  if (msg.includes("TOO_MANY_PENDING")) return tr("err.too_many");
  if (/could not find the function|PGRST202|42883/i.test(msg)) return tr("err.not_enabled");
  if (msg.includes("SELF_SWAP")) return tr("err.self_swap");
  if (msg.includes("BAD_COLLEAGUE")) return tr("err.bad_colleague");
  if (msg.includes("BAD_DATE")) return tr("err.bad_date");
  if (msg.includes("DUPLICATE")) return tr("err.duplicate");
  if (msg.includes("ADV_PENDING")) return tr("err.adv_pending");
  if (msg.includes("BAD_AMOUNT")) return tr("err.bad_amount");
  if (msg.includes("RATE_LIMIT")) return tr("err.rate_limit");
  if (msg.includes("NOT_MANAGER")) return tr("err.not_manager");
  if (/\bREASON\b/.test(msg)) return tr("pr.err_reason");
  if (/maximum allowed size|too large|413/i.test(msg)) return tr("docs.err_big");
  if (/mime type|not supported/i.test(msg)) return tr("docs.err_type");
  if (/network|fetch/i.test(msg)) return tr("err.network");
  return tr("err.unexpected");
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  return withOffline(fn + JSON.stringify(args ?? {}), async () => {
    const { data, error } = await supabase.rpc(fn, args);
    if (error) throw error;
    return data as T;
  });
}

import { withOffline } from "./offline";

export async function getProfile(): Promise<Profile | null> {
  const rows = await rpc<Profile[]>("my_profile");
  return rows?.[0] ?? null;
}

export async function getRoster(from: string, to: string) {
  const rows = await rpc<{ d: string; cell: RosterCell }[]>("my_roster", { p_from: from, p_to: to });
  return Object.fromEntries((rows || []).map((r) => [r.d, r.cell])) as Record<string, RosterCell>;
}

export const getLeaves = (from: string, to: string) => rpc<Leave[]>("my_leaves", { p_from: from, p_to: to });

export const getLeaveRequests = () => withOffline("getLeaveRequests", getLeaveRequestsRaw);
async function getLeaveRequestsRaw(): Promise<LeaveRequest[]> {
  const { data, error } = await supabase
    .from("leave_requests")
    .select("id,type,from_d,to_d,reason,status,decision_note,decided_at,created_at,mgr_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data || []) as LeaveRequest[];
}

export const submitLeaveRequest = (type: string, from: string, to: string, reason: string) =>
  rpc<string>("submit_leave_request", { p_type: type, p_from: from, p_to: to, p_reason: reason });

export const cancelLeaveRequest = (id: string) => rpc<void>("cancel_leave_request", { p_id: id });

export const getNotifications = () => withOffline("getNotifications", getNotificationsRaw);
async function getNotificationsRaw(): Promise<AppNotification[]> {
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
  mgr_at?: string | null;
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

export const getSwaps = () => withOffline("getSwaps", getSwapsRaw);
async function getSwapsRaw(): Promise<SwapRequest[]> {
  const { data, error } = await supabase
    .from("shift_swaps")
    .select("id,colleague_emp,d,note,status,decision_note,created_at,mgr_at")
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
  return localizeWith(tr, n);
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
  decided_at?: string | null;
  created_at: string;
};

export const getAdvances = () => withOffline("getAdvances", getAdvancesRaw);
async function getAdvancesRaw(): Promise<AdvanceRequest[]> {
  const { data, error } = await supabase
    .from("advance_requests")
    .select("id,amount,months,reason,status,decision_note,decided_at,created_at")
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

// ---------- Leave balance (014) ----------
export type LeaveBalance = {
  since: string | null;
  opening: number | null;
  base_rate: number;
  rate: number;
  accrued: number | null;
  used: number | null;
  pending: number;
  balance: number | null;
  service_years: number | null;
};
const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
export async function getLeaveBalance(): Promise<LeaveBalance | null> {
  const rows = await rpc<Record<string, unknown>[]>("my_leave_balance");
  const r = rows?.[0];
  if (!r) return null;
  return {
    since: (r.since as string) ?? null,
    opening: num(r.opening),
    base_rate: Number(r.base_rate ?? 21),
    rate: Number(r.rate ?? 21),
    accrued: num(r.accrued),
    used: num(r.used),
    pending: Number(r.pending ?? 0),
    balance: num(r.balance),
    service_years: num(r.service_years),
  };
}

// ---------- Payslips (015) ----------
export type Payslip = {
  month: string;
  paid_at: string;
  basic: number;
  housing: number;
  transport: number;
  other_allow: number;
  gross: number;
  absence_days: number;
  absence_ded: number;
  advance: number;
  penalties: number;
  gosi: number; // social insurance (details.gosi)
  other_ded: number; // other deductions: imported from Foodics (details.ded) + manual (details.other_ded)
  adjusted: boolean; // owner edited this slip by hand
  note: string; // owner's reason, if any
  net: number;
};
export async function getPayslips(): Promise<Payslip[]> {
  const rows = await rpc<Record<string, unknown>[]>("my_payslips");
  return (rows || []).map((r) => ({
    month: String(r.month),
    paid_at: String(r.paid_at),
    basic: Number(r.basic),
    housing: Number(r.housing),
    transport: Number(r.transport),
    other_allow: Number(r.other_allow),
    gross: Number(r.gross),
    absence_days: Number(r.absence_days),
    absence_ded: Number(r.absence_ded),
    advance: Number(r.advance),
    penalties: Number(r.penalties),
    gosi: Number((r.details as { gosi?: number } | null)?.gosi ?? 0),
    other_ded:
      Number((r.details as { ded?: number } | null)?.ded ?? 0) + Number((r.details as { other_ded?: number } | null)?.other_ded ?? 0),
    adjusted: !!(r.details as { adjusted?: boolean } | null)?.adjusted,
    note: String((r.details as { note?: string } | null)?.note ?? ""),
    net: Number(r.net),
  }));
}

// ---------- Own branch location (035) ----------
export type BranchGeo = { branch: string; lat: number; lng: number };
export async function getMyBranchGeo(): Promise<BranchGeo | null> {
  const r = await rpc<BranchGeo[]>("my_branch_geo");
  return r && r[0] ? { branch: r[0].branch, lat: Number(r[0].lat), lng: Number(r[0].lng) } : null;
}

// ---------- Documents (016) ----------
export type DocKind = "iqama" | "passport" | "contract" | "health" | "letter" | "other";
export type MyDocument = {
  id: string;
  kind: DocKind;
  path: string;
  file_name: string;
  mime: string;
  size: number;
  doc_no: string;
  expires_on: string;
  status: LeaveStatus;
  source: "hr" | "employee";
  note: string;
  created_at: string;
};
const DOCS = "emp-docs";
export const getDocuments = () => rpc<MyDocument[]>("my_documents");
export async function docUrl(path: string) {
  const { data, error } = await supabase.storage.from(DOCS).createSignedUrl(path, 600);
  if (error) throw error;
  return data.signedUrl;
}
/** Uploads into the employee's own folder, then registers it for HR review. */
export async function uploadDocument(
  file: Blob,
  meta: { kind: DocKind; fileName: string; mime: string; docNo?: string; expiresOn?: string },
) {
  const folder = await rpc<string>("my_doc_folder");
  if (!folder) throw new Error("NOT_LINKED");
  const ext = meta.mime === "application/pdf" ? "pdf" : meta.mime === "image/png" ? "png" : "jpg";
  const path = `${folder}${meta.kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from(DOCS).upload(path, file, { contentType: meta.mime, upsert: false });
  if (error) throw error;
  return rpc<string>("submit_document", {
    p_kind: meta.kind,
    p_path: path,
    p_file_name: meta.fileName.slice(0, 200),
    p_mime: meta.mime,
    p_size: file.size,
    p_doc_no: meta.docNo ?? "",
    p_expires_on: meta.expiresOn ?? "",
  });
}
export async function cancelDocument(d: Pick<MyDocument, "id" | "path">) {
  await supabase.storage.from(DOCS).remove([d.path]);
  await rpc<void>("cancel_document", { p_id: d.id });
}

// ---------- Announcements + manager reviews (017) ----------
export type Announcement = {
  id: string;
  branch: string;
  title: string;
  body: string;
  author: string;
  author_kind: "hr" | "manager";
  pinned: boolean;
  created_at: string;
  mine: boolean;
};
export const getAnnouncements = () => rpc<Announcement[]>("my_announcements");
export type Opinion = "support" | "oppose" | "neutral";
export type MgrRequest = {
  kind: "leave" | "swap";
  id: string;
  emp_id: string;
  name: string;
  branch: string;
  type: string | null;
  from_d: string | null;
  to_d: string | null;
  d: string | null;
  colleague: string | null;
  note: string;
  created_at: string;
  mgr_opinion: Opinion | null;
  mgr_note: string;
};
export const getMgrRequests = () => rpc<MgrRequest[]>("mgr_requests");
export const mgrReview = (kind: MgrRequest["kind"], id: string, opinion: Opinion, note: string) =>
  rpc<void>("mgr_review", { p_kind: kind, p_id: id, p_opinion: opinion, p_note: note });
export const postAnnouncement = (branch: string, title: string, body: string, days: number) =>
  rpc<string>("mgr_post_announcement", { p_branch: branch, p_title: title, p_body: body, p_days: days });
export const deleteAnnouncement = (id: string) => rpc<void>("mgr_delete_announcement", { p_id: id });
export async function getTeamBranches(): Promise<string[]> {
  const t = await rpc<{ branch: string }[]>("mgr_team");
  return Array.from(new Set((t || []).map((x) => x.branch).filter(Boolean))).sort();
}

// ---------- Permission (late / early) and letter requests (018) ----------
export type PermissionRequest = {
  id: string;
  d: string;
  kind: "late" | "early";
  minutes: number;
  reason: string;
  status: LeaveStatus;
  decision_note: string;
  mgr_at: string | null;
  decided_at: string | null;
  created_at: string;
};
export const getPermissions = () => withOffline("getPermissions", getPermissionsRaw);
async function getPermissionsRaw(): Promise<PermissionRequest[]> {
  const { data, error } = await supabase
    .from("permission_requests")
    .select("id,d,kind,minutes,reason,status,decision_note,mgr_at,decided_at,created_at")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data || []) as PermissionRequest[];
}
export const submitPermission = (d: string, kind: PermissionRequest["kind"], minutes: number, reason: string) =>
  rpc<string>("submit_permission_request", { p_d: d, p_kind: kind, p_minutes: minutes, p_reason: reason });
export const cancelPermission = (id: string) => rpc<void>("cancel_permission_request", { p_id: id });

export type LetterRequest = {
  id: string;
  kind: "salary" | "employment";
  addressee: string;
  lang: "ar" | "en";
  status: "pending" | "done" | "rejected";
  doc_id: string | null;
  decision_note: string;
  decided_at: string | null;
  created_at: string;
};
export const getLetters = () => withOffline("getLetters", getLettersRaw);
async function getLettersRaw(): Promise<LetterRequest[]> {
  const { data, error } = await supabase
    .from("letter_requests")
    .select("id,kind,addressee,lang,status,doc_id,decision_note,decided_at,created_at")
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) throw error;
  return (data || []) as LetterRequest[];
}
export const submitLetter = (kind: LetterRequest["kind"], addressee: string, lang: LetterRequest["lang"]) =>
  rpc<string>("submit_letter_request", { p_kind: kind, p_addressee: addressee, p_lang: lang });
export const cancelLetter = (id: string) => rpc<void>("cancel_letter_request", { p_id: id });

// ---------- Custody / العُهد (020) ----------
export type AssetKind = "phone" | "laptop" | "keys" | "uniform" | "card" | "tool" | "other";
export type MyAsset = { id: string; kind: AssetKind; name: string; serial: string; given_on: string; returned_on: string | null; note: string };
export const getAssets = () => rpc<MyAsset[]>("my_assets").then((r) => r || []);

// ---------- Leave form helpers (022) ----------
export type BranchLeave = { name: string; from_d: string; to_d: string; pending: boolean };
export const getBranchLeaves = (from: string, to: string) =>
  rpc<BranchLeave[]>("branch_leaves", { p_from: from, p_to: to }).then((r) => r || []);

// ---------- App punch details (026) ----------
export type AppPunchRow = { d: string; local_ts: string; kind: "in" | "out" | "break_start" | "break_end" | null; distance: number | null; accuracy: number | null; lat: number | null; lng: number | null; radius: number; device: string };
export const getMyAppPunches = (from: string, to: string) => rpc<AppPunchRow[]>("my_app_punches", { p_from: from, p_to: to }).then((r) => r || []);

// ---- Electronic contracts (SQL 029) ----
export type Contract = {
  id: string;
  title: string;
  body: string;
  status: "pending" | "signed" | "void";
  created_at: string;
  signed_at: string | null;
  signed_name: string | null;
};
export const getMyContracts = async (): Promise<Contract[]> => {
  const { data, error } = await supabase
    .from("emp_contracts")
    .select("id,title,body,status,created_at,signed_at,signed_name")
    .neq("status", "void")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as Contract[];
};
export async function signContract(id: string, name: string) {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 100) : "";
  const { data, error } = await supabase.rpc("sign_contract", { p_id: id, p_name: name, p_device: ua });
  if (error) throw error;
  return !!data;
}

// ---- Manual punch requests (SQL 032) ----
export type PunchReqKind = "in" | "out" | "break_start" | "break_end";
export type PunchRequest = {
  id: string;
  d: string;
  t: string;
  kind: PunchReqKind;
  reason: string;
  status: "pending" | "approved" | "rejected";
  decision_note: string;
  created_at: string;
};
export async function requestPunch(d: string, t: string, kind: PunchReqKind, reason: string) {
  const { error } = await supabase.rpc("request_punch", { p_d: d, p_t: t, p_kind: kind, p_reason: reason });
  if (error) throw error;
}
export async function getMyPunchRequests(): Promise<PunchRequest[]> {
  const { data, error } = await supabase
    .from("punch_requests")
    .select("id,d,t,kind,reason,status,decision_note,created_at")
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw error;
  return (data ?? []) as PunchRequest[];
}
export async function cancelPunchRequest(id: string) {
  const { error } = await supabase.rpc("cancel_punch_request", { p_id: id });
  if (error) throw error;
}

// ---- "Other" requests (SQL 034) ----
export type OtherRequest = {
  id: string;
  title: string;
  details: string;
  status: LeaveStatus;
  decision_note: string;
  decided_at: string | null;
  created_at: string;
};
async function getOtherRequestsRaw(): Promise<OtherRequest[]> {
  const { data, error } = await supabase
    .from("other_requests")
    .select("id,title,details,status,decision_note,decided_at,created_at")
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) throw error;
  return (data || []) as OtherRequest[];
}
export const getOtherRequests = () => withOffline("getOtherRequests", getOtherRequestsRaw);
export const submitOther = (title: string, details: string) => rpc<string>("submit_other_request", { p_title: title, p_details: details });
export const cancelOther = (id: string) => rpc<void>("cancel_other_request", { p_id: id });

export const sendKudos = (empId: string, msg: string) => rpc<number>("mgr_send_kudos", { p_emp: empId, p_msg: msg });

// ---------- Penalties and objections, own IBAN, availability, suggestions (039) ----------
export type MyPenalty = { id: string; d: string; offence: string; penalty: string; amount: number; note: string; obj_status: "pending" | "accepted" | "rejected" | null; obj_note: string | null; can_object: boolean };
export const getMyPenalties = async (): Promise<MyPenalty[]> =>
  ((await rpc<Record<string, unknown>[]>("my_penalties2")) || []).map((r) => ({
    id: String(r.id), d: String(r.d), offence: String(r.offence ?? ""), penalty: String(r.penalty ?? ""), amount: Number(r.amount ?? 0), note: String(r.note ?? ""),
    obj_status: (r.obj_status as MyPenalty["obj_status"]) ?? null, obj_note: (r.obj_note as string) ?? null, can_object: !!r.can_object,
  }));
export const submitObjection = (penaltyId: string, text: string) => rpc<string>("submit_penalty_objection", { p_penalty: penaltyId, p_text: text });

export const getMyIban = async (): Promise<{ masked: string; pending: string }> => {
  const r = (await rpc<{ masked: string | null; pending: string | null }[]>("my_iban"))?.[0];
  return { masked: r?.masked || "", pending: r?.pending || "" };
};
export const submitIban = (iban: string) => rpc<string>("submit_iban", { p_iban: iban });

export type DayPref = "ok" | "no" | "am" | "pm";
export const getAvailability = async (week: string): Promise<{ days: Record<string, DayPref>; note: string } | null> => {
  const { data, error } = await supabase.from("availability_prefs" as never).select("days,note").eq("week_start", week).maybeSingle();
  if (error) throw error;
  const r = data as { days: Record<string, DayPref>; note: string } | null;
  return r ? { days: r.days || {}, note: r.note || "" } : null;
};
export const submitAvailability = (week: string, days: Record<string, DayPref>, note: string) => rpc<void>("submit_availability", { p_week: week, p_days: days, p_note: note });

export type SuggestionTopic = "work" | "schedule" | "pay" | "branch" | "other";
export const submitSuggestion = (body: string, topic: SuggestionTopic) => rpc<void>("submit_suggestion", { p_body: body, p_topic: topic });
