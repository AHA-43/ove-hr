// A small celebration for good news (leave / advance approved, salary paid):
// brand-coloured dots rain down and a card pops up. Shown once per notification.
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, View } from "react-native";
import { Button, Text } from "@/components/ui";
import { CupScene } from "@/components/CupArt";
import { localizeNotification, type AppNotification } from "@/lib/api";
import { tr } from "@/lib/i18n";
import { haptic, m } from "@/lib/motion";
import { targetOf } from "@/lib/notifText";
import { colors, radius, shadow, space } from "@/lib/theme";

export const HAPPY = new Set(["leave_approved", "advance_approved", "payslip", "perm_approved", "letter_ready", "swap_approved", "birthday", "anniversary", "occasion", "kudos", "welcome"]);
const KEY = "ove.celebrated";
const seen = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
};

export function Celebrate({ notes }: { notes: AppNotification[] }) {
  const [n, setN] = useState<AppNotification | null>(null);
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const done = seen();
    const recent = Date.now() - 7 * 864e5;
    const hit = notes.find((x) => HAPPY.has(x.kind) && !x.read_at && !done.includes(x.id) && +new Date(x.created_at) > recent);
    if (hit) {
      setN(hit);
    }
  }, [notes]);
  if (!n) return null;
  const close = (go?: boolean) => {
    try {
      localStorage.setItem(KEY, JSON.stringify([...seen(), n.id].slice(-50)));
    } catch {
      /* private mode */
    }
    setN(null);
    if (go) router.navigate(targetOf(n.kind) as never);
  };
  const text = localizeNotification(n);
  const bits = Array.from({ length: 34 }, (_, i) => i);
  const palette = [colors.olive, colors.accent, colors.gold, colors.primary, "#F6EBCB"];
  return (
    <Modal transparent visible animationType="fade" onRequestClose={() => close()}>
      <Pressable style={styles.back} onPress={() => close()} accessibilityLabel={tr("common.dismiss")}>
        {bits.map((i) => (
          <View
            key={i}
            {...m("fall")}
            style={[
              styles.bit,
              {
                left: `${(i * 37) % 100}%`,
                width: 8 + (i % 3) * 3,
                height: 8 + (i % 3) * 3,
                backgroundColor: palette[i % palette.length],
                borderRadius: i % 4 === 0 ? 2 : 99,
              },
              { animationDuration: `${2.2 + (i % 5) * 0.35}s`, animationDelay: `${(i % 9) * 0.12}s` } as object,
            ]}
          />
        ))}
      </Pressable>
      <View style={styles.wrap} pointerEvents="box-none">
        <View {...m("sheet")} style={styles.card} accessibilityRole="alert">
          <CupScene size={120} />
          <Text weight="bold" style={{ fontSize: 22, textAlign: "center", marginTop: space(1) }}>
            {tr("cel.title")}
          </Text>
          <Text weight="medium" style={{ fontSize: 16, textAlign: "center", color: colors.primary, marginTop: space(1) }}>
            {text.title}
          </Text>
          {text.body ? <Text style={{ textAlign: "center", color: colors.muted, marginTop: 4 }}>{text.body}</Text> : null}
          <View style={{ alignSelf: "stretch", marginTop: space(4), gap: space(2) }}>
            <Button title={tr("cel.view")} onPress={() => close(true)} />
            <Button title={tr("cel.close")} variant="outline" onPress={() => close()} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  back: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(15,31,18,0.45)", overflow: "hidden" },
  bit: { position: "absolute", top: 0 },
  wrap: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", padding: space(6) },
  card: { width: "100%", maxWidth: 380, backgroundColor: colors.surface, borderRadius: radius.xl, padding: space(6), alignItems: "center", ...shadow.lg },
});
