import { router } from "expo-router";
import { useState } from "react";
import { Alert, View } from "react-native";
import { Button, Card, Empty, ErrorState, Loading, Row, Screen, StatusBadge, Text, Title } from "@/components/ui";
import { cancelLeaveRequest, friendlyError, getLeaveRequests, typeLabel, type LeaveRequest } from "@/lib/api";
import { daysLabel, diffDays, shortDate, timeAgo } from "@/lib/dates";
import { arrow, tr } from "@/lib/i18n";
import { colors, space } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";

export default function LeaveList() {
  const { data, error, loading, refreshing, refresh, retry } = useAsync(getLeaveRequests);
  const pending = data?.filter((r) => r.status === "pending").length ?? 0;

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Title sub={data ? (pending ? tr("leave.sub_pending", { n: pending }) : tr("leave.sub_none")) : undefined}>
        {tr("leave.title")}
      </Title>
      <View style={{ marginBottom: space(4) }}>
        <Button title={tr("leave.btn_new")} icon="add-circle-outline" onPress={() => router.push("/leave-new")} />
      </View>

      {loading ? (
        <Loading />
      ) : error || !data ? (
        <ErrorState error={error} onRetry={retry} />
      ) : !data.length ? (
        <Empty icon="airplane-outline" title={tr("leave.empty_title")} hint={tr("leave.empty_hint")} />
      ) : (
        data.map((r) => <RequestCard key={r.id} r={r} onChanged={retry} />)
      )}
    </Screen>
  );
}

function RequestCard({ r, onChanged }: { r: LeaveRequest; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const days = diffDays(r.to_d, r.from_d) + 1;

  function cancel() {
    Alert.alert(tr("common.cancel_request"), tr("leave.cancel_msg"), [
      { text: tr("common.dismiss"), style: "cancel" },
      {
        text: tr("common.cancel_request"),
        style: "destructive",
        onPress: async () => {
          setBusy(true);
          try {
            await cancelLeaveRequest(r.id);
            onChanged();
          } catch (e) {
            Alert.alert(tr("common.cancel_failed"), friendlyError(e));
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  }

  return (
    <Card>
      <Row style={{ justifyContent: "space-between", marginBottom: space(2) }}>
        <Text weight="bold" style={{ fontSize: 18 }}>
          {tr("leave.card", { type: typeLabel(r.type) })}
        </Text>
        <StatusBadge status={r.status} />
      </Row>
      <Text>
        {shortDate(r.from_d)} {arrow()} {shortDate(r.to_d)} · {daysLabel(days)}
      </Text>
      {r.reason ? <Text style={{ color: colors.muted, marginTop: space(1) }}>{r.reason}</Text> : null}
      {r.decision_note ? (
        <Text style={{ color: r.status === "rejected" ? colors.danger : colors.success, marginTop: space(1) }}>
          {tr("common.admin_note", { note: r.decision_note })}
        </Text>
      ) : null}
      <Text style={{ color: colors.muted, fontSize: 13, marginTop: space(2) }}>{tr("leave.sent", { when: timeAgo(r.created_at) })}</Text>
      {r.status === "pending" ? (
        <View style={{ marginTop: space(3) }}>
          <Button title={tr("common.cancel_request")} variant="danger" icon="trash-outline" onPress={cancel} loading={busy} />
        </View>
      ) : null}
    </Card>
  );
}
