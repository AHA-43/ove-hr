import { router } from "expo-router";
import { useState } from "react";
import { DateField } from "@/components/DateField";
import { alertBox } from "@/components/Dialog";
import { Button, Card, Chips, Field, Screen, Text } from "@/components/ui";
import { friendlyError, submitPermission, type PermissionRequest } from "@/lib/api";
import { addDays, today } from "@/lib/dates";
import { tr } from "@/lib/i18n";
import { colors, space } from "@/lib/theme";

const MINUTES = [15, 30, 60, 90, 120, 180];

/** Ask for permission to arrive late or leave early on a given day. */
export default function PermissionNew() {
  const [kind, setKind] = useState<PermissionRequest["kind"]>("early");
  const [when, setWhen] = useState<"today" | "tomorrow" | "other">("tomorrow");
  const [other, setOther] = useState(addDays(today(), 2));
  const [minutes, setMinutes] = useState(60);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const d = when === "today" ? today() : when === "tomorrow" ? addDays(today(), 1) : other;

  async function submit() {
    setError("");
    setBusy(true);
    try {
      await submitPermission(d, kind, minutes, reason.trim());
      alertBox(tr("ln.sent_title"), tr("ln.sent_msg"));
      router.back();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Text weight="medium" style={{ fontSize: 15, marginBottom: space(2) }}>
        {tr("perm.kind")}
      </Text>
      <Chips
        options={[
          { value: "early", label: tr("perm.early"), icon: "exit-outline" },
          { value: "late", label: tr("perm.late"), icon: "time-outline" },
        ]}
        value={kind}
        onChange={setKind}
      />
      <Text weight="medium" style={{ fontSize: 15, marginBottom: space(2) }}>
        {tr("perm.day")}
      </Text>
      <Chips
        options={[
          { value: "today", label: tr("perm.today") },
          { value: "tomorrow", label: tr("perm.tomorrow") },
          { value: "other", label: tr("perm.other_day") },
        ]}
        value={when}
        onChange={setWhen}
      />
      {when === "other" ? <DateField label={tr("perm.day")} value={other} onChange={setOther} min={today()} /> : null}
      <Text weight="medium" style={{ fontSize: 15, marginBottom: space(2) }}>
        {tr("perm.minutes")}
      </Text>
      <Chips
        options={MINUTES.map((m) => ({ value: m, label: m < 60 ? tr("perm.min", { n: m }) : tr("perm.hours", { n: m / 60 }) }))}
        value={minutes}
        onChange={setMinutes}
      />
      <Field label={tr("perm.reason_ph")} value={reason} onChangeText={setReason} maxLength={300} multiline />
      <Card style={{ backgroundColor: colors.infoBg, borderColor: colors.infoBg }}>
        <Text style={{ color: colors.info, fontSize: 14 }}>{tr("perm.hint")}</Text>
      </Card>
      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger, marginBottom: space(3), textAlign: "center" }}>
          {error}
        </Text>
      ) : null}
      <Button title={tr("ln.send")} icon="send-outline" onPress={submit} loading={busy} />
    </Screen>
  );
}
