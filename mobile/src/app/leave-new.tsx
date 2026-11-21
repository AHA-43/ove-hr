import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";
import { DateField } from "@/components/DateField";
import { Button, Field, Screen, Text } from "@/components/ui";
import { friendlyError, LEAVE_TYPES, submitLeaveRequest } from "@/lib/api";
import { diffDays, today } from "@/lib/dates";
import { colors, radius, space } from "@/lib/theme";

export default function NewLeave() {
  const [type, setType] = useState<string>(LEAVE_TYPES[0]);
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(today());
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const days = diffDays(to, from) + 1;

  async function submit() {
    setError("");
    if (days < 1) return setError("تاريخ النهاية قبل تاريخ البداية.");
    if (days > 60) return setError("مدة الطلب طويلة جداً (الحد ٦٠ يوماً).");
    if (type === "أخرى" && !reason.trim()) return setError("اكتب سبب الإجازة.");
    setBusy(true);
    try {
      await submitLeaveRequest(type, from, to, reason.trim());
      Alert.alert("تم إرسال الطلب", "سيصلك إشعار عند اعتماد الطلب أو رفضه.");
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
        نوع الإجازة
      </Text>
      <View style={styles.types} accessibilityRole="radiogroup">
        {LEAVE_TYPES.map((t) => (
          <Pressable
            key={t}
            accessibilityRole="radio"
            accessibilityState={{ checked: type === t }}
            onPress={() => setType(t)}
            style={[styles.type, type === t && styles.typeOn]}
          >
            <Text weight="bold" style={{ color: type === t ? colors.onPrimary : colors.primary }}>
              {t}
            </Text>
          </Pressable>
        ))}
      </View>

      <DateField
        label="من تاريخ"
        value={from}
        onChange={(v) => {
          setFrom(v);
          if (to < v) setTo(v);
        }}
      />
      <DateField label="إلى تاريخ" value={to} onChange={setTo} min={from} />
      <Text style={{ color: colors.muted, marginTop: -space(2), marginBottom: space(4) }}>
        المدة: {days > 0 ? `${days} ${days === 1 ? "يوم" : "أيام"}` : "—"}
      </Text>

      <Field
        label={type === "أخرى" ? "السبب" : "السبب (اختياري)"}
        value={reason}
        onChangeText={setReason}
        multiline
        maxLength={500}
        placeholder="اكتب أي تفاصيل تساعد الإدارة"
      />

      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger, marginBottom: space(3), textAlign: "center" }}>
          {error}
        </Text>
      ) : null}
      <Button title="إرسال الطلب" icon="send-outline" onPress={submit} loading={busy} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  types: { flexDirection: "row", flexWrap: "wrap", gap: space(2), marginBottom: space(4) },
  type: {
    minHeight: 48,
    paddingHorizontal: space(5),
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  typeOn: { backgroundColor: colors.primary },
});
