import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { tr } from "@/lib/i18n";
import { haptic, m } from "@/lib/motion";
import { PunchError, punchNow, punchStatus, punchSupported, registerPhone } from "@/lib/punch";
import { colors, radius, shadow, space } from "@/lib/theme";

type Msg = { ok: boolean; text: string } | null;
const ERR: Record<string, "pu.e_outside" | "pu.e_acc" | "pu.e_loc" | "pu.e_loc_denied" | "pu.e_cancel" | "pu.e_other_phone" | "pu.e_unsupported" | "pu.e_server"> = {
  OUTSIDE: "pu.e_outside",
  LOW_ACCURACY: "pu.e_acc",
  LOCATION: "pu.e_loc",
  LOCATION_DENIED: "pu.e_loc_denied",
  CANCELLED: "pu.e_cancel",
  NotAllowedError: "pu.e_cancel",
  OTHER_PHONE: "pu.e_other_phone",
  UNSUPPORTED: "pu.e_unsupported",
};
const hm = (ts?: string) => {
  if (!ts) return "";
  let h = +ts.slice(11, 13);
  const mm = ts.slice(14, 16);
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${mm} ${ap}`;
};

/** Home: punch with fingerprint / Face ID when HR enabled app punching for the employee's branch. */
export function PunchCard() {
  const { profile } = useAuth();
  const [st, setSt] = useState<{ enabled: boolean; registered: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const load = useCallback(() => {
    if (!punchSupported()) return;
    punchStatus()
      .then((s) => setSt({ enabled: s.enabled, registered: s.registered }))
      .catch(() => setSt(null));
  }, []);
  useEffect(load, [load]);
  if (!st?.enabled) return null;

  const fail = (e: unknown) => {
    const code = e instanceof PunchError ? e.code : (e as { name?: string })?.name || "";
    const key = ERR[code] || "pu.e_server";
    const info = e instanceof PunchError ? e.info : {};
    setMsg({ ok: false, text: tr(key, { d: String(info.distance ?? ""), r: String(info.radius ?? "") }) });
    haptic(40);
  };
  async function register() {
    setBusy(true);
    setMsg(null);
    try {
      await registerPhone(profile?.name || "");
      setSt({ enabled: true, registered: true });
      setMsg({ ok: true, text: tr("pu.registered") });
    } catch (e) {
      if (e instanceof PunchError && e.code === "ALREADY_REGISTERED") setMsg({ ok: false, text: tr("pu.e_other_phone") });
      else fail(e);
    } finally {
      setBusy(false);
    }
  }
  async function punch() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await punchNow();
      haptic(20);
      setMsg({ ok: true, text: tr(r.dup ? "pu.dup" : "pu.done", { t: hm(r.ts) }) });
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View {...m("card")} style={styles.card}>
      <Pressable
        {...m("press")}
        accessibilityRole="button"
        disabled={busy}
        onPress={st.registered ? punch : register}
        style={[styles.btn, !st.registered && { backgroundColor: colors.gold }]}
      >
        {busy ? <ActivityIndicator color="#fff" /> : <Ionicons name={st.registered ? "finger-print" : "phone-portrait-outline"} size={26} color="#fff" />}
        <View style={{ flex: 1 }}>
          <Text weight="bold" style={{ color: "#fff", fontSize: 18 }}>
            {busy ? tr("pu.checking") : st.registered ? tr("pu.btn") : tr("pu.setup")}
          </Text>
          <Text style={{ color: "rgba(255,255,255,0.8)", fontSize: 13 }}>{st.registered ? tr("pu.hint") : tr("pu.setup_hint")}</Text>
        </View>
      </Pressable>
      {msg ? (
        <View style={[styles.msg, { backgroundColor: msg.ok ? colors.successBg : colors.dangerBg }]} accessibilityLiveRegion="polite">
          <Ionicons name={msg.ok ? "checkmark-circle" : "alert-circle"} size={18} color={msg.ok ? colors.success : colors.danger} />
          <Text weight="medium" style={{ flex: 1, color: msg.ok ? colors.success : colors.danger, fontSize: 14 }}>
            {msg.text}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: space(4) },
  btn: { flexDirection: "row", alignItems: "center", gap: space(3), backgroundColor: "#2B4A2B", borderRadius: radius.lg, padding: space(4), ...shadow.md },
  msg: { flexDirection: "row", alignItems: "center", gap: space(2), borderRadius: radius.md, padding: space(3), marginTop: space(2) },
});
