import { Ionicons } from "@expo/vector-icons";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { useEffect } from "react";
import { Platform, Pressable, View } from "react-native";
import { Card, Empty, ErrorState, Loading, Row, Screen, Text, Title } from "@/components/ui";
import { getNotifications, localizeNotification, markAllRead, type AppNotification } from "@/lib/api";
import { tr } from "@/lib/i18n";
import { timeAgo } from "@/lib/dates";
import { colors, space } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";

const ICONS: Record<string, { name: React.ComponentProps<typeof Ionicons>["name"]; color: string }> = {
  leave_approved: { name: "checkmark-circle", color: colors.success },
  leave_rejected: { name: "close-circle", color: colors.danger },
  schedule_published: { name: "calendar", color: colors.primary },
  swap_approved: { name: "swap-horizontal", color: colors.success },
  swap_rejected: { name: "close-circle", color: colors.danger },
  swap_assigned: { name: "swap-horizontal", color: colors.primary },
};

export default function NotificationsScreen() {
  const { data, error, loading, refreshing, refresh, retry } = useAsync(getNotifications);
  const unread = data?.filter((n) => !n.read_at).length ?? 0;

  // Opening the list marks everything as read and clears the app badge.
  useEffect(() => {
    if (!unread) return;
    markAllRead().catch(() => {});
    if (Platform.OS !== "web") Notifications.setBadgeCountAsync(0).catch(() => {});
  }, [unread]);

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Title sub={unread ? tr("notif.new", { n: unread }) : undefined}>{tr("notif.title")}</Title>
      {loading ? (
        <Loading />
      ) : error || !data ? (
        <ErrorState error={error} onRetry={retry} />
      ) : !data.length ? (
        <Empty
          icon="notifications-off-outline"
          title={tr("notif.empty_title")}
          hint={tr("notif.empty_hint")}
        />
      ) : (
        data.map((n) => <Item key={n.id} n={n} />)
      )}
    </Screen>
  );
}

function Item({ n }: { n: AppNotification }) {
  const text = localizeNotification(n);
  const ic = ICONS[n.kind] ?? { name: "notifications" as const, color: colors.primary };
  const target = n.kind === "schedule_published" || n.kind.startsWith("swap_") ? "/(tabs)/schedule" : "/(tabs)/leave";
  return (
    <Pressable accessibilityRole="button" onPress={() => router.navigate(target)}>
      <Card style={!n.read_at ? { borderColor: colors.accent, backgroundColor: "#F7F8F1" } : undefined}>
        <Row style={{ alignItems: "flex-start", gap: space(3) }}>
          <Ionicons name={ic.name} size={28} color={ic.color} />
          <View style={{ flex: 1 }}>
            <Text weight="bold">{text.title}</Text>
            {text.body ? <Text style={{ color: colors.muted, marginTop: 2 }}>{text.body}</Text> : null}
            <Text style={{ color: colors.muted, fontSize: 13, marginTop: space(1) }}>{timeAgo(n.created_at)}</Text>
          </View>
          {!n.read_at ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent }} /> : null}
        </Row>
      </Card>
    </Pressable>
  );
}
