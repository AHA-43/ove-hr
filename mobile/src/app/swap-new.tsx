import { router } from "expo-router";
import { branchName } from "@/lib/branch";
import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { alertBox } from "@/components/Dialog";
import { DateField } from "@/components/DateField";
import { Button, Empty, ErrorState, Field, Loading, Screen, Text } from "@/components/ui";
import { friendlyError, getColleagues, submitSwap } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { addDays, today } from "@/lib/dates";
import { fontOf, tr } from "@/lib/i18n";
import { colors, radius, space } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";

export default function NewSwap() {
  const { profile } = useAuth();
  const { data, error, loading, retry } = useAsync(getColleagues);
  const [d, setD] = useState(addDays(today(), 1));
  const [colleague, setColleague] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  // Same branch first, then the rest.
  const list = (data || [])
    .filter((c) => !q.trim() || c.name.includes(q.trim()))
    .sort((a, b) => Number(b.branch === profile?.branch) - Number(a.branch === profile?.branch));

  async function submit() {
    setErr("");
    if (!colleague) return setErr(tr("sw.pick"));
    setBusy(true);
    try {
      await submitSwap(colleague, d, note.trim());
      alertBox(tr("sw.sent_title"), tr("sw.sent_msg"));
      router.back();
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Text style={{ color: colors.muted, marginBottom: space(4), lineHeight: 24 }}>
        {tr("sw.intro")}
      </Text>

      <DateField label={tr("sw.date")} value={d} onChange={setD} min={today()} />

      <Text weight="medium" style={{ fontSize: 15, marginBottom: space(2) }}>
        {tr("sw.colleague")}
      </Text>
      {loading ? (
        <Loading label={tr("sw.loading")} />
      ) : error ? (
        <ErrorState error={error} onRetry={retry} />
      ) : !data?.length ? (
        <Empty icon="people-outline" title={tr("sw.empty_title")} hint={tr("sw.empty_hint")} />
      ) : (
        <>
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder={tr("sw.search_ph")}
            placeholderTextColor={colors.muted}
            style={[styles.search, { fontFamily: fontOf("regular") }]}
            accessibilityLabel={tr("sw.search_label")}
          />
          <View style={styles.list} accessibilityRole="radiogroup">
            {list.map((c) => {
              const on = c.emp_id === colleague;
              return (
                <Pressable
                  key={c.emp_id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => setColleague(c.emp_id)}
                  style={[styles.item, on && styles.itemOn]}
                >
                  <Text weight={on ? "bold" : "regular"} style={{ color: on ? colors.onPrimary : colors.text }}>
                    {c.name}
                  </Text>
                  {c.branch ? (
                    <Text style={{ color: on ? colors.onPrimary : colors.muted, fontSize: 13 }}>{branchName(c.branch)}</Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </>
      )}

      <Field
        label={tr("sw.note")}
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={300}
        placeholder={tr("sw.note_ph")}
      />

      {err ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger, marginBottom: space(3), textAlign: "center" }}>
          {err}
        </Text>
      ) : null}
      <Button title={tr("sw.send")} icon="swap-horizontal-outline" onPress={submit} loading={busy} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: space(4),
    fontSize: 16,
    color: colors.text,
    marginBottom: space(2),
  },
  list: { gap: space(2), marginBottom: space(4) },
  item: {
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: space(4),
    justifyContent: "center",
  },
  itemOn: { backgroundColor: colors.primary, borderColor: colors.primary },
});
