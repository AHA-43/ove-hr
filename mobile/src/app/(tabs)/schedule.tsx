import { Ionicons } from "@expo/vector-icons";
import { branchName } from "@/lib/branch";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { alertBox } from "@/components/Dialog";
import { Button, Card, Empty, ErrorState, Loading, Row, Screen, StatusBadge, Text, Title } from "@/components/ui";
import { cancelSwap, friendlyError, getColleagues, getLeaves, getRoster, getSwaps, noteLabel, type SwapRequest } from "@/lib/api";
import { arrow, tr, useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import {
  addDays,
  addMonths,
  dayName,
  monthDays,
  monthTitle,
  shortDate,
  t12,
  today,
  weekDays,
  weekStart,
} from "@/lib/dates";
import { cellOf, type Cell } from "@/lib/schedule";
import { colors, radius, shadow, space } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";

type Mode = "week" | "month";

export default function Schedule() {
  const { profile } = useAuth();
  const { rtl } = useI18n();
  const [mode, setMode] = useState<Mode>("week");
  const [anchor, setAnchor] = useState(today());

  const days = mode === "week" ? weekDays(weekStart(anchor)) : monthDays(anchor);
  const from = days[0];
  const to = days[days.length - 1];

  const { data, error, loading, refreshing, refresh, retry } = useAsync(async () => {
    const [roster, leaves] = await Promise.all([getRoster(from, to), getLeaves(from, to)]);
    return days.map((d) => ({ d, cell: profile ? cellOf(profile, d, roster, leaves) : null }));
  }, [from, to, profile]);

  // Shift swaps (hidden until the phase-2 database step exists).
  const swaps = useAsync(async () => {
    const [list, colleagues] = await Promise.all([getSwaps(), getColleagues()]);
    const names = Object.fromEntries(colleagues.map((c) => [c.emp_id, c.name]));
    return list.map((x) => ({ ...x, colleagueName: names[x.colleague_emp] || tr("sch.colleague") }));
  });

  const move = (n: number) => setAnchor(mode === "week" ? addDays(anchor, 7 * n) : addMonths(anchor, n));
  const label = mode === "week" ? `${shortDate(from)} – ${shortDate(to)}` : monthTitle(anchor);
  const shifts = data?.filter((x) => x.cell?.t === "shift").length ?? 0;

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Title sub={data ? tr("sch.sub", { n: shifts }) : undefined}>{tr("sch.title")}</Title>

      <View style={styles.segment}>
        {(["week", "month"] as Mode[]).map((m) => (
          <Pressable
            key={m}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === m }}
            onPress={() => setMode(m)}
            style={[styles.segBtn, mode === m && styles.segOn]}
          >
            <Text weight="bold" style={{ color: mode === m ? colors.primary : colors.muted }}>
              {m === "week" ? tr("sch.week") : tr("sch.month")}
            </Text>
          </Pressable>
        ))}
      </View>

      <Row style={{ justifyContent: "space-between", marginBottom: space(4) }}>
        <Pressable accessibilityLabel={tr("sch.prev")} style={styles.nav} onPress={() => move(-1)}>
          <Ionicons name={rtl ? "chevron-forward" : "chevron-back"} size={24} color={colors.primary} />
        </Pressable>
        <Pressable onPress={() => setAnchor(today())} accessibilityHint={tr("sch.today_hint")}>
          <Text weight="bold" style={{ fontSize: 17 }}>
            {label}
          </Text>
        </Pressable>
        <Pressable accessibilityLabel={tr("sch.next")} style={styles.nav} onPress={() => move(1)}>
          <Ionicons name={rtl ? "chevron-back" : "chevron-forward"} size={24} color={colors.primary} />
        </Pressable>
      </Row>

      {loading ? (
        <Loading />
      ) : error || !data ? (
        <ErrorState error={error} onRetry={retry} />
      ) : data.every((x) => !x.cell) ? (
        <Empty icon="calendar-clear-outline" title={tr("sch.empty_title")} hint={tr("sch.empty_hint")} />
      ) : (
        data.map(({ d, cell }) => <DayRow key={d} d={d} cell={cell} />)
      )}

      {swaps.error ? null : (
        <View style={{ marginTop: space(6) }}>
          <Text weight="bold" style={{ fontSize: 20, marginBottom: space(3) }}>
            {tr("sch.swaps")}
          </Text>
          <View style={{ marginBottom: space(3) }}>
            <Button
              title={tr("sch.btn_swap")}
              icon="swap-horizontal-outline"
              variant="outline"
              onPress={() => router.push("/swap-new")}
            />
          </View>
          {swaps.loading ? null : !swaps.data?.length ? (
            <Text style={{ color: colors.muted, textAlign: "center" }}>{tr("sch.no_swaps")}</Text>
          ) : (
            swaps.data.map((x) => <SwapCard key={x.id} x={x} onChanged={swaps.retry} />)
          )}
        </View>
      )}
    </Screen>
  );
}

