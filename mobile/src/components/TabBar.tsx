import { Ionicons } from "@/components/Icon";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { accentFor, Text } from "@/components/ui";
import { OveIcon, type OveIconName } from "@/components/OveIcon";
import { colors, isDark, shadow } from "@/lib/theme";
import { haptic, m } from "@/lib/motion";
import { isRtl } from "@/lib/i18n";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

const ICONS: Record<string, OveIconName> = { index: "home", schedule: "schedule", leave: "requests", notifications: "bell", profile: "profile" };

/** Floating pill tab bar: the active tab gets a filled green capsule behind its icon. */
export function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const [w, setW] = useState(0);
  const n = state.routes.length;
  const itemW = w > 0 ? (w - 12) / n : 0;
  const x = w > 0 ? (isRtl() ? w - 6 - (state.index + 1) * itemW : 6 + state.index * itemW) + (itemW - 54) / 2 : 0;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      <View style={styles.bar} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {w > 0 ? <View pointerEvents="none" style={[styles.slider, { transform: [{ translateX: x }] } as object]} /> : null}
        {state.routes.map((route, i) => {
          const focused = state.index === i;
          const opts = descriptors[route.key].options;
          const label = typeof opts.title === "string" ? opts.title : route.name;
          const ic = ICONS[route.name] ?? "cup";
          const badge = focused ? undefined : opts.tabBarBadge;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
              {...m("press")}
              onPress={() => {
                haptic(6);
                const e = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
                if (!focused && !e.defaultPrevented) navigateToTab(route.key);
              }}
              style={styles.item}
            >
              <View key={focused ? "on" : "off"} {...(focused ? m("tab") : {})} style={styles.pill}>
                <OveIcon name={ic} size={24} color={focused ? colors.onPrimary : colors.muted} accent={focused ? colors.olive : accentFor(colors.muted)} />
                {badge ? (
                  <View {...m("glow")} style={styles.badge}>
                    <Text weight="bold" style={styles.badgeText}>
                      {String(badge)}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text
                weight={focused ? "bold" : "medium"}
                numberOfLines={1}
                style={[styles.label, { color: focused ? colors.primary : colors.muted }]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 0, right: 0, bottom: 0, alignItems: "center", paddingHorizontal: 12 },
  bar: {
    flexDirection: "row",
    width: "100%",
    maxWidth: 520,
    backgroundColor: Platform.OS === "web" ? (isDark ? "rgba(22,37,26,0.92)" : "rgba(255,255,255,0.92)") : colors.surface,
    borderRadius: 28,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: "rgba(22,41,26,0.06)",
    ...shadow.lg,
    ...(Platform.OS === "web" ? ({ backdropFilter: "blur(16px)" } as object) : null),
  },
  item: { flex: 1, alignItems: "center", gap: 3, minHeight: 52 },
  pill: {
    width: 54,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web" ? ({ transitionDuration: "200ms", transitionProperty: "background-color" } as object) : null),
  },
  slider: {
    position: "absolute",
    top: 8,
    left: 0,
    width: 54,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primary,
    ...shadow.glow,
    ...(Platform.OS === "web" ? ({ transition: "transform .38s cubic-bezier(.3,1.35,.5,1)" } as object) : null),
  },
  label: { fontSize: 11 },
  badge: {
    position: "absolute",
    top: -3,
    end: 6,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.danger,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.surface,
  },
  badgeText: { color: "#fff", fontSize: 10, lineHeight: 12 },
});
