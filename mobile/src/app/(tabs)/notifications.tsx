import { Ionicons } from "@expo/vector-icons";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { useEffect } from "react";
import { Platform, Pressable, View } from "react-native";
import { Card, Empty, ErrorState, IconCircle, Loading, Row, Screen, Text, Title } from "@/components/ui";
import { getNotifications, localizeNotification, markAllRead, type AppNotification } from "@/lib/api";
import { tr } from "@/lib/i18n";
import { timeAgo } from "@/lib/dates";
import { colors, space } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";
import { clearAppBadge } from "@/lib/webpush";

const ICONS: Record<string, { name: React.ComponentProps<typeof Ionicons>["name"]; color: string; bg: string }> = {
  leave_approved: { name: "checkmark-circle", color: colors.success, bg: colors.successBg },
  leave_rejected: { name: "close-circle", color: colors.danger, bg: colors.dangerBg },
  schedule_published: { name: "calendar", color: colors.primary, bg: colors.primarySoft },
  swap_approved: { name: "swap-horizontal", color: colors.success, bg: colors.successBg },
  swap_rejected: { name: "close-circle", color: colors.danger, bg: colors.dangerBg },
  swap_assigned: { name: "swap-horizontal", color: colors.info, bg: colors.infoBg },
  advance_approved: { name: "cash", color: colors.success, bg: colors.successBg },
  advance_rejected: { name: "cash", color: colors.danger, bg: colors.dangerBg },
  penalty: { name: "alert-circle", color: colors.warning, bg: colors.warningBg },
};

export default function NotificationsScreen() {
  const { data, error, loading, refreshing, refresh, retry } = useAsync(getNotifications);
  const unread = data?.filter((n) => !n.read_at).length ?? 0;

  // Opening the list marks everything as read and clears the app badge.
  useEffect(() => {
    if (!unread) return;
    markAllRead().catch(() => {});
    clearAppBadge();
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
  const ic = ICONS[n.kind] ?? { name: "notifications" as const, color: colors.primary, bg: colors.primarySoft };
  const target =
    n.kind === "schedule_published" || n.kind.startsWith("swap_")
      ? "/(tabs)/schedule"
      : n.kind === "penalty"
        ? "/penalties"
        : "/(tabs)/leave";
  return (
    <Pressable accessibilityRole="button" onPress={() => router.navigate(target)} style={({ pressed }) => pressed && { opacity: 0.8 }}>
      <Card style={!n.read_at ? { borderColor: "rgba(126,139,99,0.35)", backgroundColor: colors.surface } : undefined}>
        <Row style={{ alignItems: "flex-start", gap: space(3) }}>
          <IconCircle name={ic.name} color={ic.color} bg={ic.bg} />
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