function SwapCard({ x, onChanged }: { x: SwapRequest & { colleagueName: string }; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  function cancel() {
    alertBox(tr("common.cancel_request"), tr("sch.cancel_msg"), [
      { text: tr("common.dismiss"), style: "cancel" },
      {
        text: tr("common.cancel_request"),
        style: "destructive",
        onPress: async () => {
          setBusy(true);
          try {
            await cancelSwap(x.id);
            onChanged();
          } catch (e) {
            alertBox(tr("common.cancel_failed"), friendlyError(e));
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  }
  return (
    <Card>
      <Row style={{ justifyContent: "space-between", marginBottom: space(1) }}>
        <Text weight="bold">{tr("sch.with", { name: x.colleagueName })}</Text>
        <StatusBadge status={x.status} />
      </Row>
      <Text>
        {dayName(x.d)} {shortDate(x.d)}
      </Text>
      {x.note ? <Text style={{ color: colors.muted, marginTop: 2 }}>{x.note}</Text> : null}
      {x.decision_note ? (
        <Text style={{ color: x.status === "rejected" ? colors.danger : colors.success, marginTop: 2 }}>
          {tr("common.admin_note", { note: x.decision_note })}
        </Text>
      ) : null}
      {x.status === "pending" ? (
        <View style={{ marginTop: space(3) }}>
          <Button title={tr("common.cancel_request")} variant="danger" icon="trash-outline" onPress={cancel} loading={busy} />
        </View>
      ) : null}
    </Card>
  );
}

/** Length of a shift in hours (overnight shifts wrap past midnight). */
function shiftHours(a: string, b: string) {
  const m = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  let d = m(b) - m(a);
  if (d <= 0) d += 1440;
  const h = d / 60;
  return Number.isInteger(h) ? String(h) : h.toFixed(1);
}

function DayRow({ d, cell }: { d: string; cell: Cell | null }) {
  const isToday = d === today();
  let text = "—";
  let icon: React.ComponentProps<typeof Ionicons>["name"] = "remove";
  let tone = { fg: colors.muted, bg: colors.surfaceAlt };
  if (cell?.t === "shift") {
    text = `${t12(cell.in)} ${arrow()} ${t12(cell.out)}`;
    const am = +cell.in.slice(0, 2) >= 4 && +cell.in.slice(0, 2) < 12;
    icon = am ? "sunny" : "moon";
    tone = am ? { fg: colors.gold, bg: colors.sand } : { fg: colors.info, bg: colors.infoBg };
  } else if (cell?.t === "off") {
    text = tr("cell.off_short");
    icon = "cafe";
    tone = { fg: colors.accent, bg: colors.primarySoft };
  } else if (cell?.t === "leave") {
    text = tr("cell.leave");
    icon = "airplane";
    tone = { fg: colors.success, bg: colors.successBg };
  }
  return (
    <Card style={[styles.day, isToday && { borderColor: colors.primary, borderWidth: 2, backgroundColor: colors.primarySoft }] as never}>
      <View style={[styles.dateTile, isToday && { backgroundColor: colors.primary }]}>
        <Text weight="bold" style={{ fontSize: 20, lineHeight: 24, color: isToday ? "#fff" : colors.text }}>
          {+d.slice(8, 10)}
        </Text>
        <Text style={{ fontSize: 11, color: isToday ? "rgba(255,255,255,0.8)" : colors.muted }} numberOfLines={1}>
          {dayName(d)}
        </Text>
      </View>
      <View style={{ flex: 1 }}>
        <View style={[styles.pill, { backgroundColor: tone.bg, flexDirection: "row", alignItems: "center", gap: 6 }]}>
          <Ionicons name={icon} size={14} color={tone.fg} />
          <Text weight="bold" style={{ color: cell?.t === "shift" ? colors.text : tone.fg }}>
            {text}
          </Text>
        </View>
        {cell?.br ? <Text style={styles.extra}>{tr("cell.at", { branch: branchName(cell.br) })}</Text> : null}
        {cell?.note && cell.t !== "off" ? <Text style={styles.extra}>{noteLabel(cell.note)}</Text> : null}
      </View>
      {cell?.t === "shift" ? (
        <View style={{ alignItems: "center", minWidth: 44 }}>
          <Text weight="bold" style={{ fontSize: 18, color: tone.fg }}>
            {shiftHours(cell.in, cell.out)}
          </Text>
          <Text style={{ fontSize: 11, color: colors.muted }}>{tr("sch.h")}</Text>
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  segment: {
    flexDirection: "row",
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    padding: 4,
    gap: 4,
    marginBottom: space(4),
  },
  segBtn: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.sm },
  segOn: { backgroundColor: colors.surface, ...shadow.sm },
  nav: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
    ...shadow.sm,
  },
  day: { flexDirection: "row", alignItems: "center", gap: space(3), paddingVertical: space(3) },
  dateTile: {
    width: 56,
    height: 60,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceAlt,
  },
  pill: { alignSelf: "flex-start", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  extra: { color: colors.muted, fontSize: 14, marginTop: 4 },
});
