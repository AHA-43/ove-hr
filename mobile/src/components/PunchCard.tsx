import { Ionicons } from "@/components/Icon";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { tr } from "@/lib/i18n";
import { m, punchFeedback } from "@/lib/motion";
import { router } from "expo-router";
import { PunchError, locationGranted, punchNow, punchStatus, punchSupported, registerPhone, whereAmI, type PunchKind, type PunchToday, type Where } from "@/lib/punch";
import { colors, radius, shadow, space } from "@/lib/theme";

type Msg = { ok: boolean; text: string; kind?: PunchKind } | null;
type ErrKey = "pu.e_window_before" | "pu.e_window_after" | "pu.e_window_none" | "pu.e_outside" | "pu.e_acc" | "pu.e_loc" | "pu.e_loc_denied" | "pu.e_cancel" | "pu.e_other_phone" | "pu.e_unsupported" | "pu.e_server" | "pu.e_done" | "pu.e_break_na";
const ERR: Record<string, ErrKey> = {
  OUTSIDE: "pu.e_outside",
  LOW_ACCURACY: "pu.e_acc",
  LOCATION: "pu.e_loc",
  LOCATION_STALE: "pu.e_loc",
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

const nowRiyadh = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 16);
type WinState = "none" | "before" | "open" | "after";
/** The punch window's state right now, from the opening / closing times the server sent. */
const winState = (w?: { state: WinState; opens?: string; closes?: string }): WinState => {
  if (!w || w.state === "none" || !w.opens || !w.closes) return "none";
  const n = nowRiyadh();
  return n < w.opens ? "before" : n > w.closes ? "after" : "open";
};

const minsLeft = (closes: string) => {
  const n = nowRiyadh();
  return Math.round((Date.UTC(+closes.slice(0, 4), +closes.slice(5, 7) - 1, +closes.slice(8, 10), +closes.slice(11, 13), +closes.slice(14, 16)) -
    Date.UTC(+n.slice(0, 4), +n.slice(5, 7) - 1, +n.slice(8, 10), +n.slice(11, 13), +n.slice(14, 16))) / 60000);
};

