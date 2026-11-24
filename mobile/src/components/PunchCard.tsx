import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { tr } from "@/lib/i18n";
import { haptic, m } from "@/lib/motion";
import { PunchError, punchNow, punchStatus, punchSupported, registerPhone, type PunchKind, type PunchToday } from "@/lib/punch";
import { colors, radius, shadow, space } from "@/lib/theme";

type Msg = { ok: boolean; text: string; kind?: PunchKind } | null;
type ErrKey = "pu.e_outside" | "pu.e_acc" | "pu.e_loc" | "pu.e_loc_denied" | "pu.e_cancel" | "pu.e_other_phone" | "pu.e_unsupported" | "pu.e_server" | "pu.e_done" | "pu.e_break_na";
const ERR: Record<string, ErrKey> = {
  OUTSIDE: "pu.e_outside",
  LOW_ACCURACY: "pu.e_acc",
  LOCATION: "pu.e_loc",
  LOCATION_DENIED: "pu.e_loc_denied",
  CANCELLED: "pu.e_cancel",
  NotAllowedError: "pu.e_cancel",
  OTHER_PHONE: "pu.e_other_phone",
  UNSUPPORTED: "pu.e_unsupported",
  ALREADY_DONE: "pu.e_done",
  BREAK_NOT_ALLOWED: "pu.e_break_na",
};
const DONE: Record<PunchKind, "pu.done_in" | "pu.done_out" | "pu.done_bs" | "pu.done_be"> = {
  in: "pu.done_in",
  out: "pu.done_out",
  break_start: "pu.done_bs",
  break_end: "pu.done_be",
};
/** Keeps a time such as "12:00 PM" as one left-to-right unit inside Arabic text (so ranges don't flip). */
const ltr = (x: string) => `\u2066${x}\u2069`;
const hm = (ts?: string) => {
  if (!ts) return "";
  let h = +ts.slice(11, 13);
  const mm = ts.slice(14, 16);
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return ltr(`${h}:${mm} ${ap}`);
};
/** Minutes since a Riyadh-local "YYYY-MM-DDTHH:MM" (the phone's own time zone doesn't matter). */
const minsSince = (ts: string) => {
  const r = new Date(Date.now() + 3 * 3600e3);
  const a = Date.UTC(r.getUTCFullYear(), r.getUTCMonth(), r.getUTCDate(), r.getUTCHours(), r.getUTCMinutes());
  const b = Date.UTC(+ts.slice(0, 4), +ts.slice(5, 7) - 1, +ts.slice(8, 10), +ts.slice(11, 13), +ts.slice(14, 16));
  return Math.max(0, Math.round((a - b) / 60000));
};

/** The day's punches as readable chips: in · break a–b · out. */
function Timeline({ punches }: { punches: PunchToday["punches"] }) {
  const get = (k: PunchKind) => punches.find((p) => p.kind === k)?.ts;
  const items: { icon: React.ComponentProps<typeof Ionicons>["name"]; text: string }[] = [];
  if (get("in")) items.push({ icon: "log-in-outline", text: `${tr("pu.tl_in")} ${hm(get("in"))}` });
  if (get("break_start")) items.push({ icon: "cafe-outline", text: get("break_end") ? `${tr("pu.tl_break")} ${hm(get("break_start"))} – ${hm(get("break_end"))}` : tr("pu.tl_break_open", { a: hm(get("break_start")) }) });
  if (get("out")) items.push({ icon: "log-out-outline", text: `${tr("pu.tl_out")} ${hm(get("out"))}` });
  if (!items.length) return null;
  return (
    <View style={styles.tl} accessibilityLabel={tr("pu.today")}>
      {items.map((x) => (
        <View key={x.text} style={styles.chip}>
          <Ionicons name={x.icon} size={15} color={colors.primary} />
          <Text weight="medium" style={{ fontSize: 13, color: colors.text }}>
            {x.text}
          </Text>
        </View>
      ))}
    </View>
  );
};

