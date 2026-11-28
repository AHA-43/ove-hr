import { router } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { DateField } from "@/components/DateField";
import { flashSuccess } from "@/components/SuccessBurst";
import { Button, Card, Chips, Field, Screen, Text } from "@/components/ui";
import { friendlyError, getPermissions, submitPermission, type PermissionRequest } from "@/lib/api";
import { addDays, today } from "@/lib/dates";
import { tr } from "@/lib/i18n";
import { colors, radius, space } from "@/lib/theme";

const MINUTES = [15, 30, 60, 90, 120, 180];
/** Monthly cap on permission time (late arrival + early leave together). Keep in step with submit_permission_request in the database. */
const MONTH_CAP = 240;
const hm = (min: number) => {
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return h && m ? `${tr("perm.q_h", { n: h })} ${tr("perm.q_m", { n: m })}` : h ? tr("perm.q_h", { n: h }) : tr("perm.q_m", { n: m });
};

/** Ask for permission to arrive late or leave early on a given day. */
export default function PermissionNew() {
  const [kind, setKind] = useState<PermissionRequest["kind"]>("early");
  const [when, setWhen] = useState<"today" | "tomorrow" | "other">("tomorrow");
  const [other, setOther] = useState(addDays(today(), 2));
  const [minutes, setMinutes] = useState(60);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [mine, setMine] = useState<PermissionRequest[] | null>(null);
  useEffect(() => {
    getPermissions().then(setMine).catch(() => setMine(null));
  }, []);
  const d = when === "today" ? today() : when === "tomorrow" ? addDays(today(), 1) : other;

  const month = d.slice(0, 7);
  const used = (mine ?? []).filter((r) => r.d.slice(0, 7) === month && (r.status === "pending" || r.status === "approved")).reduce((t, r) => t + r.minutes, 0);
  const afterMin = MONTH_CAP - used - minutes;
  const over = afterMin < 0;

  async function submit() {
    setError("");
    if (over) return setError(tr("perm.q_over"));
    setBusy(true);
    try {
      await submitPermission(d, kind, minutes, reason.trim());
      flashSuccess(tr("ln.sent_title"));
      router.back();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      {mine ? (
        <View style={[styles.quota, over && { backgroundColor: colors.dangerBg, borderColor: colors.danger }]}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
            <Text weight="bold">{tr("perm.q_title")}</Text>
            <Text weight="bold" style={{ color: over ? colors.danger : colors.success }}>
              {tr("perm.q_used", { a: hm(used), b: hm(MONTH_CAP) })}
            </Text>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.min(100, (used / MONTH_CAP) * 100)}%`, backgroundColor: colors.olive }, bar]} />
            <View style={[styles.fill, { width: `${Math.max(0, Math.min(100 - (used / MONTH_CAP) * 100, (minutes / MONTH_CAP) * 100))}%`, backgroundColor: over ? colors.danger : colors.gold }, bar]} />
          </View>
          <Text style={{ color: over ? colors.danger : colors.muted, fontSize: 13 }}>
            {over ? tr("perm.q_over") : tr("perm.q_after", { n: hm(Math.max(0, afterMin)) })}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 12, marginTop: 4 }}>{tr("perm.q_note")}</Text>
        </View>
      ) : null}
      <Text weight="medium" style={{ fontSize: 15, marginBottom: space(2) }}>
        {tr("perm.kind")}
      </Text>
      <Chips
        options={[
          { value: "early", label: tr("perm.early"), icon: "exit-outline" },
          { value: "late", label: tr("perm.late"), icon: "time-outline" },
        ]}
        value={kind}
        onChange={setKind}
      />
      <Text weight="medium" style={{ fontSize: 15, marginBottom: space(2) }}>
        {tr("perm.day")}
      </Text>
      <Chips
        options={[
          { value: "today", label: tr("perm.today") },
          { value: "tomorrow", label: tr("perm.tomorrow") },
          { value: "other", label: tr("perm.other_day") },
        ]}
        value={when}
        onChange={setWhen}
      />
      {when === "other" ? <DateField label={tr("perm.day")} value={other} onChange={setOther} min={today()} /> : null}
      <Text weight="medium" style={{ fontSize: 15, marginBottom: space(2) }}>
        {tr("perm.minutes")}
      </Text>
      <Chips
        options={MINUTES.map((m) => ({ value: m, label: m < 60 ? tr("perm.min", { n: m }) : tr("perm.hours", { n: m / 60 }) }))}
        value={minutes}
        onChange={setMinutes}
      />
      <Field label={tr("perm.reason_ph")} value={reason} onChangeText={setReason} maxLength={300} multiline />
      <Card style={{ backgroundColor: colors.infoBg, borderColor: colors.infoBg }}>
        <Text style={{ color: colors.info, fontSize: 14 }}>{tr("perm.hint")}</Text>
      </Card>
      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger, marginBottom: space(3), textAlign: "center" }}>
          {error}
        </Text>
      ) : null}
      <Button title={tr("ln.send")} icon="send-outline" onPress={submit} loading={busy} disabled={over} />
    </Screen>
  );
}

const bar = { transitionProperty: "width", transitionDuration: "350ms" } as object;
const styles = StyleSheet.create({
  quota: { padding: space(4), borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, marginBottom: space(4), gap: 6 },
  track: { flexDirection: "row", height: 12, borderRadius: 8, backgroundColor: colors.surfaceAlt, overflow: "hidden", marginVertical: 4 },
  fill: { height: "100%" },
});
