import { router } from "expo-router";
import { useState } from "react";
import { Ionicons } from "@/components/Icon";
import { View } from "react-native";
import { flashSuccess } from "@/components/SuccessBurst";
import { Button, Card, Chips, Field, Screen, Text } from "@/components/ui";
import { friendlyError, submitSuggestion, type SuggestionTopic } from "@/lib/api";
import { tr } from "@/lib/i18n";
import { colors, space } from "@/lib/theme";

/** Anonymous suggestion box: the suggestion is stored without any link to the sender. */
export default function Suggestion() {
  const [topic, setTopic] = useState<SuggestionTopic>("work");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function send() {
    if (text.trim().length < 5) return setErr(tr("sg.short"));
    setBusy(true);
    setErr("");
    try {
      await submitSuggestion(text.trim(), topic);
      flashSuccess(tr("sg.sent"));
      router.back();
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Screen>
      <Card style={{ backgroundColor: colors.successBg, borderColor: colors.successBg, flexDirection: "row", gap: space(3), alignItems: "center" }}>
        <Ionicons name="shield-checkmark" size={26} color={colors.success} />
        <Text weight="medium" style={{ color: colors.success, flex: 1, fontSize: 14, lineHeight: 22 }}>
          {tr("sg.privacy")}
        </Text>
      </Card>
      <Text weight="medium" style={{ fontSize: 15, marginBottom: space(2) }}>
        {tr("sg.topic")}
      </Text>
      <Chips
        options={(["work", "schedule", "pay", "branch", "other"] as SuggestionTopic[]).map((k) => ({ value: k, label: tr(`sg.t_${k}`) }))}
        value={topic}
        onChange={setTopic}
      />
      <Field label="" value={text} onChangeText={setText} multiline maxLength={1000} placeholder={tr("sg.ph")} />
      <Text style={{ color: colors.muted, fontSize: 12, marginBottom: space(3) }}>{tr("sg.limit")}</Text>
      {err ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger, marginBottom: space(3) }}>
          {err}
        </Text>
      ) : null}
      <View>
        <Button title={tr("sg.send")} icon="send-outline" onPress={send} loading={busy} />
      </View>
    </Screen>
  );
}
