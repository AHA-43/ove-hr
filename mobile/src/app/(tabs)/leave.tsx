import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { alertBox } from "@/components/Dialog";
import { BalanceCard } from "@/components/BalanceCard";
import { QuickRow, QuickTile } from "@/components/QuickTile";
import { Button, Card, Empty, ErrorState, Loading, Row, Screen, Section, StatusBadge, Text, Title } from "@/components/ui";
import {
  cancelAdvance,
  cancelLeaveRequest,
  friendlyError,
  getAdvances,
  getLeaveBalance,
  getLeaveRequests,
  sar,
  typeLabel,
  type AdvanceRequest,
  type LeaveRequest,
} from "@/lib/api";
import { daysLabel, diffDays, shortDate, timeAgo } from "@/lib/dates";
import { arrow, tr } from "@/lib/i18n";
import { colors, space } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";

export default function LeaveList() {
  const { data, error, loading, refreshing, refresh, retry } = useAsync(getLeaveRequests);
  const adv = useAsync(() => getAdvances().catch(() => [] as AdvanceRequest[]));
  const bal = useAsync(() => getLeaveBalance().catch(() => null));
  const pending = data?.filter((r) => r.status === "pending").length ?? 0;

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={() => {
        refresh();
        adv.refresh();
        bal.refresh();
      }}
    >
      <Title sub={data ? (pending ? tr("leave.sub_pending", { n: pending }) : tr("leave.sub_none")) : undefined}>
        {tr("req.title")}
      </Title>
      {bal.data ? <BalanceCard b={bal.data} /> : null}
      <Section title={tr("req.new")} />
      <QuickRow>
        <QuickTile icon="airplane" label={tr("home.q_leave")} tint="#E1F1E7" fg={colors.success} to="/leave-new" />
        <QuickTile icon="cash" label={tr("home.q_adv")} tint={colors.sand} fg={colors.gold} to="/advance-new" />
        <QuickTile icon="swap-horizontal" label={tr("home.q_swap")} tint={colors.infoBg} fg={colors.info} to="/swap-new" />
        <QuickTile icon="cloud-upload" label={tr("req.q_doc")} tint={colors.primarySoft} fg={colors.primary} to="/document-new" />
      </QuickRow>
      <View style={{ height: space(3) }} />

      {adv.data?.length ? (
        <View style={{ marginBottom: space(2) }}>
          <Text weight="bold" style={{ fontSize: 18, marginBottom: space(2) }}>
            {tr("adv.title")}
          </Text>
          {adv.data.map((r) => (
            <AdvanceCard key={r.id} r={r} onChanged={adv.retry} />
          ))}
          <Text weight="bold" style={{ fontSize: 18, marginTop: space(2), marginBottom: space(2) }}>
            {tr("leave.title")}
          </Text>
        </View>
      ) : null}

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
    alertBox(tr("common.cancel_request"), tr("leave.cancel_msg"), [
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
            alertBox(tr("common.cancel_failed"), friendlyError(e));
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

function AdvanceCard({ r, onChanged }: { r: AdvanceRequest; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);

  function cancel() {
    alertBox(tr("common.cancel_request"), tr("leave.cancel_msg"), [
      { text: tr("common.dismiss"), style: "cancel" },
      {
        text: tr("common.cancel_request"),
        style: "destructive",
        onPress: async () => {
          setBusy(true);
          try {
            await cancelAdvance(r.id);
            onChanged();
          } catch (e) {
            alertBox(tr("common.cancel_failed"), friendlyError(e));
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
          {tr("adv.card", { amount: sar(r.amount) })}
        </Text>
        <StatusBadge status={r.status} />
      </Row>
      <Text>{tr("adv.preview", { amount: sar(r.amount / r.months), months: r.months })}</Text>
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
