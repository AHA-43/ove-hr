import { Swipeable } from "@/components/Swipeable";
import { undoable } from "@/components/Toast";
import { Ionicons } from "@/components/Icon";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { alertBox } from "@/components/Dialog";
import { Button, Card, Empty, ErrorState, Loading, Row, Screen, StatusBadge, Text, Title } from "@/components/ui";
import { cancelSwap, friendlyError, getColleagues, getLeaves, getRoster, getSwaps, type SwapRequest } from "@/lib/api";
import { tr, useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import {
  addDays,
  addMonths,
  dayName,
  monthDays,
  monthTitle,
  shortDate,
  today,
  weekDays,
  weekStart,
} from "@/lib/dates";
import { cellOf } from "@/lib/schedule";
import { DayRow, MonthGrid, WeekHero } from "@/components/ScheduleViews";
import { colors, radius, shadow, space } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";

type Mode = "week" | "month";

export default function Schedule() {
  const { profile, refreshProfile } = useAuth();
  const pullRefresh = () => {
    void refreshProfile();
    refresh();
  };
  const { rtl } = useI18n();
  const [mode, setMode] = useState<Mode>("week");
  const [anchor, setAnchor] = useState(today());
  const [sel, setSel] = useState(today());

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
    <Screen refreshing={refreshing} onRefresh={pullRefresh}>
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
        mode === "week" ? (
          <>
            <WeekHero days={data} />
            <View style={{ height: space(3) }} />
            {data.map(({ d, cell }) => <DayRow key={d} d={d} cell={cell} />)}
          </>
        ) : (
          <>
            <MonthGrid days={data} selected={sel} onSelect={setSel} />
            <View style={{ height: space(3) }} />
            {(() => {
              const x = data.find((y) => y.d === sel) ?? data.find((y) => y.d === today()) ?? data[0];
              return x ? <DayRow d={x.d} cell={x.cell} selected /> : null;
            })()}
          </>
        )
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
  const [busy] = useState(false);
  const [gone, setGone] = useState(false);
  function cancel() {
    undoable({
      text: tr("common.cancelled"),
      hide: setGone,
      commit: () => cancelSwap(x.id),
      onDone: onChanged,
      onFail: (e) => alertBox(tr("common.cancel_failed"), friendlyError(e)),
    });
  }
  if (gone) return null;
  return (
    <Swipeable enabled={x.status === "pending"} onAction={cancel}>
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
    </Swipeable>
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
});