/** Green banner at the top of the screen right after a successful punch (closes by itself). */
function Toast({ title, text, onClose }: { title: string; text: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  useEffect(() => {
    const t = setTimeout(onClose, 6500);
    return () => clearTimeout(t);
  }, [onClose, text]);
  return (
    <View
      {...m("sheet")}
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      style={[styles.toast, { top: insets.top + 8 }, Platform.OS === "web" ? ({ position: "fixed" } as object) : null]}
    >
      <Ionicons name="checkmark-circle" size={26} color={colors.success} />
      <View style={{ flex: 1 }}>
        <Text weight="bold" style={{ color: colors.success, fontSize: 17 }}>
          {title}
        </Text>
        <Text style={{ color: colors.success, fontSize: 14 }}>{text}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={tr("common.dismiss")} onPress={onClose} hitSlop={12}>
        <Ionicons name="close" size={20} color={colors.success} />
      </Pressable>
    </View>
  );
}

/** Home: one smart punch button (in → out, or end of break), a small break button, and a clear confirmation. */
export function PunchCard() {
  const { profile } = useAuth();
  const [st, setSt] = useState<{ enabled: boolean; registered: boolean; today: PunchToday | null } | null>(null);
  const [busy, setBusy] = useState<"" | "main" | "break" | "setup">("");
  const [msg, setMsg] = useState<Msg>(null);
  const [, tick] = useState(0);
  const load = useCallback(() => {
    if (!punchSupported()) return;
    punchStatus()
      .then((s) => setSt({ enabled: s.enabled, registered: s.registered, today: s.today }))
      .catch(() => setSt(null));
  }, []);
  useEffect(load, [load]);
  // Refresh the break counter every 30 s.
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);
  if (!st?.enabled) return null;
  const today = st.today;
  const next = today?.next ?? "in";

  const fail = (e: unknown) => {
    const code = e instanceof PunchError ? e.code : (e as { name?: string })?.name || "";
    const info = e instanceof PunchError ? e.info : {};
    setMsg({ ok: false, text: tr(ERR[code] || "pu.e_server", { d: String(info.distance ?? ""), r: String(info.radius ?? "") }) });
    haptic(40);
    if (code === "ALREADY_DONE" || code === "BREAK_NOT_ALLOWED") load();
  };
  async function register() {
    setBusy("setup");
    setMsg(null);
    try {
      await registerPhone(profile?.name || "");
      setSt((s) => (s ? { ...s, registered: true } : s));
      setMsg({ ok: true, text: tr("pu.registered") });
      load();
    } catch (e) {
      if (e instanceof PunchError && e.code === "ALREADY_REGISTERED") setMsg({ ok: false, text: tr("pu.e_other_phone") });
      else fail(e);
    } finally {
      setBusy("");
    }
  }
  async function punch(intent: "main" | "break") {
    setBusy(intent);
    setMsg(null);
    try {
      const r = await punchNow(intent);
      haptic(25);
      setSt((s) => (s ? { ...s, today: r.today ?? s.today } : s));
      setMsg({ ok: true, kind: r.kind, text: tr(r.dup ? "pu.dup" : DONE[r.kind], { t: hm(r.ts) }) });
    } catch (e) {
      fail(e);
    } finally {
      setBusy("");
    }
  }

  const onBreak = next === "break_end";
  const label = next === "in" ? tr("pu.btn_in") : next === "out" ? tr("pu.btn_out") : tr("pu.btn_break_end");
  const bg = onBreak ? colors.gold : next === "out" ? colors.primaryDark : colors.primary;
  const icon: React.ComponentProps<typeof Ionicons>["name"] = onBreak ? "cafe" : "finger-print";

  return (
    <View {...m("card")} style={styles.card}>
      {onBreak && today?.break_since ? (
        <View style={styles.breakBar} accessibilityLiveRegion="polite">
          <Ionicons name="cafe" size={20} color={colors.warning} />
          <Text weight="bold" style={{ color: colors.warning, flex: 1 }}>
            {tr("pu.on_break", { n: minsSince(today.break_since) })}
          </Text>
        </View>
      ) : null}

      {next === "done" ? (
        <View style={[styles.btn, { backgroundColor: colors.successBg }]}>
          <Ionicons name="checkmark-circle" size={28} color={colors.success} />
          <View style={{ flex: 1 }}>
            <Text weight="bold" style={{ color: colors.success, fontSize: 17 }}>
              {tr("pu.day_done")}
            </Text>
            <Text style={{ color: colors.success, fontSize: 13 }}>{tr("pu.day_done_hint")}</Text>
          </View>
        </View>
      ) : (
        <Pressable
          {...m("press")}
          accessibilityRole="button"
          disabled={!!busy}
          onPress={st.registered ? () => punch("main") : register}
          style={[styles.btn, { backgroundColor: st.registered ? bg : colors.gold }]}
        >
          {busy === "main" || busy === "setup" ? <ActivityIndicator color="#fff" /> : <Ionicons name={st.registered ? icon : "phone-portrait-outline"} size={28} color="#fff" />}
          <View style={{ flex: 1 }}>
            <Text weight="bold" style={{ color: "#fff", fontSize: 19 }}>
              {busy ? tr("pu.checking") : st.registered ? label : tr("pu.setup")}
            </Text>
            <Text style={{ color: "rgba(255,255,255,0.85)", fontSize: 13 }}>{st.registered ? tr("pu.hint") : tr("pu.setup_hint")}</Text>
          </View>
        </Pressable>
      )}

      {st.registered && today?.can_break && next !== "done" ? (
        <Pressable {...m("press")} accessibilityRole="button" disabled={!!busy} onPress={() => punch("break")} style={styles.breakBtn}>
          {busy === "break" ? <ActivityIndicator color={colors.primary} /> : <Ionicons name="cafe-outline" size={20} color={colors.primary} />}
          <Text weight="bold" style={{ color: colors.primary }}>
            {tr("pu.btn_break")}
          </Text>
        </Pressable>
      ) : null}

      {msg?.ok ? <Toast title={tr("pu.toast_title")} text={msg.text} onClose={() => setMsg(null)} /> : null}
      {msg && !msg.ok ? (
        <View {...m("sheet")} style={[styles.msg, { backgroundColor: colors.dangerBg }]} accessibilityLiveRegion="polite" accessibilityRole="alert">
          <Ionicons name="alert-circle" size={20} color={colors.danger} />
          <Text weight="medium" style={{ flex: 1, color: colors.danger, fontSize: 14 }}>
            {msg.text}
          </Text>
        </View>
      ) : null}

      {today?.punches?.length ? <Timeline punches={today.punches} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: space(4) },
  toast: { position: "absolute", left: 12, right: 12, zIndex: 100, flexDirection: "row", alignItems: "center", gap: space(3), backgroundColor: "#EAFBF1", borderColor: colors.success, borderWidth: 1.5, borderRadius: radius.md, padding: space(3), ...shadow.lg },
  btn: { flexDirection: "row", alignItems: "center", gap: space(3), borderRadius: radius.lg, padding: space(4), ...shadow.md },
  breakBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space(2), marginTop: space(2), paddingVertical: 12, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.primary, backgroundColor: colors.surface },
  breakBar: { flexDirection: "row", alignItems: "center", gap: space(2), backgroundColor: colors.warningBg, borderRadius: radius.md, padding: space(3), marginBottom: space(2) },
  msg: { flexDirection: "row", alignItems: "center", gap: space(2), borderRadius: radius.md, padding: space(3), marginTop: space(2) },
  tl: { flexDirection: "row", flexWrap: "wrap", gap: space(2), marginTop: space(2) },
  chip: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.surface, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: colors.border },
});
