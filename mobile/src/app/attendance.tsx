import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Card, Empty, ErrorState, Loading, Row, Screen, Text } from "@/components/ui";
import { getAttendance, getDetails, getRoster } from "@/lib/api";
import { analyzeDay, fmtMins, hhmm, type DayAttendance } from "@/lib/attendance";
import { arrow, tr, useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { addMonths, dayName, monthDays, monthTitle, shortDate, t12, today } from "@/lib/dates";
import { colors, radius, space } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";

export default function Attendance() {
  const { profile } = useAuth();
  const { rtl } = useI18n();
  const [month, setMonth] = useState(today().slice(0, 8) + "01");
  const days = monthDays(month);
  const from = days[0];
  const to = days[days.length - 1];

  const { data, error, loading, refreshing, refresh, retry } = useAsync(async () => {
    const [recs, roster, details] = await Promise.all([getAttendance(from, to), getRoster(from, to), getDetails()]);
    if (!profile) return [];
    const grace = details?.grace ?? 15;
    return recs
      .map((r) => analyzeDay(profile, r, roster, grace))
      .sort((a, b) => (a.d < b.d ? 1 : -1));
  }, [from, to, profile]);

  const sum = (data || []).reduce(
    (a, x) => ({
      days: a.days + (x.inT || x.outT ? 1 : 0),
      lateDays: a.lateDays + (x.over > 0 ? 1 : 0),
      over: a.over + x.over,
      early: a.early + x.early,
      work: a.work + x.work,
    }),
    { days: 0, lateDays: 0, over: 0, early: 0, work: 0 },
  );
  const isCurrent = month.slice(0, 7) === today().slice(0, 7);

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Row style={{ justifyContent: "space-between", marginBottom: space(4) }}>
        <Pressable accessibilityLabel={tr("att.prev")} style={styles.nav} onPress={() => setMonth(addMonths(month, -1))}>
          <Ionicons name={rtl ? "chevron-forward" : "chevron-back"} size={24} color={colors.primary} />
        </Pressable>
        <Text weight="bold" style={{ fontSize: 18 }}>
          {monthTitle(month)}
        </Text>
        <Pressable
          accessibilityLabel={tr("att.next")}
          disabled={isCurrent}
          style={[styles.nav, isCurrent && { opacity: 0.3 }]}
          onPress={() => setMonth(addMonths(month, 1))}
        >
          <Ionicons name={rtl ? "chevron-back" : "chevron-forward"} size={24} color={colors.primary} />
        </Pressable>
      </Row>

      {loading ? (
        <Loading />
      ) : error || !data ? (
        <ErrorState error={error} onRetry={retry} />
      ) : !data.length ? (
        <Empty
          icon="finger-print-outline"
          title={tr("att.empty_title")}
          hint={tr("att.empty_hint")}
        />
      ) : (
        <>
          <View style={styles.stats}>
            <Stat n={String(sum.days)} label={tr("att.days")} />
            <Stat n={String(sum.lateDays)} label={tr("att.late_days")} warn={sum.lateDays > 0} />
            <Stat n={sum.over ? fmtMins(sum.over) : "0"} label={tr("att.total_late")} warn={sum.over > 0} />
            <Stat n={sum.early ? fmtMins(sum.early) : "0"} label={tr("att.early")} warn={sum.early > 0} />
          </View>
          <Text style={{ color: colors.muted, fontSize: 13, marginBottom: space(3) }}>
            {tr("att.note")}
          </Text>
          {data.map((x) => (
            <DayCard key={x.d} x={x} />
          ))}
        </>
      )}
    </Screen>
  );
}

function Stat({ n, label, warn }: { n: string; label: string; warn?: boolean }) {
  return (
    <View style={styles.stat}>
      <Text weight="bold" style={{ fontSize: 20, color: warn ? colors.warning : colors.text }}>
        {n}
      </Text>
      <Text style={{ color: colors.muted, fontSize: 13 }}>{label}</Text>
    </View>
  );
}

function DayCard({ x }: { x: DayAttendance }) {
  return (
    <Card>
      <Row style={{ justifyContent: "space-between", marginBottom: space(2) }}>
        <View>
          <Text weight="bold">{dayName(x.d)}</Text>
          <Text style={{ color: colors.muted, fontSize: 14 }}>{shortDate(x.d)}</Text>
        </View>
        {x.shift ? (
          <Text style={{ color: colors.muted, fontSize: 14 }}>
            {tr("att.shift", { a: t12(x.shift.in), arrow: arrow(), b: t12(x.shift.out) })}
          </Text>
        ) : null}
      </Row>
      <Row style={{ gap: space(4) }}>
        <Text>{tr("att.in", { t: hhmm(x.inT) })}</Text>
        <Text>{tr("att.out", { t: hhmm(x.outT) })}</Text>
        {x.work > 0 ? <Text style={{ color: colors.muted }}>{fmtMins(x.work)}</Text> : null}
      </Row>
      <Row style={{ flexWrap: "wrap", marginTop: space(2) }}>
        {x.over > 0 ? <Pill text={tr("att.late", { x: fmtMins(x.over) })} warn /> : null}
        {x.early > 0 ? <Pill text={tr("att.early_x", { x: fmtMins(x.early) })} warn /> : null}
        {x.manual ? <Pill text={tr("att.manual")} /> : null}
        {x.flags.map((f) => (
          <Pill key={f} text={tr(f)} warn={!f.endsWith("_ok")} />
        ))}
        {x.over === 0 && x.early === 0 && !x.flags.length && x.inT && x.outT ? <Pill text={tr("att.regular")} ok /> : null}
      </Row>
    </Card>
  );
}

function Pill({ text, warn, ok }: { text: string; warn?: boolean; ok?: boolean }) {
  const fg = ok ? colors.success : warn ? colors.warning : colors.info;
  const bg = ok ? colors.successBg : warn ? colors.warningBg : colors.infoBg;
  return (
    <View style={{ backgroundColor: bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
      <Text weight="medium" style={{ color: fg, fontSize: 13 }}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  nav: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: space(2), marginBottom: space(2) },
  stat: {
    flexGrow: 1,
    flexBasis: "45%",
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space(3),
  },
});
