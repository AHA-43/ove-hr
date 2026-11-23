import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { alertBox } from "@/components/Dialog";
import { DateField } from "@/components/DateField";
import { Button, Field, Screen, Text } from "@/components/ui";
import { friendlyError, LEAVE_TYPES, submitLeaveRequest, typeLabel } from "@/lib/api";
import { daysLabel, diffDays, today } from "@/lib/dates";
import { tr } from "@/lib/i18n";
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
    if (days < 1) return setError(tr("ln.err_range"));
    if (days > 60) return setError(tr("ln.err_long"));
    if (type === "أخرى" && !reason.trim()) return setError(tr("ln.err_reason"));
    setBusy(true);
    try {
      await submitLeaveRequest(type, from, to, reason.trim());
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
        {tr("ln.type")}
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
              {typeLabel(t)}
            </Text>
          </Pressable>
        ))}
      </View>

      <DateField
        label={tr("ln.from")}
        value={from}
        onChange={(v) => {
          setFrom(v);
          if (to < v) setTo(v);
        }}
      />
      <DateField label={tr("ln.to")} value={to} onChange={setTo} min={from} />
      <Text style={{ color: colors.muted, marginTop: -space(2), marginBottom: space(4) }}>
        {tr("ln.duration", { x: days > 0 ? daysLabel(days) : "—" })}
      </Text>

      <Field
        label={type === "أخرى" ? tr("ln.reason") : tr("ln.reason_opt")}
        value={reason}
        onChangeText={setReason}
        multiline
        maxLength={500}
        placeholder={tr("ln.ph")}
      />

      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger, marginBottom: space(3), textAlign: "center" }}>
          {error}
        </Text>
      ) : null}
      <Button title={tr("ln.send")} icon="send-outline" onPress={submit} loading={busy} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  types: { flexDirection: "row", flexWrap: "wrap", gap: space(2), marginBottom: space(4) },
  type: {
    minHeight: 48,
    paddingHorizontal: space(5),
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  typeOn: { backgroundColor: colors.primary, borderColor: colors.primary, boxShadow: "0 6px 16px rgba(43,74,43,0.3)" },
});
