import { Ionicons } from "@/components/Icon";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { useEffect } from "react";
import { Platform, Pressable, View } from "react-native";
import { Card, Empty, ErrorState, IconCircle, Loading, Row, Screen, Text, Title } from "@/components/ui";
import { getNotifications, localizeNotification, markAllRead, type AppNotification } from "@/lib/api";
import { tr } from "@/lib/i18n";
import { targetOf } from "@/lib/notifText";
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
  payslip: { name: "wallet", color: colors.success, bg: colors.successBg },
  announcement: { name: "megaphone", color: colors.gold, bg: colors.sand },
  letter_ready: { name: "document-text", color: colors.info, bg: colors.infoBg },
  test: { name: "checkmark-done", color: colors.success, bg: colors.successBg },
  birthday: { name: "gift", color: colors.gold, bg: colors.sand },
  anniversary: { name: "ribbon", color: colors.gold, bg: colors.sand },
  occasion: { name: "sparkles", color: colors.gold, bg: colors.sand },
  kudos: { name: "heart", color: colors.danger, bg: colors.dangerBg },
  objection_accepted: { name: "checkmark-circle", color: colors.success, bg: colors.successBg },
  objection_rejected: { name: "close-circle", color: colors.danger, bg: colors.dangerBg },
  iban_approved: { name: "card", color: colors.success, bg: colors.successBg },
  iban_rejected: { name: "card", color: colors.danger, bg: colors.dangerBg },
  late_warning: { name: "alarm", color: colors.warning, bg: colors.warningBg },
  welcome: { name: "hand-left", color: colors.success, bg: colors.successBg },
};
/** Kinds that share a look: reminders, absence nudges, contracts, manual punches, "other" requests. */
function iconOf(kind: string) {
  if (ICONS[kind]) return ICONS[kind]!;
  if (kind.startsWith("absent")) return { name: "alert-circle" as const, color: colors.danger, bg: colors.dangerBg };
  if (kind.startsWith("reminder_")) return { name: "alarm" as const, color: colors.gold, bg: colors.sand };
  if (kind.startsWith("contract")) return { name: "create" as const, color: colors.primary, bg: colors.primarySoft };
  if (kind.startsWith("punch_req")) return { name: "finger-print" as const, color: kind.endsWith("rejected") ? colors.danger : colors.success, bg: kind.endsWith("rejected") ? colors.dangerBg : colors.successBg };
  if (kind.startsWith("other_")) return { name: "chatbubble-ellipses" as const, color: kind.endsWith("rejected") ? colors.danger : colors.success, bg: kind.endsWith("rejected") ? colors.dangerBg : colors.successBg };
  if (kind.startsWith("doc")) return { name: "document-text" as const, color: colors.warning, bg: colors.warningBg };
  return { name: "notifications" as const, color: colors.primary, bg: colors.primarySoft };
}
const dayKey = (iso: string) => iso.slice(0, 10);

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
        groups(data).map((g) => (
          <View key={g.key}>
            <Text weight="bold" style={{ color: colors.muted, fontSize: 13, marginTop: space(3), marginBottom: space(2) }}>
              {g.label}
            </Text>
            {g.items.map((n) => <Item key={n.id} n={n} />)}
          </View>
        ))
      )}
    </Screen>
  );
}

function groups(list: AppNotification[]) {
  const t = new Date();
  const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const today = iso(t);
  const y = new Date(t);
  y.setDate(y.getDate() - 1);
  const yesterday = iso(y);
  const out: { key: string; label: string; items: AppNotification[] }[] = [];
  for (const n of list) {
    const d = dayKey(n.created_at);
    const key = d === today ? "today" : d === yesterday ? "yesterday" : "earlier";
    const label = key === "today" ? tr("notif.today") : key === "yesterday" ? tr("notif.yesterday") : tr("notif.earlier");
    let g = out.find((x) => x.key === key);
    if (!g) out.push((g = { key, label, items: [] }));
    g.items.push(n);
  }
  return out;
}

function Item({ n }: { n: AppNotification }) {
  const text = localizeNotification(n);
  const ic = iconOf(n.kind);
  const target = targetOf(n.kind);
  const go = target !== "/notifications" && !target.startsWith("/inbox") && !target.startsWith("/insights") && !target.startsWith("/employees");
  return (
    <Pressable accessibilityRole="button" onPress={go ? () => router.navigate(target as never) : undefined} style={({ pressed }) => pressed && go && { opacity: 0.8 }}>
      <Card style={!n.read_at ? { borderColor: "rgba(126,139,99,0.35)", borderStartWidth: 4, borderStartColor: ic.color, backgroundColor: colors.surface } : { backgroundColor: colors.surfaceAlt, shadowOpacity: 0 }}>
        <Row style={{ alignItems: "flex-start", gap: space(3) }}>
          <IconCircle name={ic.name} color={ic.color} bg={ic.bg} />
          <View style={{ flex: 1 }}>
            <Text weight={n.read_at ? "medium" : "bold"}>{text.title}</Text>
            {text.body ? <Text style={{ color: colors.muted, marginTop: 2 }}>{text.body}</Text> : null}
            <Text style={{ color: colors.muted, fontSize: 13, marginTop: space(1) }}>{timeAgo(n.created_at)}</Text>
          </View>
          {!n.read_at ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent }} /> : null}
        </Row>
      </Card>
    </Pressable>
  );
}
