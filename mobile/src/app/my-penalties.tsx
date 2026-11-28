import { useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { flashSuccess } from "@/components/SuccessBurst";
import { Button, Card, Empty, ErrorState, Field, Loading, Screen, Text } from "@/components/ui";
import { friendlyError, getMyPenalties, submitObjection, type MyPenalty } from "@/lib/api";
import { shortDate } from "@/lib/dates";
import { tr } from "@/lib/i18n";
import { colors, radius, shadow, space } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";

/** The employee's own penalties, with the right to object (15 days) that the labour law gives. */
export default function MyPenalties() {
  const { data, error, loading, refreshing, refresh, retry } = useAsync(getMyPenalties);
  const [who, setWho] = useState<MyPenalty | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function send() {
    if (!who) return;
    if (text.trim().length < 3) return setErr(tr("sg.short"));
    setBusy(true);
    setErr("");
    try {
      await submitObjection(who.id, text.trim());
      setWho(null);
      setText("");
      flashSuccess(tr("mp.obj_sent"));
      refresh();
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Card style={{ backgroundColor: colors.infoBg, borderColor: colors.infoBg }}>
        <Text style={{ color: colors.info, fontSize: 14 }}>{tr("mp.right")}</Text>
      </Card>
      {loading ? (
        <Loading />
      ) : error || !data ? (
        <ErrorState error={error} onRetry={retry} />
      ) : !data.length ? (
        <Empty icon="checkmark-circle-outline" title={tr("mp.empty_title")} hint={tr("mp.empty_hint")} />
      ) : (
        data.map((p) => {
          const st = p.obj_status;
          return (
            <Card key={p.id}>
              <View style={styles.row}>
                <Text weight="bold" style={{ flex: 1 }}>
                  {p.offence}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 13 }}>{shortDate(p.d)}</Text>
              </View>
              <Text style={{ marginTop: 2 }}>{p.penalty}</Text>
              {p.amount > 0 ? <Text style={{ color: colors.danger, marginTop: 2 }}>{tr("mp.amount", { n: p.amount })}</Text> : null}
              {p.note ? <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2 }}>{p.note}</Text> : null}
              {st ? (
                <View style={[styles.chip, { backgroundColor: st === "accepted" ? colors.successBg : st === "rejected" ? colors.dangerBg : colors.warningBg }]}>
                  <Text weight="bold" style={{ color: st === "accepted" ? colors.success : st === "rejected" ? colors.danger : colors.warning, fontSize: 13 }}>
                    {tr(st === "accepted" ? "mp.obj_accepted" : st === "rejected" ? "mp.obj_rejected" : "mp.obj_pending")}
                    {p.obj_note ? ` · ${p.obj_note}` : ""}
                  </Text>
                </View>
              ) : p.can_object ? (
                <View style={{ marginTop: space(3) }}>
                  <Button title={tr("mp.object")} icon="create-outline" variant="outline" onPress={() => { setWho(p); setErr(""); }} />
                </View>
              ) : (
                <Text style={{ color: colors.muted, fontSize: 12, marginTop: space(2) }}>{tr("mp.late")}</Text>
              )}
            </Card>
          );
        })
      )}

      <Modal transparent visible={!!who} animationType="fade" onRequestClose={() => setWho(null)}>
        <Pressable style={styles.back} onPress={() => setWho(null)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Text weight="bold" style={{ fontSize: 19 }}>
              {tr("mp.obj_title")}
            </Text>
            <Text style={{ color: colors.muted, marginVertical: space(2) }}>{who ? `${who.offence} · ${shortDate(who.d)}` : ""}</Text>
            <Field label={tr("mp.obj_hint")} value={text} onChangeText={setText} multiline maxLength={600} placeholder={tr("mp.obj_ph")} />
            {err ? (
              <Text accessibilityRole="alert" style={{ color: colors.danger, marginBottom: space(2) }}>
                {err}
              </Text>
            ) : null}
            <Button title={tr("mp.obj_send")} icon="send-outline" onPress={send} loading={busy} />
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space(2) },
  chip: { alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5, marginTop: space(3) },
  back: { flex: 1, backgroundColor: "rgba(10,20,12,0.5)", justifyContent: "center", padding: space(5) },
  sheet: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: space(5), ...shadow.lg },
});
