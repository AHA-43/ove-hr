import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, StyleSheet, TextInput, View } from "react-native";
import { DateField } from "@/components/DateField";
import { Button, Empty, ErrorState, Field, Loading, Screen, Text } from "@/components/ui";
import { friendlyError, getColleagues, submitSwap } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { addDays, today } from "@/lib/dates";
import { colors, fonts, radius, space } from "@/lib/theme";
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
    if (!colleague) return setErr("اختر الزميل.");
    setBusy(true);
    try {
      await submitSwap(colleague, d, note.trim());
      Alert.alert("تم إرسال الطلب", "سيصلك إشعار عند موافقة الإدارة أو رفضها.");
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
        اختر اليوم والزميل اللي تبي تبدّل معه. عند الموافقة تأخذ ورديته في ذاك اليوم ويأخذ ورديتك.
      </Text>

      <DateField label="يوم التبديل" value={d} onChange={setD} min={today()} />

      <Text weight="medium" style={{ fontSize: 15, marginBottom: space(2) }}>
        الزميل
      </Text>
      {loading ? (
        <Loading label="جارٍ تحميل الزملاء…" />
      ) : error ? (
        <ErrorState error={error} onRetry={retry} />
      ) : !data?.length ? (
        <Empty icon="people-outline" title="لا يوجد زملاء" hint="لم تُضف الإدارة موظفين آخرين بعد." />
      ) : (
        <>
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="ابحث بالاسم"
            placeholderTextColor={colors.muted}
            style={styles.search}
            accessibilityLabel="ابحث عن زميل"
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
                    <Text style={{ color: on ? colors.onPrimary : colors.muted, fontSize: 13 }}>{c.branch}</Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </>
      )}

      <Field
        label="ملاحظة (اختياري)"
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={300}
        placeholder="مثلاً: اتفقنا على التبديل"
      />

      {err ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger, marginBottom: space(3), textAlign: "center" }}>
          {err}
        </Text>
      ) : null}
      <Button title="إرسال الطلب" icon="swap-horizontal-outline" onPress={submit} loading={busy} />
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
    fontFamily: fonts.regular,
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
