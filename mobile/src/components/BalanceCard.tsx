import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Text } from "@/components/ui";
import type { LeaveBalance } from "@/lib/api";
import { shortDate } from "@/lib/dates";
import { tr } from "@/lib/i18n";
import { colors, gradients, radius, shadow, space } from "@/lib/theme";

const fmt = (n: number) => (Math.round(n * 10) / 10).toString();

/** Days still to accrue until 31 Dec at the current yearly rate. */
export function projectedYearEnd(b: LeaveBalance, now = new Date()) {
  const end = new Date(now.getFullYear(), 11, 31);
  const left = Math.max(0, Math.round((end.getTime() - now.getTime()) / 864e5));
  return (b.balance ?? 0) + (b.rate * left) / 365;
}

const R = 80;
const arc = (frac: number) => {
  const a = Math.PI * (1 - Math.max(0, Math.min(1, frac)));
  const x = 100 + R * Math.cos(a);
  const y = 96 - R * Math.sin(a);
  return `M ${100 - R} 96 A ${R} ${R} 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)}`;
};

/** Eases a number from 0 up to `to` (ease-out cubic). */
function useCountUp(to: number, ms = 1100) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (typeof requestAnimationFrame === "undefined") return setV(to);
    let raf = 0;
    const t0 = Date.now();
    const step = () => {
      const k = Math.min(1, (Date.now() - t0) / ms);
      setV(to * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return v;
}

function Gauge({ value: target, max, label }: { value: number; max: number; label: string }) {
  const value = useCountUp(target);
  const frac = max > 0 ? value / max : 0;
  return (
    <View style={{ alignItems: "center", marginTop: space(2) }}>
      <Svg width={220} height={116} viewBox="0 0 200 106">
        <Path d={arc(1)} stroke="rgba(255,255,255,0.14)" strokeWidth={16} strokeLinecap="round" fill="none" />
        {frac > 0 ? <Path d={arc(frac)} stroke={colors.olive} strokeWidth={16} strokeLinecap="round" fill="none" /> : null}
      </Svg>
      <View style={{ position: "absolute", bottom: 4, alignItems: "center" }}>
        <Text weight="bold" style={{ color: "#fff", fontSize: 38, lineHeight: 44 }}>
          {fmt(value)}
        </Text>
        <Text style={{ color: "rgba(255,255,255,0.7)", fontSize: 13 }}>{label}</Text>
      </View>
    </View>
  );
}

/** Annual-leave balance, computed by the server (014_accounts_leave_balance.sql). */
export function BalanceCard({ b }: { b: LeaveBalance }) {
  if (b.balance === null) {
    return (
      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        <View style={styles.row}>
          <Ionicons name="information-circle" size={22} color={colors.info} />
          <Text style={{ flex: 1, color: colors.muted }}>{tr("bal.unknown")}</Text>
        </View>
      </View>
    );
  }
  const after = b.balance - b.pending;
  const proj = projectedYearEnd(b);
  const stats: [string, string][] = [
    [tr("bal.accrued"), fmt((b.opening ?? 0) + (b.accrued ?? 0))],
    [tr("bal.used"), fmt(b.used ?? 0)],
    [tr("bal.pending"), fmt(b.pending)],
    [tr("bal.year_end"), fmt(proj)],
  ];
  return (
    <LinearGradient colors={gradients.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.card}>
      <View style={styles.orb} />
      <View style={styles.row}>
        <Text style={{ flex: 1, color: "rgba(255,255,255,0.75)", fontSize: 14 }}>{tr("bal.title")}</Text>
        <View style={styles.rateChip}>
          <Ionicons name="airplane" size={14} color={colors.primaryDark} />
          <Text weight="bold" style={{ color: colors.primaryDark, fontSize: 12 }}>
            {tr("bal.rate", { n: b.rate })}
          </Text>
        </View>
      </View>
      <Gauge value={b.balance} max={proj} label={tr("bal.unit_avail")} />
      {b.pending > 0 ? (
        <Text style={{ color: colors.olive, fontSize: 13, textAlign: "center", marginTop: space(1) }}>{tr("bal.after_pending", { n: fmt(after) })}</Text>
      ) : null}
      <View style={styles.stats}>
        {stats.map(([k, v]) => (
          <View key={k} style={styles.stat}>
            <Text weight="bold" style={{ color: "#fff", fontSize: 18 }}>
              {v}
            </Text>
            <Text style={{ color: "rgba(255,255,255,0.65)", fontSize: 12 }}>{k}</Text>
          </View>
        ))}
      </View>
      {b.since ? (
        <Text style={{ color: "rgba(255,255,255,0.5)", fontSize: 11, marginTop: space(3) }}>
          {tr("bal.since", { date: shortDate(b.since.slice(0, 10)) + " " + b.since.slice(0, 4) })}
        </Text>
      ) : null}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: space(5), marginBottom: space(4), overflow: "hidden", ...shadow.md },
  orb: { position: "absolute", width: 200, height: 200, borderRadius: 100, top: -90, end: -60, backgroundColor: "rgba(169,183,138,0.14)" },
  row: { flexDirection: "row", alignItems: "flex-start", gap: space(3) },
  rateChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.olive,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  stats: {
    flexDirection: "row",
    marginTop: space(4),
    paddingTop: space(3),
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.12)",
  },
  stat: { flex: 1, alignItems: "center" },
});
