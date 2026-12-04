import { Ionicons } from "@/components/Icon";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, PanResponder, Platform, StyleSheet, View } from "react-native";
import { haptic } from "@/lib/motion";
import { colors, radius } from "@/lib/theme";

const GO = 96; // pixels past which letting go commits the action

/**
 * Swipe a card sideways (either direction) to run `onAction` (e.g. cancel). The card follows the finger with a
 * little resistance, a red layer with an icon fades in behind it, a tick of haptic marks the point of no return,
 * and letting go early springs it back. Vertical scrolling is never captured. The visible button stays as the fallback.
 */
export function Swipeable({ children, onAction, enabled = true, icon = "trash-outline" }: { children: ReactNode; onAction: () => void; enabled?: boolean; icon?: React.ComponentProps<typeof Ionicons>["name"] }) {
  const [x] = useState(() => new Animated.Value(0));
  const armed = useRef(false);
  const [dir, setDir] = useState(1);
  const act = useRef(onAction);
  useEffect(() => {
    act.current = onAction;
  });

  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6,
      onPanResponderMove: (_, g) => {
        const d = g.dx * (Math.abs(g.dx) > GO ? 0.55 : 1); // resistance after the threshold
        x.setValue(d);
        setDir(g.dx >= 0 ? 1 : -1);
        const now = Math.abs(g.dx) >= GO;
        if (now !== armed.current) {
          armed.current = now;
          if (now) haptic(14);
        }
      },
      onPanResponderRelease: (_, g) => {
        const go = Math.abs(g.dx) >= GO;
        armed.current = false;
        Animated.spring(x, { toValue: 0, useNativeDriver: Platform.OS !== "web", friction: 7, tension: 90 }).start();
        if (go) act.current();
      },
      onPanResponderTerminate: () => {
        armed.current = false;
        Animated.spring(x, { toValue: 0, useNativeDriver: Platform.OS !== "web" }).start();
      },
    }),
  );

  if (!enabled) return <>{children}</>;
  const opacity = x.interpolate({ inputRange: [-GO, -20, 0, 20, GO], outputRange: [1, 0.3, 0, 0.3, 1], extrapolate: "clamp" });
  const scale = x.interpolate({ inputRange: [-GO, -30, 0, 30, GO], outputRange: [1.15, 0.8, 0.6, 0.8, 1.15], extrapolate: "clamp" });
  return (
    <View style={styles.wrap}>
      <Animated.View pointerEvents="none" style={[styles.bg, { opacity, justifyContent: "center", alignItems: dir > 0 ? "flex-start" : "flex-end" }]}>
        <Animated.View style={{ transform: [{ scale }], marginHorizontal: 26 }}>
          <Ionicons name={icon} size={28} color={colors.danger} />
        </Animated.View>
      </Animated.View>
      <Animated.View style={{ transform: [{ translateX: x }] }} {...pan.panHandlers}>
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "relative" },
  bg: { position: "absolute", top: 0, bottom: 0, start: 0, end: 0, backgroundColor: colors.dangerBg, borderRadius: radius.lg },
});
