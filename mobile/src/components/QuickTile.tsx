import { Ionicons } from "@expo/vector-icons";
import { router, type Href } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { Glyph, Text } from "@/components/ui";
import { shadow, space } from "@/lib/theme";
import { haptic, m } from "@/lib/motion";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

/** Square action tile with a tinted icon (home "quick actions", requests "new request"). */
export function QuickTile({ icon, label, tint, fg, to }: { icon: IconName; label: string; tint: string; fg: string; to: Href }) {
  return (
    <Pressable
      accessibilityRole="button"
      {...m("tile press")}
      accessibilityLabel={label}
      onPress={() => {
        haptic();
        router.push(to);
      }}
      style={styles.item}
    >
      <View style={[styles.icon, { backgroundColor: tint }]}>
        <Glyph name={icon} size={28} color={fg} />
      </View>
      <Text weight="medium" numberOfLines={2} style={styles.label}>
        {label}
      </Text>
    </Pressable>
  );
}

export function QuickRow({ children }: { children: React.ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: space(3), marginBottom: space(2) },
  item: { flex: 1, alignItems: "center", gap: space(2) },
  icon: { width: 62, height: 62, borderRadius: 22, alignItems: "center", justifyContent: "center", ...shadow.sm },
  label: { fontSize: 13, textAlign: "center", lineHeight: 18 },
});
