import { useState } from "react";
import { View } from "react-native";
import { flashSuccess } from "@/components/SuccessBurst";
import { Button, Card, Field, Screen, Text } from "@/components/ui";
import { friendlyError, getMyIban, submitIban } from "@/lib/api";
import { tr } from "@/lib/i18n";
import { colors, space } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";

const clean = (s: string) => s.replace(/\s+/g, "").toUpperCase();
const pretty = (s: string) => clean(s).replace(/(.{4})/g, "$1 ").trim();

/** Employee types the IBAN his salary goes to; HR approves it before it is used. */
export default function Iban() {
  const cur = useAsync(getMyIban);
  const [v, setV] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function send() {
    setBusy(true);
    setErr("");
    try {
      await submitIban(clean(v));
      setV("");
      flashSuccess(tr("ib.sent"));
      cur.refresh();
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Screen>
      <Card>
        <Text style={{ color: colors.muted, fontSize: 13 }}>{tr("ib.current")}</Text>
        <Text weight="bold" selectable style={{ fontSize: 18, marginTop: 4, writingDirection: "ltr", textAlign: "left" }}>
          {cur.data?.masked || tr("ib.none")}
        </Text>
        {cur.data?.pending ? (
          <View style={{ marginTop: space(3), backgroundColor: colors.warningBg, borderRadius: 14, padding: space(3) }}>
            <Text weight="medium" style={{ color: colors.warning, writingDirection: "ltr", textAlign: "left" }}>
              {tr("ib.pending", { iban: pretty(cur.data.pending) })}
            </Text>
          </View>
        ) : null}
      </Card>
      <Text style={{ color: colors.muted, marginBottom: space(3) }}>{tr("ib.hint")}</Text>
      <Field label={tr("ib.new")} value={v} onChangeText={(t) => setV(pretty(t))} autoCapitalize="characters" autoCorrect={false} placeholder="SA00 0000 0000 0000 0000 0000" maxLength={29} style={{ writingDirection: "ltr", textAlign: "left" }} />
      {err ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger, marginBottom: space(3) }}>
          {err}
        </Text>
      ) : null}
      <Button title={tr("ib.send")} icon="send-outline" onPress={send} loading={busy} disabled={clean(v).length < 24} />
    </Screen>
  );
}
