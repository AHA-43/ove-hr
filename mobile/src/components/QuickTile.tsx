import { Ionicons } from "@expo/vector-icons";
import { router, type Href } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/components/ui";
import { shadow, space } from "@/lib/theme";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

/** Square action tile with a tinted icon (home "quick actions", requests "new request"). */
export function QuickTile({ icon, label, tint, fg, to }: { icon: IconName; label: string; tint: string; fg: string; to: Href }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => router.push(to)}
      style={({ pressed }) => [styles.item, pressed && { transform: [{ scale: 0.96 }], opacity: 0.85 }]}
    >
      <View style={[styles.icon, { backgroundColor: tint }]}>
        <Ionicons name={icon} size={26} color={fg} />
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
