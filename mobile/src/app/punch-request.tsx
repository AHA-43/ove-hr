import { useState } from "react";
import { Pressable, View } from "react-native";
import { alertBox } from "@/components/Dialog";
import { Button, Card, Chips, Field, Loading, Screen, Text } from "@/components/ui";
import { cancelPunchRequest, friendlyError, getMyPunchRequests, requestPunch, type PunchReqKind, type PunchRequest } from "@/lib/api";
import { addDays, shortDate, today } from "@/lib/dates";
import { tr } from "@/lib/i18n";
import { colors, space } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";

const KIND_KEY: Record<PunchReqKind, "pr.k_in" | "pr.k_out" | "pr.k_bs" | "pr.k_be"> = {
  in: "pr.k_in",
  out: "pr.k_out",
  break_start: "pr.k_bs",
  break_end: "pr.k_be",
};
const ltr = (x: string) => `⁦${x}⁩`;
/** "7:5", "07.05", "٠٧:٠٥" → "07:05"; anything else → "". */
function normTime(v: string) {
  const s = v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[.\s]/g, ":");
  const m = s.match(/^(\d{1,2}):(\d{1,2})$/);
  if (!m) return "";
  const h = +m[1]!, mi = +m[2]!;
  return h < 24 && mi < 60 ? `${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}` : "";
}

function Item({ r, onCancel }: { r: PunchRequest; onCancel: () => void }) {
  const tone = r.status === "approved" ? colors.success : r.status === "rejected" ? colors.danger : colors.warning;
  return (
    <Card style={{ marginBottom: space(2) }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space(2) }}>
        <Text weight="bold" style={{ flex: 1 }}>
          {tr(KIND_KEY[r.kind])} · {shortDate(r.d)} · {ltr(r.t)}
        </Text>
        <Text weight="medium" style={{ color: tone, fontSize: 13 }}>
          {tr(r.status === "approved" ? "pr.approved" : r.status === "rejected" ? "pr.rejected" : "pr.pending")}
        </Text>
      </View>
      <Text style={{ color: colors.muted, fontSize: 13, marginTop: 4 }}>{r.reason}</Text>
      {r.decision_note ? <Text style={{ fontSize: 13, marginTop: 4 }}>{r.decision_note}</Text> : null}
      {r.status === "pending" ? (
        <Pressable accessibilityRole="button" onPress={onCancel} style={{ marginTop: space(2), alignSelf: "flex-start" }}>
          <Text weight="medium" style={{ color: colors.danger, fontSize: 13 }}>
            {tr("pr.cancel")}
          </Text>
        </Pressable>
      ) : null}
    </Card>
  );
}

/** "I forgot to punch / the app punch did not work": the employee asks, HR approves, the punch is added. */
export default function PunchRequestScreen() {
  const mine = useAsync(getMyPunchRequests);
  const days = Array.from({ length: 8 }, (_, i) => addDays(today(), -i));
  const [d, setD] = useState(days[0]!);
  const [kind, setKind] = useState<PunchReqKind>("in");
  const [time, setTime] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    setError("");
    const t = normTime(time);
    if (!t) return setError(tr("pr.err_time"));
    if (reason.trim().length < 3) return setError(tr("pr.err_reason"));
    setBusy(true);
    try {
      await requestPunch(d, t, kind, reason.trim());
      setTime("");
      setReason("");
      alertBox(tr("pr.title"), tr("pr.sent"));
      mine.retry();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }
  function cancel(id: string) {
    cancelPunchRequest(id).then(mine.retry, (e) => alertBox(tr("common.cancel_failed"), friendlyError(e)));
  }

  return (
    <Screen refreshing={mine.refreshing} onRefresh={mine.refresh}>
      <Card style={{ backgroundColor: colors.infoBg, borderColor: colors.infoBg, marginBottom: space(3) }}>
        <Text style={{ color: colors.info, fontSize: 14 }}>{tr("pr.hint")}</Text>
      </Card>
      <Text weight="medium" style={{ fontSize: 15, marginBottom: space(2) }}>
        {tr("pr.kind")}
      </Text>
      <Chips
        options={[
          { value: "in" as const, label: tr("pr.k_in"), icon: "log-in-outline" },
          { value: "out" as const, label: tr("pr.k_out"), icon: "log-out-outline" },
          { value: "break_start" as const, label: tr("pr.k_bs"), icon: "cafe-outline" },
          { value: "break_end" as const, label: tr("pr.k_be"), icon: "cafe" },
        ]}
        value={kind}
        onChange={setKind}
      />
      <Text weight="medium" style={{ fontSize: 15, marginBottom: space(2) }}>
        {tr("pr.date")}
      </Text>
      <Chips options={days.map((x, i) => ({ value: x, label: i === 0 ? tr("perm.today") : shortDate(x) }))} value={d} onChange={setD} />
      <Field label={tr("pr.time")} value={time} onChangeText={setTime} placeholder="15:00" keyboardType="numbers-and-punctuation" maxLength={5} />
      <Field label={tr("pr.reason")} placeholder={tr("pr.reason_ph")} value={reason} onChangeText={setReason} maxLength={300} multiline />
      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger, marginBottom: space(3), textAlign: "center" }}>
          {error}
        </Text>
      ) : null}
      <Button title={tr("pr.send")} icon="send-outline" onPress={submit} loading={busy} />
      <Text weight="bold" style={{ fontSize: 16, marginTop: space(6), marginBottom: space(2) }}>
        {tr("pr.mine")}
      </Text>
      {mine.loading ? (
        <Loading />
      ) : !mine.data?.length ? (
        <Text style={{ color: colors.muted }}>{tr("pr.empty")}</Text>
      ) : (
        mine.data.map((r) => <Item key={r.id} r={r} onCancel={() => cancel(r.id)} />)
      )}
    </Screen>
  );
}
