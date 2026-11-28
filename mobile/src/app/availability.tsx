import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { flashSuccess } from "@/components/SuccessBurst";
import { Button, Card, Chips, Field, Loading, Screen, Text } from "@/components/ui";
import { friendlyError, getAvailability, submitAvailability, type DayPref } from "@/lib/api";
import { addDays, longDate, today, weekStart } from "@/lib/dates";
import { tr } from "@/lib/i18n";
import { colors, radius, space } from "@/lib/theme";

const OPTS: DayPref[] = ["ok", "no", "am", "pm"];

/** The employee tells HR which days (or halves of a day) he cannot work, for a coming week. */
export default function Availability() {
  const [which, setWhich] = useState<"this" | "next">("next");
  const ws = which === "this" ? weekStart(today()) : addDays(weekStart(today()), 7);
  const [days, setDays] = useState<Record<string, DayPref>>({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadedWeek, setLoadedWeek] = useState("");
  const loading = loadedWeek !== ws;
  const [err, setErr] = useState("");

  useEffect(() => {
    let alive = true;
    getAvailability(ws)
      .then((r) => {
        if (!alive) return;
        setDays(r?.days ?? {});
        setNote(r?.note ?? "");
      })
      .catch(() => alive && (setDays({}), setNote("")))
      .finally(() => alive && setLoadedWeek(ws));
    return () => {
      alive = false;
    };
  }, [ws]);

  async function save() {
    setBusy(true);
    setErr("");
    try {
      await submitAvailability(ws, days, note.trim());
      flashSuccess(tr("av.saved"));
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }
  const tone = (o: DayPref) => (o === "no" ? colors.danger : o === "ok" ? colors.success : colors.gold);
  return (
    <Screen>
      <Text style={{ color: colors.muted, marginBottom: space(3) }}>{tr("av.hint")}</Text>
      <Chips
        fill
        options={[
          { value: "this", label: tr("av.this") },
          { value: "next", label: tr("av.next") },
        ]}
        value={which}
        onChange={setWhich}
      />
      {loading ? (
        <Loading />
      ) : (
        Array.from({ length: 7 }, (_, i) => {
          const d = addDays(ws, i);
          const cur = days[String(i)] ?? "ok";
          return (
            <Card key={d}>
              <Text weight="bold" style={{ marginBottom: space(2) }}>
                {longDate(d)}
              </Text>
              <View style={styles.opts}>
                {OPTS.map((o) => (
                  <Pressable
                    key={o}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: cur === o }}
                    onPress={() => setDays({ ...days, [String(i)]: o })}
                    style={[styles.opt, cur === o && { backgroundColor: tone(o), borderColor: tone(o) }]}
                  >
                    <Text weight="bold" style={{ fontSize: 12.5, color: cur === o ? "#fff" : colors.muted, textAlign: "center" }}>
                      {tr(`av.${o}`)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </Card>
          );
        })
      )}
      <Field label={tr("av.note")} value={note} onChangeText={setNote} multiline maxLength={300} />
      {err ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger, marginBottom: space(3) }}>
          {err}
        </Text>
      ) : null}
      <Button title={tr("av.save")} icon="checkmark-circle-outline" onPress={save} loading={busy} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  opts: { flexDirection: "row", gap: 6 },
  opt: { flex: 1, minHeight: 44, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border, alignItems: "center", justifyContent: "center", paddingHorizontal: 2, backgroundColor: colors.surface },
});
