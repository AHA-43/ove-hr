// First 10 days of each month: a short summary of last month's attendance, with thanks when it was clean.
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { CupScene } from "@/components/CupArt";
import { Text } from "@/components/ui";
import { getAttendance, getDetails, getLeaves, getRoster } from "@/lib/api";
import { analyzeDay, fmtMins } from "@/lib/attendance";
import { useAuth } from "@/lib/auth";
import { addMonths, monthDays, monthTitle, today } from "@/lib/dates";
import { tr } from "@/lib/i18n";
import { m } from "@/lib/motion";
import { cellOf } from "@/lib/schedule";
import { colors, radius, shadow, space } from "@/lib/theme";

type Sum = { month: string; days: number; late: number; lateMin: number; absent: number };

export function MonthSummary() {
  const { profile } = useAuth();
  const [s, setS] = useState<Sum | null>(null);
  const t = today();
  const show = +t.slice(8, 10) <= 10;
  useEffect(() => {
    if (!show || !profile) return;
    const month = addMonths(t.slice(0, 8) + "01", -1);
    const days = monthDays(month);
    const from = days[0];
    const to = days[days.length - 1];
    Promise.all([getAttendance(from, to), getRoster(from, to), getLeaves(from, to), getDetails().catch(() => null)])
      .then(([recs, roster, leaves, det]) => {
        if (!recs.length) return; // nothing imported for that month yet
        const by: Record<string, ReturnType<typeof analyzeDay>> = {};
        for (const r of recs) by[r.d] = analyzeDay(profile, r, roster, det?.grace ?? 15);
        let present = 0, late = 0, lateMin = 0, absent = 0;
        for (const d of days) {
          const x = by[d];
          if (x && (x.inT || x.outT)) {
            present++;
            if (x.over > 0) {
              late++;
              lateMin += x.over;
            }
          } else if (cellOf(profile, d, roster, leaves)?.t === "shift") absent++;
        }
        setS({ month, days: present, late, lateMin, absent });
      })
      .catch(() => null);
  }, [show, profile, t]);
  if (!s) return null;
  const perfect = s.late === 0 && s.absent === 0;
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push("/attendance")} {...m("card press")} style={[styles.card, perfect && styles.perfect]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
        {perfect ? <CupScene size={70} /> : null}
        <View style={{ flex: 1 }}>
          <Text style={{ color: perfect ? "rgba(255,255,255,0.75)" : colors.muted, fontSize: 13 }}>{tr("sum.title", { month: monthTitle(s.month) })}</Text>
          <Text weight="bold" style={{ fontSize: 18, color: perfect ? "#fff" : colors.text, marginTop: 2 }}>
            {perfect ? tr("sum.perfect") : tr("sum.line", { d: s.days, l: s.late })}
          </Text>
        </View>
      </View>
      <View style={styles.stats}>
        <Stat n={String(s.days)} k={tr("sum.days")} on={perfect} />
        <Stat n={String(s.late)} k={tr("sum.late")} on={perfect} warn={s.late > 0} />
        <Stat n={s.lateMin ? fmtMins(s.lateMin) : "0"} k={tr("sum.late_min")} on={perfect} warn={s.lateMin > 0} />
        <Stat n={String(s.absent)} k={tr("sum.absent")} on={perfect} warn={s.absent > 0} />
      </View>
    </Pressable>
  );
}

function Stat({ n, k, on, warn }: { n: string; k: string; on: boolean; warn?: boolean }) {
  return (
    <View style={{ flex: 1, alignItems: "center" }}>
      <Text weight="bold" style={{ fontSize: 17, color: on ? "#fff" : warn ? colors.warning : colors.text }}>
        {n}
      </Text>
      <Text style={{ fontSize: 11, color: on ? "rgba(255,255,255,0.7)" : colors.muted, textAlign: "center" }}>{k}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space(4), marginBottom: space(4), borderWidth: 1, borderColor: colors.border, ...shadow.sm },
  perfect: { backgroundColor: "#2B4A2B", borderColor: "#2B4A2B" },
  stats: { flexDirection: "row", marginTop: space(3), paddingTop: space(3), borderTopWidth: 1, borderTopColor: "rgba(127,127,127,0.18)" },
});
