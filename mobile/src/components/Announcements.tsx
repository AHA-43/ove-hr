import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { Section, Text } from "@/components/ui";
import type { Announcement } from "@/lib/api";
import { timeAgo } from "@/lib/dates";
import { tr } from "@/lib/i18n";
import { colors, radius, shadow, space } from "@/lib/theme";

export function AnnouncementItem({ a, onDelete }: { a: Announcement; onDelete?: () => void }) {
  const hr = a.author_kind === "hr";
  return (
    <View style={[styles.item, a.pinned && styles.pinned]}>
      <View style={[styles.icon, { backgroundColor: hr ? colors.primary : colors.sand }]}>
        <Ionicons name={a.pinned ? "pin" : "megaphone"} size={18} color={hr ? "#fff" : colors.gold} />
      </View>
      <View style={{ flex: 1 }}>
        <Text weight="bold" style={{ fontSize: 16 }}>
          {a.title}
        </Text>
        {a.body ? <Text style={{ color: colors.text, marginTop: 2, lineHeight: 22 }}>{a.body}</Text> : null}
        <Text style={{ color: colors.muted, fontSize: 12, marginTop: space(1) }}>
          {hr ? tr("ann.from_hr") : a.author} · {a.branch || tr("ann.all_branches")} · {timeAgo(a.created_at)}
        </Text>
      </View>
      {onDelete ? (
        <Pressable accessibilityRole="button" accessibilityLabel={tr("ann.delete")} onPress={onDelete} hitSlop={10} style={styles.del}>
          <Ionicons name="trash-outline" size={18} color={colors.danger} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Home: latest announcements (hidden when there are none). */
export function AnnouncementsCard({ list }: { list: Announcement[] }) {
  if (!list.length) return null;
  return (
    <View>
      <Section
        title={tr("ann.title")}
        action={list.length > 2 ? tr("ann.see_all") : undefined}
        onAction={() => router.push("/announcements")}
      />
      {list.slice(0, 2).map((a) => (
        <AnnouncementItem key={a.id} a={a} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  item: {
    flexDirection: "row",
    gap: space(3),
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space(4),
    marginBottom: space(3),
    ...shadow.sm,
  },
  pinned: { borderWidth: 1.5, borderColor: colors.olive },
  icon: { width: 38, height: 38, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  del: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.dangerBg, alignItems: "center", justifyContent: "center" },
});
