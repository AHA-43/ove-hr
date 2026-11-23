import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { alertBox } from "@/components/Dialog";
import { Button, Card, Field, Screen, Text } from "@/components/ui";
import { friendlyError, sar, submitAdvance } from "@/lib/api";
import { tr } from "@/lib/i18n";
import { colors, radius, space } from "@/lib/theme";

const MONTHS = [1, 2, 3, 4, 6] as const;

/** Arabic-Indic / Persian digits typed on some keyboards become 0-9. */
const toLatin = (s: string) =>
  s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));

export default function NewAdvance() {
  const [amountText, setAmountText] = useState("");
  const [months, setMonths] = useState<number>(1);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const amount = Number(toLatin(amountText).replace(/[^\d.]/g, ""));
  const valid = amount > 0 && amount <= 50000;

  async function submit() {
    setError("");
    if (!valid) return setError(tr("adv.err_amount"));
    setBusy(true);
    try {
      await submitAdvance(amount, months, reason.trim());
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
      <Field
        label={tr("adv.amount")}
        value={amountText}
        onChangeText={setAmountText}
        keyboardType="decimal-pad"
        inputMode="decimal"
        placeholder="500"
        maxLength={8}
      />

      <Text weight="medium" style={{ fontSize: 15, marginBottom: space(2) }}>
        {tr("adv.months")}
      </Text>
      <View style={styles.chips} accessibilityRole="radiogroup">
        {MONTHS.map((m) => (
          <Pressable
            key={m}
            accessibilityRole="radio"
            accessibilityState={{ checked: months === m }}
            onPress={() => setMonths(m)}
            style={[styles.chip, months === m && styles.chipOn]}
          >
            <Text weight="bold" style={{ color: months === m ? colors.onPrimary : colors.primary }}>
              {tr("adv.n_months", { n: m })}
            </Text>
          </Pressable>
        ))}
      </View>

      {valid ? (
        <Card style={{ backgroundColor: colors.surfaceAlt }}>
          <Text>{tr("adv.preview", { amount: sar(amount / months), months })}</Text>
        </Card>
      ) : null}

      <Field
        label={tr("ln.reason_opt")}
        value={reason}
        onChangeText={setReason}
        multiline
        maxLength={500}
        placeholder={tr("adv.ph")}
      />
      <Text style={{ color: colors.muted, fontSize: 13, marginTop: -space(2), marginBottom: space(4) }}>
        {tr("adv.note")}
      </Text>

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
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space(2), marginBottom: space(4) },
  chip: {
    minHeight: 48,
    paddingHorizontal: space(4),
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary, boxShadow: "0 6px 16px rgba(43,74,43,0.3)" },
});
