import { Swipeable } from "@/components/Swipeable";
import { undoable } from "@/components/Toast";
import { Ionicons } from "@/components/Icon";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { alertBox } from "@/components/Dialog";
import { BalanceCard } from "@/components/BalanceCard";
import { QuickRow, QuickTile } from "@/components/QuickTile";
import { Empty, ErrorState, IconCircle, Loading, Row, Screen, Section, StatusBadge, Text, Title } from "@/components/ui";
import {
  cancelAdvance,
  cancelLeaveRequest,
  cancelLetter,
  cancelOther,
  cancelPermission,
  cancelSwap,
  friendlyError,
  getAdvances,
  getColleagues,
  getLeaveBalance,
  getLeaveRequests,
  getLetters,
  getOtherRequests,
  getPayslips,
  getPermissions,
  getSwaps,
  sar,
  typeLabel,
  type AdvanceRequest,
  type LeaveStatus,
  type Payslip,
} from "@/lib/api";
import { addMonths, daysLabel, diffDays, monthTitle, shortDate, timeAgo } from "@/lib/dates";
import { arrow, isRtl, tr, type Key } from "@/lib/i18n";
import { colors, radius, shadow, space } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";

type IconName = React.ComponentProps<typeof Ionicons>["name"];
type Kind = "leave" | "perm" | "adv" | "swap" | "letter" | "other";
type Item = {
  key: string;
  kind: Kind;
  created: string;
  status: LeaveStatus | "done";
  title: string;
  lines: string[];
  note?: string;
  adminNote?: string;
  /** null = no manager step for this kind */
  mgrDone: boolean | null;
  extra?: string;
  cancel?: () => Promise<void>;
};

const KIND: Record<Kind, { icon: IconName; fg: string; bg: string; filter: Key }> = {
  leave: { icon: "airplane", fg: colors.success, bg: colors.successBg, filter: "req.f_leave" },
  perm: { icon: "time", fg: colors.primary, bg: colors.primarySoft, filter: "req.f_perm" },
  adv: { icon: "cash", fg: colors.gold, bg: colors.sand, filter: "req.f_adv" },
  swap: { icon: "swap-horizontal", fg: colors.info, bg: colors.infoBg, filter: "req.f_swap" },
  letter: { icon: "mail-open", fg: colors.warning, bg: colors.warningBg, filter: "req.f_letter" },
  other: { icon: "chatbubble-ellipses", fg: colors.text, bg: colors.surfaceAlt, filter: "req.f_other" },
};
const none = <T,>() => [] as T[];

/** Paid installments of an approved advance, read from the employee's own payslips. */
function installments(a: AdvanceRequest, slips: Payslip[]) {
  if (a.status !== "approved" || !a.decided_at) return "";
  const first = addMonths(a.decided_at.slice(0, 10), 1).slice(0, 7);
  const last = addMonths(`${first}-01`, a.months - 1).slice(0, 7);
  const paid = slips.filter((p) => p.month >= first && p.month <= last && p.advance > 0).length;
  if (paid >= a.months) return tr("adv.inst_done");
  return tr("adv.inst_progress", { paid, n: a.months, month: monthTitle(`${last}-01`) });
}

