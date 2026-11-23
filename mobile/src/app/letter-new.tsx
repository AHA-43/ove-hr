import { router } from "expo-router";
import { useState } from "react";
import { alertBox } from "@/components/Dialog";
import { Button, Card, Chips, Field, Screen, Text } from "@/components/ui";
import { friendlyError, submitLetter, type LetterRequest } from "@/lib/api";
import { tr } from "@/lib/i18n";
import { colors, space } from "@/lib/theme";

/** Ask HR for a salary certificate / employment letter; it arrives in "My documents". */
export default function LetterNew() {
  const [kind, setKind] = useState<LetterRequest["kind"]>("salary");
  const [lang, setLang] = useState<LetterRequest["lang"]>("ar");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    setError("");
    setBusy(true);
    try {
      await submitLetter(kind, to.trim(), lang);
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
        {tr("letter.kind")}
      </Text>
      <Chips
        options={[
          { value: "salary", label: tr("letter.salary"), icon: "cash-outline" },
          { value: "employment", label: tr("letter.employment"), icon: "briefcase-outline" },
        ]}
        value={kind}
        onChange={setKind}
      />
      <Field label={tr("letter.to")} value={to} onChangeText={setTo} maxLength={120} placeholder={tr("letter.to_ph")} />
      <Text weight="medium" style={{ fontSize: 15, marginBottom: space(2) }}>
        {tr("letter.lang")}
      </Text>
      <Chips
        options={[
          { value: "ar", label: "العربية" },
          { value: "en", label: "English" },
        ]}
        value={lang}
        onChange={setLang}
      />
      <Card style={{ backgroundColor: colors.sand, borderColor: colors.sand }}>
        <Text style={{ color: colors.warning, fontSize: 14 }}>{tr("letter.hint")}</Text>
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
