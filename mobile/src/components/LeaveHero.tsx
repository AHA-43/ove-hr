import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "@/components/ui";
import { tr } from "@/lib/i18n";
import { colors, radius, shadow, space } from "@/lib/theme";

const fmt = (n: number) => (Math.round(n * 10) / 10).toString();

/** Glides a number to its new value (so the balance visibly moves as the dates change). */
function useTween(to: number, ms = 450) {
  const [v, setV] = useState(to);
  const from = useRef(to);
  useEffect(() => {
    if (typeof requestAnimationFrame === "undefined") return;
    const a = from.current;
    const t0 = Date.now();
    let raf = 0;
    const step = () => {
      const k = Math.min(1, (Date.now() - t0) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      const cur = a + (to - a) * e;
      from.current = cur;
      setV(cur);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return v;
}

/** Top of the new-leave screen: what you have, what this request takes, what is left. Live as the dates change. */
export function LeaveHero({ avail, days, pending, annual }: { avail: number; days: number; pending: number; annual: boolean }) {
  const req = annual ? Math.max(days, 0) : 0;
  const left = Math.round((avail - req) * 10) / 10;
  const short = left < 0;
  const shown = useTween(left);
  const scale = Math.max(avail, req, 1);
  const keep = Math.max(0, Math.min(avail, avail - req)) / scale;
  const take = Math.min(req, Math.max(avail, 0)) / scale;
  const over = Math.max(0, req - Math.max(avail, 0)) / scale;
  const pct = (x: number) => `${Math.round(x * 100)}%` as `${number}%`;
  const slide = { transitionProperty: "width", transitionDuration: "380ms", transitionTimingFunction: "cubic-bezier(.2,.8,.2,1)" } as object;
  return (
    <LinearGradient colors={short ? ["#7a2b20", "#4d1a14"] : ["#335833", "#1b351d"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.card}>
      <Text style={{ color: "rgba(255,255,255,0.75)", fontSize: 13 }}>{tr("ln.h_title")}</Text>
      <View style={styles.row}>
        <Text weight="bold" style={{ color: "#fff", fontSize: 44, lineHeight: 50 }}>
          {fmt(avail)}
        </Text>
        <Text style={{ color: "rgba(255,255,255,0.8)", fontSize: 16, marginBottom: 8 }}>{tr("ln.h_unit")}</Text>
        <View style={{ flex: 1 }} />
        {req > 0 ? (
          <View style={styles.pill}>
            <Text weight="bold" style={{ color: colors.primaryDark, fontSize: 13 }}>
              − {fmt(req)} {tr("ln.h_unit")}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.track} accessibilityLabel={`${tr("ln.h_after")}: ${fmt(left)}`}>
        <View style={[{ width: pct(keep), backgroundColor: colors.olive }, slide]} />
        <View style={[{ width: pct(take), backgroundColor: colors.gold }, slide]} />
        <View style={[{ width: pct(over), backgroundColor: "#F0907E" }, slide]} />
      </View>
      <View style={styles.legend}>
        <Text style={{ color: "rgba(255,255,255,0.8)", fontSize: 12 }}>● {tr("ln.h_after")}</Text>
        {req > 0 ? <Text style={{ color: "rgba(255,255,255,0.8)", fontSize: 12 }}>● {tr("ln.h_req")}</Text> : null}
      </View>

      <View style={styles.after}>
        <Text style={{ color: "rgba(255,255,255,0.85)", fontSize: 14 }}>{tr("ln.h_after")}</Text>
        <Text weight="bold" style={{ color: short ? "#FFD2C9" : "#fff", fontSize: 24 }}>
          {fmt(shown)} {tr("ln.h_unit")}
        </Text>
      </View>
      {pending > 0 ? <Text style={{ color: "rgba(255,255,255,0.7)", fontSize: 12, marginTop: space(2) }}>{tr("ln.h_pending", { n: fmt(pending) })}</Text> : null}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.xl, padding: space(5), marginBottom: space(4), ...shadow.md },
  row: { flexDirection: "row", alignItems: "flex-end", gap: space(2), marginTop: 2 },
  pill: { backgroundColor: colors.sand, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4, marginBottom: 8 },
  track: { flexDirection: "row", height: 14, borderRadius: 9, backgroundColor: "rgba(255,255,255,0.14)", overflow: "hidden", marginTop: space(3) },
  legend: { flexDirection: "row", gap: space(4), marginTop: 6 },
  after: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: space(3), paddingTop: space(3), borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.16)" },
});
