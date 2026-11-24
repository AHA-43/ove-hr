import { useState } from "react";
import { Card, Button, Empty, ErrorState, Field, Loading, Screen, Text } from "@/components/ui";
import { View } from "react-native";
import { alertBox } from "@/components/Dialog";
import { friendlyError, getMyContracts, signContract, type Contract } from "@/lib/api";
import { shortDate } from "@/lib/dates";
import { tr } from "@/lib/i18n";
import { colors, space } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";

function Item({ c, onDone }: { c: Contract; onDone: () => void }) {
  const [open, setOpen] = useState(c.status === "pending");
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const signed = c.status === "signed";
  async function sign() {
    setBusy(true);
    try {
      await signContract(c.id, name.trim());
      onDone();
    } catch (e) {
      alertBox(tr("ct.sign_failed"), friendlyError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card style={{ marginBottom: space(3) }}>
      <Text weight="bold" style={{ fontSize: 17 }} onPress={() => setOpen(!open)}>
        {c.title}
      </Text>
      <Text style={{ color: signed ? colors.success : colors.warning, marginTop: 4 }} weight="medium">
        {signed ? tr("ct.signed_on", { date: shortDate((c.signed_at || "").slice(0, 10)) }) : tr("ct.pending")}
      </Text>
      {open ? (
        <View style={{ marginTop: space(3) }}>
          <Text style={{ lineHeight: 26 }}>{c.body}</Text>
          {!signed ? (
            <View style={{ marginTop: space(4) }}>
              <Field label={tr("ct.type_name")} value={name} onChangeText={setName} autoCapitalize="words" />
              <Text
                onPress={() => setAgree(!agree)}
                weight="medium"
                style={{ marginBottom: space(3), color: agree ? colors.success : colors.muted }}
              >
                {agree ? "☑ " : "☐ "}
                {tr("ct.agree")}
              </Text>
              <Button title={tr("ct.sign")} icon="create-outline" loading={busy} disabled={!agree || name.trim().length < 2} onPress={sign} />
            </View>
          ) : (
            <Text style={{ marginTop: space(3), color: colors.muted }}>{tr("ct.signed_by", { name: c.signed_name || "" })}</Text>
          )}
        </View>
      ) : null}
    </Card>
  );
}

export default function Contracts() {
  const { data, error, loading, refreshing, refresh, retry } = useAsync(getMyContracts);
  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      {loading ? (
        <Loading />
      ) : error || !data ? (
        <ErrorState error={error} onRetry={retry} />
      ) : !data.length ? (
        <Empty icon="create-outline" title={tr("ct.empty")} />
      ) : (
        data.map((c) => <Item key={c.id} c={c} onDone={retry} />)
      )}
    </Screen>
  );
}
