import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { alertBox } from "@/components/Dialog";
import { ListRow, Text } from "@/components/ui";
import { friendlyError } from "@/lib/api";
import { tr } from "@/lib/i18n";
import { colors, gradients, radius, shadow, space } from "@/lib/theme";
import { enablePush, pushState, sendTestPush, type PushState } from "@/lib/webpush";

const LATER_KEY = "ove.pushLater";
const LATER_MS = 3 * 864e5;
function snoozed() {
  try {
    return Date.now() - Number(window.localStorage.getItem(LATER_KEY) || 0) < LATER_MS;
  } catch {
    return false;
  }
}

/** Home card asking to turn on phone notifications (web / home-screen app only). */
export function PushCard() {
  const [state, setState] = useState<PushState>(pushState);
  const [hidden, setHidden] = useState(snoozed);
  const [busy, setBusy] = useState(false);
  if (state !== "default" || hidden) return null;

  async function enable() {
    setBusy(true);
    try {
      const s = await enablePush();
      setState(s);
      if (s === "granted") alertBox(tr("push.title"), tr("push.on") + " ✅");
      else if (s === "denied") alertBox(tr("push.title"), tr("push.denied"));
    } catch {
      alertBox(tr("push.title"), tr("push.failed"));
    } finally {
      setBusy(false);
    }
  }
  function later() {
    try {
      window.localStorage.setItem(LATER_KEY, String(Date.now()));
    } catch {
      /* private mode */
    }
    setHidden(true);
  }

  return (
    <LinearGradient colors={gradients.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.card}>
      <View style={styles.row}>
        <View style={styles.bell}>
          <Ionicons name="notifications" size={24} color={colors.primaryDark} />
        </View>
        <View style={{ flex: 1 }}>
          <Text weight="bold" style={{ color: "#fff", fontSize: 17 }}>
            {tr("push.cta_title")}
          </Text>
          <Text style={{ color: "rgba(255,255,255,0.78)", fontSize: 14, marginTop: 2 }}>{tr("push.cta_hint")}</Text>
        </View>
      </View>
      <View style={[styles.row, { marginTop: space(4) }]}>
        <Pressable accessibilityRole="button" onPress={enable} disabled={busy} style={[styles.btn, { backgroundColor: "#fff", flex: 1 }]}>
          {busy ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <Text weight="bold" style={{ color: colors.primary }}>
              {tr("push.enable")}
            </Text>
          )}
        </Pressable>
        <Pressable accessibilityRole="button" onPress={later} style={[styles.btn, { paddingHorizontal: space(5) }]}>
          <Text weight="medium" style={{ color: "rgba(255,255,255,0.85)" }}>
            {tr("push.later")}
          </Text>
        </Pressable>
      </View>
    </LinearGradient>
  );
}

/** Profile row: shows the state; tap to turn on, or to send yourself a test once it is on. */
export function PushRow({ first }: { first?: boolean }) {
  const [state, setState] = useState<PushState>(pushState);
  if (state === "unsupported") return null;
  const on = state === "granted";
  async function press() {
    try {
      if (state === "install") return alertBox(tr("push.title"), tr("push.install"));
      if (state === "denied") return alertBox(tr("push.title"), tr("push.denied"));
      if (state === "default") {
        const s = await enablePush();
        setState(s);
        if (s === "denied") alertBox(tr("push.title"), tr("push.denied"));
        return;
      }
      await sendTestPush();
      alertBox(tr("push.test"), tr("push.test_sent"));
    } catch (e) {
      alertBox(tr("push.title"), state === "granted" ? friendlyError(e) : tr("push.failed"));
    }
  }
  return (
    <ListRow
      first={first}
      icon={on ? "notifications" : "notifications-off"}
      label={on ? `${tr("push.title")} · ${tr("push.on")}` : `${tr("push.title")} · ${tr("push.off")}`}
      tone={on ? { fg: colors.success, bg: colors.successBg } : { fg: colors.warning, bg: colors.warningBg }}
      value={on ? tr("push.test") : tr("push.enable")}
      onPress={press}
    />
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: space(5), marginBottom: space(3), ...shadow.md },
  row: { flexDirection: "row", alignItems: "center", gap: space(3) },
  bell: { width: 48, height: 48, borderRadius: 18, backgroundColor: colors.olive, alignItems: "center", justifyContent: "center" },
  btn: { minHeight: 46, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
});
