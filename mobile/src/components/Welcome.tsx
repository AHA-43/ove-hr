import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Text } from "@/components/ui";
import { tr, type Key } from "@/lib/i18n";
import { colors, gradients, radius, space } from "@/lib/theme";

type IconName = React.ComponentProps<typeof Ionicons>["name"];
const SLIDES: { icon: IconName; t: Key; b: Key }[] = [
  { icon: "cafe", t: "wel.t1", b: "wel.b1" },
  { icon: "finger-print", t: "wel.t2", b: "wel.b2" },
  { icon: "document-text", t: "wel.t3", b: "wel.b3" },
  { icon: "shield-checkmark", t: "wel.t4", b: "wel.b4" },
];

/** First launch: three quick slides, then the privacy summary with the one «I agree» that gets recorded. */
export function Welcome({ onAgree }: { onAgree: () => Promise<void> | void }) {
  const insets = useSafeAreaInsets();
  const [i, setI] = useState(0);
  const [busy, setBusy] = useState(false);
  const last = i === SLIDES.length - 1;
  const s = SLIDES[i]!;
  async function agree() {
    setBusy(true);
    try {
      await onAgree();
    } finally {
      setBusy(false);
    }
  }
  return (
    <LinearGradient colors={gradients.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.root, { paddingTop: insets.top + space(4), paddingBottom: insets.bottom + space(5) }]}>
      <View style={styles.top}>
        {!last ? (
          <Pressable accessibilityRole="button" onPress={() => setI(SLIDES.length - 1)} hitSlop={12}>
            <Text style={{ color: "rgba(255,255,255,0.75)", fontSize: 15 }}>{tr("wel.skip")}</Text>
          </Pressable>
        ) : (
          <View />
        )}
      </View>
      <View style={styles.center}>
        <View style={styles.iconWrap}>
          <Ionicons name={s.icon} size={64} color={colors.olive} />
        </View>
        <Text weight="bold" style={styles.title}>
          {tr(s.t)}
        </Text>
        <Text style={styles.body}>{tr(s.b)}</Text>
        {last ? (
          <Pressable accessibilityRole="link" onPress={() => router.push("/privacy")} hitSlop={8} style={{ marginTop: space(4) }}>
            <Text weight="medium" style={{ color: colors.olive, textDecorationLine: "underline" }}>
              {tr("wel.policy")}
            </Text>
          </Pressable>
        ) : null}
      </View>
      <View style={styles.dots}>
        {SLIDES.map((_, k) => (
          <View key={k} style={[styles.dot, k === i && styles.dotOn]} />
        ))}
      </View>
      <View style={{ paddingHorizontal: space(5) }}>
        {last ? (
          <Button title={tr("wel.agree")} icon="checkmark-circle" onPress={agree} loading={busy} />
        ) : (
          <Button title={tr("wel.next")} icon="arrow-forward" onPress={() => setI(i + 1)} />
        )}
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: { flexDirection: "row", justifyContent: "flex-end", paddingHorizontal: space(5), minHeight: 28 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: space(7) },
  iconWrap: { width: 128, height: 128, borderRadius: 40, backgroundColor: "rgba(255,255,255,0.08)", alignItems: "center", justifyContent: "center", marginBottom: space(6) },
  title: { color: "#fff", fontSize: 28, textAlign: "center", marginBottom: space(3) },
  body: { color: "rgba(255,255,255,0.85)", fontSize: 17, lineHeight: 28, textAlign: "center" },
  dots: { flexDirection: "row", gap: 8, justifyContent: "center", marginBottom: space(5) },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.3)" },
  dotOn: { width: 26, backgroundColor: colors.olive },
});