/** Minutes worked today from the app punches: in → out (or now), minus the break (or the break so far). */
const workedMins = (ps: PunchToday["punches"]) => {
  const get = (k: PunchKind) => ps.find((p) => p.kind === k)?.ts;
  const a = get("in");
  if (!a) return null;
  const toN = (ts: string) => Date.UTC(+ts.slice(0, 4), +ts.slice(5, 7) - 1, +ts.slice(8, 10), +ts.slice(11, 13), +ts.slice(14, 16)) / 60000;
  const now = nowRiyadh();
  const end = get("out") ?? now;
  let w = toN(end) - toN(a);
  const bs = get("break_start");
  if (bs) w -= toN(get("break_end") ?? (get("out") ?? now)) - toN(bs);
  return Math.max(0, Math.round(w));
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
  const [st, setSt] = useState<{ enabled: boolean; registered: boolean; today: PunchToday | null; geo?: { lat: number; lng: number } | null; radius?: number; anyPlace?: boolean } | null>(null);
  const [where, setWhere] = useState<Where | "denied" | "checking" | null>(null);
  const [busy, setBusy] = useState<"" | "main" | "break" | "setup">("");
  const [msg, setMsg] = useState<Msg>(null);
  const [, tick] = useState(0);
  const load = useCallback(() => {
    if (!punchSupported()) return;
    punchStatus()
      .then((s) => setSt({ enabled: s.enabled, registered: s.registered, today: s.today, geo: s.geo ?? null, radius: s.radius, anyPlace: s.anyPlace }))
      .catch(() => setSt(null));
  }, []);
  useEffect(load, [load]);
  // Refresh the break counter every 30 s.
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);
  // "Am I in the branch?" before tapping: checked quietly when location is already allowed, refreshed every minute.
  const checkWhere = useCallback(
    (quiet: boolean) => {
      const g = st?.anyPlace ? null : st?.geo;
      if (!g) return;
      if (!quiet) setWhere("checking");
      whereAmI(g, st?.radius || 100)
        .then(setWhere)
        .catch((e) => setWhere(e instanceof PunchError && e.code === "LOCATION_DENIED" ? "denied" : null));
    },
    [st?.anyPlace, st?.geo, st?.radius],
  );
  useEffect(() => {
    // When there is nothing to punch the line is not shown, so a stale value does no harm.
    if (!st?.enabled || !st.registered || st.anyPlace || !st.geo || st.today?.next === "done") return;
    let alive = true;
    const quiet = () => locationGranted().then((ok) => ok && alive && checkWhere(true));
    quiet();
    const t = setInterval(quiet, 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [st?.enabled, st?.registered, st?.anyPlace, st?.geo, st?.today?.next, checkWhere]);
  if (!st?.enabled) return null;
  const today = st.today;
  const next = today?.next ?? "in";

  const fail = (e: unknown) => {
    const code = e instanceof PunchError ? e.code : (e as { name?: string })?.name || "";
    const info = e instanceof PunchError ? e.info : {};
    let key: ErrKey = ERR[code] || "pu.e_server";
    const win = info.win as { state?: WinState; opens?: string } | null | undefined;
    if (code === "OUTSIDE_WINDOW") key = win?.state === "before" ? "pu.e_window_before" : win?.state === "after" ? "pu.e_window_after" : "pu.e_window_none";
    setMsg({ ok: false, text: tr(key, { d: String(info.distance ?? ""), r: String(info.radius ?? ""), t: hm(win?.opens) }) });
    punchFeedback("error");
    if (code === "ALREADY_DONE" || code === "BREAK_NOT_ALLOWED" || code === "OUTSIDE_WINDOW") load();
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
      punchFeedback(r.dup ? "break" : r.kind === "out" ? "out" : r.kind === "in" ? "in" : "break");
      setSt((s) => (s ? { ...s, today: r.today ?? s.today } : s));
      setMsg({ ok: true, kind: r.kind, text: tr(r.dup ? "pu.dup" : DONE[r.kind], { t: hm(r.ts) }) });
    } catch (e) {
      fail(e);
    } finally {
      setBusy("");
    }
  }

  const ws = winState(today?.win);
  // No shift right now and nothing punched today: the card has nothing to offer.
  if (st.registered && ws === "none" && next !== "done" && !today?.punches?.length) return null;
  const locked = st.registered && next !== "done" && ws !== "open";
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
      ) : locked ? (
        <View style={[styles.btn, { backgroundColor: colors.surfaceAlt, ...shadow.sm }]} accessibilityState={{ disabled: true }}>
          <Ionicons name={ws === "before" ? "time-outline" : "lock-closed-outline"} size={28} color={colors.muted} />
          <View style={{ flex: 1 }}>
            <Text weight="bold" style={{ color: colors.text, fontSize: 17 }}>
              {ws === "before" ? tr("pu.win_before", { t: hm(today?.win?.opens) }) : ws === "after" ? tr("pu.win_after") : tr("pu.e_window_none")}
            </Text>
            {ws === "before" ? <Text style={{ color: colors.muted, fontSize: 13 }}>{tr("pu.win_before_hint", { n: today?.win?.before ?? 60 })}</Text> : null}
          </View>
        </View>
      ) : (
        <Pressable
          {...m(busy ? "press" : "press glow")}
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

      {st.registered && !locked && next !== "done" && st.geo ? (
        where && typeof where === "object" ? (
          <View style={styles.locRow} accessibilityLiveRegion="polite">
            <Ionicons name={where.inside ? "location" : "navigate-outline"} size={16} color={where.inside ? colors.success : colors.warning} />
            <Text weight="medium" style={{ flex: 1, fontSize: 13, color: where.inside ? colors.success : colors.warning }}>
              {where.inside ? tr("pu.loc_in") : where.weak ? tr("pu.loc_weak") : tr("pu.loc_out", { d: String(where.dist), r: String(st.radius || 100) })}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel={tr("pu.loc_check")} onPress={() => checkWhere(false)} hitSlop={10}>
              <Ionicons name="refresh" size={16} color={colors.muted} />
            </Pressable>
          </View>
        ) : where === "checking" ? (
          <Text style={[styles.locText, { color: colors.muted }]}>{tr("pu.loc_checking")}</Text>
        ) : where === "denied" ? (
          <Text style={[styles.locText, { color: colors.warning }]}>{tr("pu.e_loc_denied")}</Text>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => checkWhere(false)} style={styles.locRow}>
            <Ionicons name="location-outline" size={16} color={colors.primary} />
            <Text weight="medium" style={{ fontSize: 13, color: colors.primary }}>
              {tr("pu.loc_check")}
            </Text>
          </Pressable>
        )
      ) : null}

      {st.registered && !locked && today?.win?.closes && next !== "done" && minsLeft(today.win.closes) <= 90 ? (
        <Text style={{ color: colors.muted, fontSize: 13, textAlign: "center", marginTop: space(2) }}>{tr("pu.win_until", { t: hm(today.win.closes) })}</Text>
      ) : null}

      {st.registered && !locked && today?.can_break && next !== "done" ? (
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
      {today?.punches?.length && workedMins(today.punches) !== null ? (
        <Text style={[styles.locText, { color: colors.muted, textAlign: "auto" }]}>
          {tr("pu.worked", { h: String(Math.floor(workedMins(today.punches)! / 60)), m: String(workedMins(today.punches)! % 60) })}
        </Text>
      ) : null}
      {st.registered ? (
        <Pressable accessibilityRole="link" onPress={() => router.push("/punch-request")} style={styles.manual} hitSlop={6}>
          <Ionicons name="help-circle-outline" size={16} color={colors.primary} />
          <Text weight="medium" style={{ fontSize: 13, color: colors.primary }}>
            {tr("pu.manual_link")}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: space(4) },
  toast: { position: "absolute", left: 12, right: 12, zIndex: 100, flexDirection: "row", alignItems: "center", gap: space(3), backgroundColor: "#EAFBF1", borderColor: colors.success, borderWidth: 1.5, borderRadius: radius.md, padding: space(3), ...shadow.lg },
  btn: { flexDirection: "row", alignItems: "center", gap: space(3), borderRadius: radius.lg, padding: space(5), minHeight: 84, ...shadow.md },
  breakBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space(2), marginTop: space(2), paddingVertical: 12, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.primary, backgroundColor: colors.surface },
  breakBar: { flexDirection: "row", alignItems: "center", gap: space(2), backgroundColor: colors.warningBg, borderRadius: radius.md, padding: space(3), marginBottom: space(2) },
  msg: { flexDirection: "row", alignItems: "center", gap: space(2), borderRadius: radius.md, padding: space(3), marginTop: space(2) },
  tl: { flexDirection: "row", flexWrap: "wrap", gap: space(2), marginTop: space(2) },
  locRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: space(2), paddingHorizontal: 2 },
  locText: { fontSize: 13, marginTop: space(2), textAlign: "center" },
  manual: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: space(3), alignSelf: "center", paddingVertical: 4 },
  chip: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.surface, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: colors.border },
});
