import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { alertBox } from "@/components/Dialog";
import { DateField } from "@/components/DateField";
import { Button, Field, Screen, Text } from "@/components/ui";
import { friendlyError, getBranchLeaves, getLeaveBalance, LEAVE_TYPES, submitLeaveRequest, typeLabel, type BranchLeave, type LeaveBalance } from "@/lib/api";
import { Ionicons } from "@expo/vector-icons";
import { shortDate } from "@/lib/dates";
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
  const annual = type === "سنوية";
  const [bal, setBal] = useState<LeaveBalance | null>(null);
  const [mates, setMates] = useState<BranchLeave[]>([]);
  useEffect(() => {
    getLeaveBalance().then(setBal).catch(() => null);
  }, []);
  useEffect(() => {
    if (days < 1 || days > 60) return setMates([]);
    const t = setTimeout(() => getBranchLeaves(from, to).then(setMates).catch(() => setMates([])), 250);
    return () => clearTimeout(t);
  }, [from, to, days]);
  // Annual leave can't go beyond what's left after requests already waiting for approval.
  const avail = bal?.balance != null ? Math.floor((bal.balance - bal.pending) * 10) / 10 : null;
  const left = avail != null ? Math.round((avail - Math.max(days, 0)) * 10) / 10 : null;
  const short = annual && left != null && left < 0;

  async function submit() {
    setError("");
    if (days < 1) return setError(tr("ln.err_range"));
    if (days > 60) return setError(tr("ln.err_long"));
    if (type === "أخرى" && !reason.trim()) return setError(tr("ln.err_reason"));
    if (short) return setError(tr("ln.err_balance", { n: avail ?? 0 }));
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

      {annual && avail != null ? (
        <View style={[styles.bal, short && { backgroundColor: colors.dangerBg, borderColor: colors.danger }]}>
          <Ionicons name={short ? "alert-circle" : "airplane"} size={20} color={short ? colors.danger : colors.success} />
          <View style={{ flex: 1 }}>
            <Text weight="bold" style={{ color: short ? colors.danger : colors.text }}>
              {avail < 0 ? tr("ln.bal_negative", { n: Math.abs(avail) }) : tr("ln.bal_have", { n: avail })}
            </Text>
            <Text style={{ color: short ? colors.danger : colors.muted, fontSize: 14 }}>
              {short ? tr("ln.bal_short", { n: Math.abs(left ?? 0) }) : tr("ln.bal_after", { n: left ?? 0 })}
            </Text>
          </View>
        </View>
      ) : null}

      {mates.length ? (
        <View style={styles.mates}>
          <Text weight="bold" style={{ marginBottom: space(1) }}>
            {tr("ln.mates_title")}
          </Text>
          {mates.map((x, i) => (
            <Text key={i} style={{ color: colors.muted, fontSize: 14 }}>
              • {x.name}: {shortDate(x.from_d)} – {shortDate(x.to_d)}
              {x.pending ? ` (${tr("ln.mates_pending")})` : ""}
            </Text>
          ))}
          <Text style={{ color: colors.muted, fontSize: 12, marginTop: space(1) }}>{tr("ln.mates_hint")}</Text>
        </View>
      ) : null}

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
      <Button title={tr("ln.send")} icon="send-outline" onPress={submit} loading={busy} disabled={short} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  bal: { flexDirection: "row", gap: space(3), alignItems: "center", padding: space(4), borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.successBg, marginBottom: space(4) },
  mates: { padding: space(4), borderRadius: radius.md, backgroundColor: colors.infoBg, marginBottom: space(4) },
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
