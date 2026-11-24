import { router } from "expo-router";
import { useState } from "react";
import { alertBox } from "@/components/Dialog";
import { Button, Card, Field, Screen, Text } from "@/components/ui";
import { friendlyError, submitOther } from "@/lib/api";
import { tr } from "@/lib/i18n";
import { colors, space } from "@/lib/theme";

/** A request that has no form of its own: a short title and the details. HR approves or answers it. */
export default function OtherNew() {
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    setError("");
    if (title.trim().length < 3) return setError(tr("oth.err_title"));
    setBusy(true);
    try {
      await submitOther(title.trim(), details.trim());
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
      <Card style={{ backgroundColor: colors.infoBg, borderColor: colors.infoBg, marginBottom: space(4) }}>
        <Text style={{ color: colors.info, fontSize: 14 }}>{tr("oth.hint")}</Text>
      </Card>
      <Field label={tr("oth.title")} placeholder={tr("oth.title_ph")} value={title} onChangeText={setTitle} maxLength={80} />
      <Field label={tr("oth.details")} placeholder={tr("oth.details_ph")} value={details} onChangeText={setDetails} maxLength={1000} multiline />
      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger, marginBottom: space(3), textAlign: "center" }}>
          {error}
        </Text>
      ) : null}
      <Button title={tr("ln.send")} icon="send-outline" onPress={submit} loading={busy} />
    </Screen>
  );
}
