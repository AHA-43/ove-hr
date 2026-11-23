import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, View } from "react-native";
import { Text } from "@/components/ui";
import type { LeaveBalance } from "@/lib/api";
import { shortDate } from "@/lib/dates";
import { tr } from "@/lib/i18n";
import { colors, gradients, radius, shadow, space } from "@/lib/theme";

const fmt = (n: number) => (Math.round(n * 10) / 10).toString();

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
  const stats: [string, string][] = [
    [tr("bal.accrued"), fmt((b.opening ?? 0) + (b.accrued ?? 0))],
    [tr("bal.used"), fmt(b.used ?? 0)],
    [tr("bal.pending"), fmt(b.pending)],
  ];
  return (
    <LinearGradient colors={gradients.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.card}>
      <View style={styles.orb} />
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: "rgba(255,255,255,0.7)", fontSize: 14 }}>{tr("bal.title")}</Text>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: 2 }}>
            <Text weight="bold" style={{ color: "#fff", fontSize: 40, lineHeight: 48 }}>
              {fmt(b.balance)}
            </Text>
            <Text weight="medium" style={{ color: "rgba(255,255,255,0.8)", fontSize: 16 }}>
              {tr("bal.unit")}
            </Text>
          </View>
          {b.pending > 0 ? (
            <Text style={{ color: colors.olive, fontSize: 13 }}>{tr("bal.after_pending", { n: fmt(after) })}</Text>
          ) : null}
        </View>
        <View style={styles.rateChip}>
          <Ionicons name="airplane" size={14} color={colors.primaryDark} />
          <Text weight="bold" style={{ color: colors.primaryDark, fontSize: 12 }}>
            {tr("bal.rate", { n: b.rate })}
          </Text>
        </View>
      </View>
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
