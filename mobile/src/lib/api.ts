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

export const LEAVE_TYPES = ["سنوية", "مرضية", "بدون راتب", "أخرى"] as const;

/** Turns database/network errors into a short Arabic message. */
export function friendlyError(e: unknown): string {
  const msg = String((e as { message?: string })?.message || e || "");
  if (msg.includes("NOT_LINKED")) return "حسابك غير مرتبط بملف موظف. تواصل مع الموارد البشرية.";
  if (msg.includes("OVERLAP")) return "لديك طلب معلّق في نفس الفترة.";
  if (msg.includes("BAD_RANGE")) return "تاريخ النهاية قبل تاريخ البداية.";
  if (msg.includes("TOO_LONG")) return "مدة الطلب طويلة جداً (الحد ٦٠ يوماً).";
  if (msg.includes("TOO_MANY_PENDING")) return "لديك طلبات معلّقة كثيرة. انتظر قرار الإدارة عليها أولاً.";
  if (/could not find the function|PGRST202|42883/i.test(msg)) return "هذه الميزة لم تُفعَّل بعد. تواصل مع الموارد البشرية.";
  if (msg.includes("SELF_SWAP")) return "اختر زميلاً غيرك.";
  if (msg.includes("BAD_COLLEAGUE")) return "الزميل غير موجود أو منتهية خدمته.";
  if (msg.includes("BAD_DATE")) return "اختر تاريخاً من اليوم وحتى ٦٠ يوماً قادمة.";
  if (msg.includes("DUPLICATE")) return "لديك طلب تبديل معلّق لنفس اليوم.";
  if (/network|fetch/i.test(msg)) return "تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.";
  return "حدث خطأ غير متوقع. حاول مرة أخرى.";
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

export const getAttendance = (from: string, to: string) =>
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
