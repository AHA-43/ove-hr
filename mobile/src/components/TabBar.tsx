import { Ionicons } from "@expo/vector-icons";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/components/ui";
import { colors, shadow } from "@/lib/theme";
import { haptic, m } from "@/lib/motion";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

const ICONS: Record<string, [IconName, IconName]> = {
  index: ["home-outline", "home"],
  schedule: ["calendar-outline", "calendar"],
  leave: ["document-text-outline", "document-text"],
  notifications: ["notifications-outline", "notifications"],
  profile: ["person-outline", "person"],
};

/** Floating pill tab bar: the active tab gets a filled green capsule behind its icon. */
export function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      <View style={styles.bar}>
        {state.routes.map((route, i) => {
          const focused = state.index === i;
          const opts = descriptors[route.key].options;
          const label = typeof opts.title === "string" ? opts.title : route.name;
          const [off, on] = ICONS[route.name] ?? ["ellipse-outline", "ellipse"];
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
              <View key={focused ? "on" : "off"} {...(focused ? m("tab") : {})} style={[styles.pill, focused && styles.pillOn]}>
                <Ionicons name={focused ? on : off} size={22} color={focused ? colors.onPrimary : colors.muted} />
                {badge ? (
                  <View style={styles.badge}>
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
    backgroundColor: Platform.OS === "web" ? "rgba(255,255,255,0.92)" : colors.surface,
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
  pillOn: { backgroundColor: colors.primary, ...shadow.glow },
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
