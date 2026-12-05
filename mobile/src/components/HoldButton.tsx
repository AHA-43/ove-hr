import { Ionicons } from "@/components/Icon";
import { useRef, useState } from "react";
import { Animated, Platform, Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/components/ui";
import { toast } from "@/components/Toast";
import { haptic, hapticOk } from "@/lib/motion";
import { tr } from "@/lib/i18n";
import { colors, radius, space } from "@/lib/theme";

/**
 * Hold to confirm (for the few actions that deserve a pause, like signing out): a coloured fill grows while the finger
 * stays down and the action runs when it is full. A quick tap only shows a hint, so nothing happens by accident.
 */
export function HoldButton({ label, icon, onConfirm, ms = 900, disabled }: { label: string; icon: React.ComponentProps<typeof Ionicons>["name"]; onConfirm: () => void; ms?: number; disabled?: boolean }) {
  const [fill] = useState(() => new Animated.Value(0));
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const anim = useRef<Animated.CompositeAnimation | undefined>(undefined);

  const start = () => {
    if (disabled) return;
    haptic(8);
    anim.current = Animated.timing(fill, { toValue: 1, duration: ms, useNativeDriver: false });
    anim.current.start();
    timer.current = setTimeout(() => {
      timer.current = undefined;
      hapticOk();
      onConfirm();
      fill.setValue(0);
    }, ms);
  };
  const stop = () => {
    const held = timer.current !== undefined;
    clearTimeout(timer.current);
    timer.current = undefined;
    anim.current?.stop();
    Animated.timing(fill, { toValue: 0, duration: 180, useNativeDriver: false }).start();
    if (held) toast(tr("common.hold_hint"));
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${tr("common.hold_hint")}`}
      accessibilityHint={tr("common.hold_hint")}
      disabled={disabled}
      onPressIn={start}
      onPressOut={stop}
      style={styles.btn}
      {...(Platform.OS === "web" ? ({ onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault() } as object) : null)}
    >
      <Animated.View pointerEvents="none" style={[styles.fill, { width: fill.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }]} />
      <View style={styles.row} pointerEvents="none">
        <Ionicons name={icon} size={22} color={colors.danger} />
        <Text weight="bold" style={{ color: colors.danger, flex: 1 }}>
          {label}
        </Text>
        <Text style={{ color: colors.danger, fontSize: 12, opacity: 0.8 }}>{tr("common.hold")}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { minHeight: 56, borderRadius: radius.lg, overflow: "hidden", justifyContent: "center", backgroundColor: colors.dangerBg },
  fill: { position: "absolute", top: 0, bottom: 0, start: 0, backgroundColor: "rgba(200,60,50,0.22)" },
  row: { flexDirection: "row", alignItems: "center", gap: space(3), paddingHorizontal: space(4) },
});
