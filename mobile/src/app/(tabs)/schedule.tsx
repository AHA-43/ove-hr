import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Card, Empty, ErrorState, Loading, Row, Screen, Text, Title } from "@/components/ui";
import { getLeaves, getRoster } from "@/lib/api";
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
import { colors, radius, space } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";

type Mode = "week" | "month";

export default function Schedule() {
  const { profile } = useAuth();
  const [mode, setMode] = useState<Mode>("week");
  const [anchor, setAnchor] = useState(today());

  const days = mode === "week" ? weekDays(weekStart(anchor)) : monthDays(anchor);
  const from = days[0];
  const to = days[days.length - 1];

  const { data, error, loading, refreshing, refresh, retry } = useAsync(async () => {
    const [roster, leaves] = await Promise.all([getRoster(from, to), getLeaves(from, to)]);
    return days.map((d) => ({ d, cell: profile ? cellOf(profile, d, roster, leaves) : null }));
  }, [from, to, profile]);

  const move = (n: number) => setAnchor(mode === "week" ? addDays(anchor, 7 * n) : addMonths(anchor, n));
  const label = mode === "week" ? `${shortDate(from)} – ${shortDate(to)}` : monthTitle(anchor);
  const shifts = data?.filter((x) => x.cell?.t === "shift").length ?? 0;

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Title sub={data ? `${shifts} يوم دوام في هذه الفترة` : undefined}>جدول دوامي</Title>

      <View style={styles.segment}>
        {(["week", "month"] as Mode[]).map((m) => (
          <Pressable
            key={m}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === m }}
            onPress={() => setMode(m)}
            style={[styles.segBtn, mode === m && styles.segOn]}
          >
            <Text weight="bold" style={{ color: mode === m ? colors.onPrimary : colors.primary }}>
              {m === "week" ? "أسبوعي" : "شهري"}
            </Text>
          </Pressable>
        ))}
      </View>

      <Row style={{ justifyContent: "space-between", marginBottom: space(4) }}>
        <Pressable accessibilityLabel="الفترة السابقة" style={styles.nav} onPress={() => move(-1)}>
          <Ionicons name="chevron-forward" size={24} color={colors.primary} />
        </Pressable>
        <Pressable onPress={() => setAnchor(today())} accessibilityHint="العودة إلى اليوم">
          <Text weight="bold" style={{ fontSize: 17 }}>
            {label}
          </Text>
        </Pressable>
        <Pressable accessibilityLabel="الفترة التالية" style={styles.nav} onPress={() => move(1)}>
          <Ionicons name="chevron-back" size={24} color={colors.primary} />
        </Pressable>
      </Row>

      {loading ? (
        <Loading />
      ) : error || !data ? (
        <ErrorState error={error} onRetry={retry} />
      ) : data.every((x) => !x.cell) ? (
        <Empty icon="calendar-clear-outline" title="لا يوجد جدول لهذه الفترة" hint="لم تحدد الموارد البشرية دوامك بعد." />
      ) : (
        data.map(({ d, cell }) => <DayRow key={d} d={d} cell={cell} />)
      )}
    </Screen>
  );
}

function DayRow({ d, cell }: { d: string; cell: Cell | null }) {
  const isToday = d === today();
  let text = "—";
  let tone = { fg: colors.muted, bg: colors.surfaceAlt };
  if (cell?.t === "shift") {
    text = `${t12(cell.in)} ← ${t12(cell.out)}`;
    tone = { fg: colors.primaryDark, bg: colors.surfaceAlt };
  } else if (cell?.t === "off") {
    text = "راحة";
    tone = { fg: colors.info, bg: colors.infoBg };
  } else if (cell?.t === "leave") {
    text = "إجازة";
    tone = { fg: colors.success, bg: colors.successBg };
  }
  return (
    <Card style={[styles.day, isToday && { borderColor: colors.primary, borderWidth: 2 }] as never}>
      <View style={{ width: 84 }}>
        <Text weight="bold">{dayName(d)}</Text>
        <Text style={{ color: colors.muted, fontSize: 14 }}>{shortDate(d)}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <View style={[styles.pill, { backgroundColor: tone.bg }]}>
          <Text weight="bold" style={{ color: tone.fg }}>
            {text}
          </Text>
        </View>
        {cell?.br ? <Text style={styles.extra}>في {cell.br}</Text> : null}
        {cell?.note && cell.t !== "off" ? <Text style={styles.extra}>{cell.note}</Text> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  segment: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 4,
    marginBottom: space(4),
  },
  segBtn: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.sm },
  segOn: { backgroundColor: colors.primary },
  nav: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  day: { flexDirection: "row", alignItems: "center", gap: space(3), paddingVertical: space(3) },
  pill: { alignSelf: "flex-start", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  extra: { color: colors.muted, fontSize: 14, marginTop: 4 },
});