export default function Requests() {
  const [filter, setFilter] = useState<Kind | "all">("all");
  const bal = useAsync(() => getLeaveBalance().catch(() => null));
  const { data, error, loading, refreshing, refresh, retry } = useAsync(async () => {
    const [leaves, advs, swaps, colleagues, perms, letters, slips, others] = await Promise.all([
      getLeaveRequests(),
      getAdvances().catch(none<AdvanceRequest>),
      getSwaps().catch(none<Awaited<ReturnType<typeof getSwaps>>[number]>),
      getColleagues().catch(none<Awaited<ReturnType<typeof getColleagues>>[number]>),
      getPermissions().catch(none<Awaited<ReturnType<typeof getPermissions>>[number]>),
      getLetters().catch(none<Awaited<ReturnType<typeof getLetters>>[number]>),
      getPayslips().catch(none<Payslip>),
      getOtherRequests().catch(none<Awaited<ReturnType<typeof getOtherRequests>>[number]>),
    ]);
    const names = Object.fromEntries(colleagues.map((c) => [c.emp_id, c.name]));
    const items: Item[] = [
      ...leaves.map<Item>((r) => ({
        key: "l" + r.id,
        kind: "leave",
        created: r.created_at,
        status: r.status,
        title: tr("leave.card", { type: typeLabel(r.type) }),
        lines: [`${shortDate(r.from_d)} ${arrow()} ${shortDate(r.to_d)} · ${daysLabel(diffDays(r.to_d, r.from_d) + 1)}`],
        note: r.reason,
        adminNote: r.decision_note,
        mgrDone: !!r.mgr_at,
        cancel: r.status === "pending" ? () => cancelLeaveRequest(r.id) : undefined,
      })),
      ...perms.map<Item>((r) => ({
        key: "p" + r.id,
        kind: "perm",
        created: r.created_at,
        status: r.status,
        title: tr("perm.card", { kind: tr(r.kind === "late" ? "perm.late" : "perm.early") }),
        lines: [`${shortDate(r.d)} · ${r.minutes < 60 || r.minutes % 60 ? tr("perm.min", { n: r.minutes }) : tr("perm.hours", { n: r.minutes / 60 })}`],
        note: r.reason,
        adminNote: r.decision_note,
        mgrDone: !!r.mgr_at,
        cancel: r.status === "pending" ? () => cancelPermission(r.id) : undefined,
      })),
      ...advs.map<Item>((r) => ({
        key: "a" + r.id,
        kind: "adv",
        created: r.created_at,
        status: r.status,
        title: tr("adv.card", { amount: sar(r.amount) }),
        lines: [tr("adv.preview", { amount: sar(r.amount / r.months), months: r.months })],
        note: r.reason,
        adminNote: r.decision_note,
        mgrDone: null,
        extra: installments(r, slips),
        cancel: r.status === "pending" ? () => cancelAdvance(r.id) : undefined,
      })),
      ...swaps.map<Item>((r) => ({
        key: "s" + r.id,
        kind: "swap",
        created: r.created_at,
        status: r.status,
        title: tr("sch.with", { name: names[r.colleague_emp] || tr("sch.colleague") }),
        lines: [shortDate(r.d)],
        note: r.note,
        adminNote: r.decision_note,
        mgrDone: !!r.mgr_at,
        cancel: r.status === "pending" ? () => cancelSwap(r.id) : undefined,
      })),
      ...letters.map<Item>((r) => ({
        key: "t" + r.id,
        kind: "letter",
        created: r.created_at,
        status: r.status,
        title: tr("letter.card", { kind: tr(r.kind === "salary" ? "letter.salary" : "letter.employment") }),
        lines: [r.addressee, r.lang === "en" ? "English" : "العربية"].filter(Boolean),
        adminNote: r.decision_note,
        mgrDone: null,
        extra: r.status === "done" ? tr("letter.ready") : undefined,
        cancel: r.status === "pending" ? () => cancelLetter(r.id) : undefined,
      })),
      ...others.map<Item>((r) => ({
        key: "o" + r.id,
        kind: "other",
        created: r.created_at,
        status: r.status,
        title: r.title,
        lines: [],
        note: r.details,
        adminNote: r.decision_note,
        mgrDone: null,
        cancel: r.status === "pending" ? () => cancelOther(r.id) : undefined,
      })),
    ].sort((a, b) => (a.created < b.created ? 1 : -1));
    return items;
  });

  const pending = data?.filter((i) => i.status === "pending").length ?? 0;
  const shown = data?.filter((i) => filter === "all" || i.kind === filter) ?? [];
  const count = (k: Kind) => data?.filter((i) => i.kind === k).length ?? 0;
  const filters: (Kind | "all")[] = ["all", "leave", "perm", "adv", "swap", "letter", "other"];

  return (
    <Screen
      fab={{ label: tr("req.new"), icon: "add", onPress: () => router.push("/leave-new") }}
      refreshing={refreshing}
      onRefresh={() => {
        refresh();
        bal.refresh();
      }}
    >
      <Title sub={data ? (pending ? tr("leave.sub_pending", { n: pending }) : tr("leave.sub_none")) : undefined}>{tr("req.title")}</Title>
      {bal.data ? <BalanceCard b={bal.data} /> : null}

      <Section title={tr("req.new")} />
      <QuickRow>
        <QuickTile icon="airplane" label={tr("home.q_leave")} tint={colors.successBg} fg={colors.success} to="/leave-new" />
        <QuickTile icon="time" label={tr("req.q_perm")} tint={colors.primarySoft} fg={colors.primary} to="/permission-new" />
        <QuickTile icon="cash" label={tr("home.q_adv")} tint={colors.sand} fg={colors.gold} to="/advance-new" />
      </QuickRow>
      <QuickRow>
        <QuickTile icon="swap-horizontal" label={tr("home.q_swap")} tint={colors.infoBg} fg={colors.info} to="/swap-new" />
        <QuickTile icon="mail-open" label={tr("req.q_letter")} tint={colors.warningBg} fg={colors.warning} to="/letter-new" />
        <QuickTile icon="cloud-upload" label={tr("req.q_doc")} tint={colors.surfaceAlt} fg={colors.text} to="/document-new" />
      </QuickRow>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={tr("req.other_title")}
        onPress={() => router.push("/other-new")}
        style={({ pressed }) => [styles.otherCard, pressed && { opacity: 0.85 }]}
      >
        <IconCircle name="chatbubble-ellipses" color={colors.text} bg={colors.surfaceAlt} />
        <View style={{ flex: 1 }}>
          <Text weight="bold">{tr("req.other_title")}</Text>
          <Text style={{ color: colors.muted, fontSize: 13 }}>{tr("req.other_hint")}</Text>
        </View>
        <Ionicons name={isRtl() ? "chevron-back" : "chevron-forward"} size={18} color={colors.muted} />
      </Pressable>

      <Section title={tr("req.mine")} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters} style={{ flexGrow: 0 }}>
        {filters.map((f) => {
          const on = filter === f;
          const n = f === "all" ? (data?.length ?? 0) : count(f);
          return (
            <Pressable
              key={f}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => setFilter(f)}
              style={[styles.filter, on && styles.filterOn]}
            >
              <Text weight="bold" style={{ color: on ? colors.onPrimary : colors.primary, fontSize: 14 }}>
                {tr(f === "all" ? "req.f_all" : KIND[f].filter)}
                {n ? ` · ${n}` : ""}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {loading ? (
        <Loading />
      ) : error || !data ? (
        <ErrorState error={error} onRetry={retry} />
      ) : !shown.length ? (
        filter === "all" ? (
          <Empty icon="document-text-outline" title={tr("leave.empty_title")} hint={tr("leave.empty_hint")} action={{ title: tr("req.new"), icon: "add-circle-outline", onPress: () => router.push("/leave-new") }} />
        ) : (
          <Text style={{ color: colors.muted, textAlign: "center", marginVertical: space(6) }}>{tr("req.empty")}</Text>
        )
      ) : (
        shown.map((i) => <RequestCard key={i.key} i={i} onChanged={retry} />)
      )}
    </Screen>
  );
}

function RequestCard({ i, onChanged }: { i: Item; onChanged: () => void }) {
  const [busy] = useState(false);
  const [gone, setGone] = useState(false);
  const k = KIND[i.kind];
  function cancel() {
    if (!i.cancel) return;
    const run = i.cancel;
    undoable({
      text: tr("common.cancelled"),
      hide: setGone,
      commit: () => run(),
      onDone: onChanged,
      onFail: (e) => alertBox(tr("common.cancel_failed"), friendlyError(e)),
    });
  }
  if (gone) return null;
  return (
    <Swipeable enabled={!!i.cancel} onAction={cancel}>
    <View style={styles.card}>
      <Row style={{ gap: space(3), alignItems: "flex-start" }}>
        <IconCircle name={k.icon} color={k.fg} bg={k.bg} size={42} />
        <View style={{ flex: 1 }}>
          <Row style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <Text weight="bold" style={{ fontSize: 16, flexShrink: 1 }}>
              {i.title}
            </Text>
            {i.status === "done" ? (
              <View style={[styles.badge, { backgroundColor: colors.successBg }]}>
                <Ionicons name="checkmark-circle" size={14} color={colors.success} />
                <Text weight="bold" style={{ color: colors.success, fontSize: 12 }}>
                  {tr("letter.status_done")}
                </Text>
              </View>
            ) : (
              <StatusBadge status={i.status} />
            )}
          </Row>
          {i.lines.map((l) => (
            <Text key={l} style={{ marginTop: 2 }}>
              {l}
            </Text>
          ))}
          {i.note ? <Text style={{ color: colors.muted, marginTop: 2 }}>{i.note}</Text> : null}
          {i.extra ? (
            <Text weight="medium" style={{ color: colors.success, marginTop: space(1), fontSize: 14 }}>
              {i.extra}
            </Text>
          ) : null}
          {i.adminNote ? (
            <Text style={{ color: i.status === "rejected" ? colors.danger : colors.success, marginTop: space(1) }}>
              {tr("common.admin_note", { note: i.adminNote })}
            </Text>
          ) : null}
        </View>
      </Row>
      <Tracker i={i} />
      <Row style={{ justifyContent: "space-between", marginTop: space(2) }}>
        <Text style={{ color: colors.muted, fontSize: 12 }}>{tr("leave.sent", { when: timeAgo(i.created) })}</Text>
        {i.cancel ? (
          <Pressable accessibilityRole="button" onPress={cancel} disabled={busy} style={styles.cancel} hitSlop={6}>
            {busy ? <ActivityIndicator size="small" color={colors.danger} /> : <Ionicons name="close-circle-outline" size={16} color={colors.danger} />}
            <Text weight="bold" style={{ color: colors.danger, fontSize: 13 }}>
              {tr("common.cancel_request")}
            </Text>
          </Pressable>
        ) : null}
      </Row>
      {i.kind === "letter" && i.status === "done" ? (
        <Pressable accessibilityRole="button" onPress={() => router.push("/documents")} style={styles.link}>
          <Ionicons name="folder-open" size={16} color={colors.primary} />
          <Text weight="bold" style={{ color: colors.primary }}>
            {tr("nav.documents")}
          </Text>
        </Pressable>
      ) : null}
    </View>
    </Swipeable>
  );
}

/** Sent → (branch manager) → HR decision, like a parcel tracker. */
function Tracker({ i }: { i: Item }) {
  const decided = i.status !== "pending";
  const bad = i.status === "rejected";
  const steps: { label: string; done: boolean; tone?: string }[] = [
    { label: tr("track.sent"), done: true },
    ...(i.mgrDone === null ? [] : [{ label: tr("track.mgr"), done: i.mgrDone || decided }]),
    { label: tr("track.hr"), done: decided, tone: bad ? colors.danger : undefined },
  ];
  return (
    <View style={styles.track}>
      {steps.map((s, n) => (
        <Step key={s.label} first={n === 0} done={s.done} tone={s.tone} label={s.label} />
      ))}
    </View>
  );
}
function Step({ first, done, tone, label }: { first: boolean; done: boolean; tone?: string; label: string }): ReactNode {
  const c = done ? (tone ?? colors.success) : colors.border;
  return (
    <View style={{ flex: 1, alignItems: "center" }}>
      {!first ? <View style={[styles.bar, isRtl() ? { right: "-50%" } : { left: "-50%" }, { backgroundColor: done ? c : colors.border }]} /> : null}
      <View style={[styles.dot, { backgroundColor: done ? c : colors.surface, borderColor: c }]}>
        {done ? <Ionicons name={tone ? "close" : "checkmark"} size={12} color="#fff" /> : null}
      </View>
      <Text style={{ fontSize: 11, color: done ? colors.text : colors.muted, marginTop: 4 }} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  otherCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(3),
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space(3),
    marginTop: space(2),
    ...shadow.sm,
  },
  filters: { gap: space(2), paddingBottom: space(3) },
  filter: {
    paddingHorizontal: space(4),
    minHeight: 38,
    borderRadius: 999,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  filterOn: { backgroundColor: colors.primary },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space(4),
    marginBottom: space(3),
    boxShadow: "0 1px 2px rgba(22,41,26,0.05), 0 2px 8px rgba(22,41,26,0.05)",
  },
  badge: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  track: { flexDirection: "row", marginTop: space(4), paddingTop: space(3), borderTopWidth: 1, borderTopColor: colors.border },
  bar: { position: "absolute", top: 9, width: "100%", height: 2 },
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: "center", justifyContent: "center", zIndex: 1 },
  cancel: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 4 },
  link: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    marginTop: space(2),
    paddingHorizontal: space(3),
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
  },
});
