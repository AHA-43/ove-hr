import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { Button, Card, ErrorState, Loading, Row, Screen, Text } from "@/components/ui";
import { InstallHint } from "@/components/InstallHint";
import { getDetails, getLeaveRequests, getLeaves, getNotifications, getRoster, noteLabel } from "@/lib/api";
import { arrow, tr } from "@/lib/i18n";
import { alertsOf, toneOf } from "@/lib/documents";
import { useAuth } from "@/lib/auth";
import { addDays, longDate, t12, today } from "@/lib/dates";
import { cellOf, type Cell } from "@/lib/schedule";
import { colors, radius, space } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";

export default function Home() {
  const { profile } = useAuth();
  const { data, error, loading, refreshing, refresh, retry } = useAsync(async () => {
    const d = today();
    const tomorrow = addDays(d, 1);
    const [roster, leaves, reqs, notes, details] = await Promise.all([
      getRoster(d, tomorrow),
      getLeaves(d, tomorrow),
      getLeaveRequests(),
      getNotifications(),
      getDetails().catch(() => null), // optional: works before the phase-2 database step too
    ]);
    return {
      todayCell: profile ? cellOf(profile, d, roster, leaves) : null,
      tomorrowCell: profile ? cellOf(profile, tomorrow, roster, leaves) : null,
      pending: reqs.filter((r) => r.status === "pending").length,
      unread: notes.filter((n) => !n.read_at).length,
      docAlerts: alertsOf(details),
    };
  }, [profile]);

  const first = profile?.name.split(" ")[0] ?? "";

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <View style={{ marginBottom: space(5) }}>
        <Text style={{ color: colors.muted }}>{longDate(today())}</Text>
        <Text weight="bold" style={{ fontSize: 28, lineHeight: 40 }}>
          {tr(new Date().getHours() < 12 ? "home.greeting_morning" : "home.greeting_evening", { name: first })}
        </Text>
        {profile?.branch ? <Text style={{ color: colors.muted }}>{profile.branch}</Text> : null}
      </View>
      <InstallHint />

      {loading ? (
        <Loading />
      ) : error || !data ? (
        <ErrorState error={error} onRetry={retry} />
      ) : (
        <>
          <ShiftCard title={tr("home.today")} cell={data.todayCell} highlight />
          <ShiftCard title={tr("home.tomorrow")} cell={data.tomorrowCell} />

          {data.docAlerts.map((a) => {
            const tone = toneOf(a.level);
            return (
              <Card key={a.label} style={{ backgroundColor: tone.bg, borderColor: tone.bg }}>
                <Row style={{ gap: space(3) }}>
                  <Ionicons name="document-text-outline" size={26} color={tone.fg} />
                  <View style={{ flex: 1 }}>
                    <Text weight="bold" style={{ color: tone.fg }}>
                      {a.label}: {a.text}
                    </Text>
                    <Text style={{ color: tone.fg, fontSize: 14 }}>{tr("home.doc_hint")}</Text>
                  </View>
                </Row>
              </Card>
            );
          })}

          <Row style={{ gap: space(3), marginBottom: space(3) }}>
            <Stat
              icon="hourglass-outline"
              n={data.pending}
              label={tr("home.pending")}
              onPress={() => router.navigate("/(tabs)/leave")}
            />
            <Stat
              icon="notifications-outline"
              n={data.unread}
              label={tr("home.unread")}
              onPress={() => router.navigate("/(tabs)/notifications")}
            />
          </Row>

          <View style={{ gap: space(3) }}>
            <Button title={tr("home.btn_leave")} icon="add-circle-outline" onPress={() => router.push("/leave-new")} />
            <Button
              title={tr("home.btn_att")}
              icon="finger-print-outline"
              variant="outline"
              onPress={() => router.push("/attendance")}
            />
            <Button
              title={tr("home.btn_pen")}
              icon="document-text-outline"
              variant="outline"
              onPress={() => router.push("/penalties")}
            />
          </View>
        </>
      )}
    </Screen>
  );
}

function ShiftCard({ title, cell, highlight }: { title: string; cell: Cell | null; highlight?: boolean }) {
  const fg = highlight ? colors.onPrimary : colors.text;
  const sub = highlight ? "rgba(255,255,255,0.8)" : colors.muted;
  let main = tr("cell.none");
  let icon: React.ComponentProps<typeof Ionicons>["name"] = "help-circle-outline";
  if (cell?.t === "shift") {
    main = `${t12(cell.in)} ${arrow()} ${t12(cell.out)}`;
    icon = "time-outline";
  } else if (cell?.t === "off") {
    main = tr("cell.off_long");
    icon = "cafe-outline";
  } else if (cell?.t === "leave") {
    main = tr("cell.leave");
    icon = "airplane-outline";
  }
  return (
    <Card style={highlight ? { backgroundColor: colors.primary, borderColor: colors.primary } : undefined}>
      <Row style={{ justifyContent: "space-between" }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: sub }}>{title}</Text>
          <Text weight="bold" style={{ color: fg, fontSize: highlight ? 26 : 20, marginTop: 2 }}>
            {main}
          </Text>
          {cell?.br ? <Text style={{ color: sub, marginTop: 2 }}>{tr("cell.at", { branch: cell.br })}</Text> : null}
          {cell?.note && cell.t !== "off" ? <Text style={{ color: sub, marginTop: 2 }}>{noteLabel(cell.note)}</Text> : null}
        </View>
        <Ionicons name={icon} size={highlight ? 40 : 28} color={highlight ? colors.accent : colors.primary} />
      </Row>
    </Card>
  );
}

function Stat({
  icon,
  n,
  label,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  n: number;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${n}`}
      onPress={onPress}
      style={({ pressed }) => [styles.stat, pressed && { opacity: 0.8 }]}
    >
      <Ionicons name={icon} size={24} color={colors.primary} />
      <Text weight="bold" style={{ fontSize: 30, marginTop: space(2) }}>
        {n}
      </Text>
      <Text style={{ color: colors.muted, fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stat: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space(4),
    minHeight: 120,
  },
});
