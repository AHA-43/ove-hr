import { Ionicons } from "@/components/Icon";
import { sendInBackground } from "@/components/Toast";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { flashSuccess } from "@/components/SuccessBurst";
import { DateField } from "@/components/DateField";
import { LeaveHero } from "@/components/LeaveHero";
import { Button, Field, Screen, Text } from "@/components/ui";
import { friendlyError, getBranchLeaves, getLeaveBalance, LEAVE_TYPES, submitLeaveRequest, typeLabel, uploadDocument, type BranchLeave, type LeaveBalance } from "@/lib/api";
import { addDays, daysLabel, diffDays, longDate, shortDate, today } from "@/lib/dates";
import { tr } from "@/lib/i18n";
import { MAX_BYTES, pickFile, type Picked } from "@/lib/pickFile";
import { colors, radius, space } from "@/lib/theme";

export default function NewLeave() {
  const [type, setType] = useState<string>(LEAVE_TYPES[0]);
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(today());
  const [reason, setReason] = useState("");
  const [gslCode, setGslCode] = useState("");
  const [file, setFile] = useState<Picked | null>(null);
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

  async function choose() {
    setError("");
    try {
      const f = await pickFile();
      if (f) {
        if (f.blob.size > MAX_BYTES) return setError(tr("docs.err_big"));
        setFile(f);
      }
    } catch (e) {
      setError(friendlyError(e));
    }
  }

  async function submit() {
    setError("");
    if (days < 1) return setError(tr("ln.err_range"));
    if (days > 60) return setError(tr("ln.err_long"));
    if (type === "أخرى" && !reason.trim()) return setError(tr("ln.err_reason"));
    if (short) return setError(tr("ln.err_balance", { n: avail ?? 0 }));
    if (file && file.blob.size > MAX_BYTES) return setError(tr("docs.err_big"));
    const code = type === "مرضية" ? gslCode.trim().toUpperCase() : "";
    const baseParts = [reason.trim(), code ? `سكليف: ${code}` : ""].filter(Boolean);
    setBusy(true);
    if (file) {
      try {
        await uploadDocument(file.blob, {
          kind: "other",
          fileName: file.name,
          mime: file.mime,
          docNo: code || `إجازة-${from}`,
          expiresOn: "",
        });
        const tag = `مرفق: ${file.name}`;
        const finalReason = [...baseParts, tag].join("\n").slice(0, 500);
        await submitLeaveRequest(type, from, to, finalReason);
        flashSuccess(tr("ln.sent_title"));
        router.back();
      } catch (e) {
        setError(friendlyError(e));
      } finally {
        setBusy(false);
      }
      return;
    }
    sendInBackground(() => submitLeaveRequest(type, from, to, baseParts.join("\n").slice(0, 500)), friendlyError);
    flashSuccess(tr("ln.sent_title"));
    router.back();
  }

  return (
    <Screen>
      {bal ? (
        avail != null ? (
          <LeaveHero avail={avail} days={days} pending={bal.pending} annual={annual} />
        ) : (
          <View style={styles.mates}>
            <Text style={{ color: colors.muted }}>{tr("ln.no_start")}</Text>
          </View>
        )
      ) : null}
      {short ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger, marginTop: -space(2), marginBottom: space(4) }}>
          {tr("ln.bal_short", { n: Math.abs(left ?? 0) })}
        </Text>
      ) : null}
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
      <Text style={{ color: colors.muted, marginTop: -space(2), marginBottom: space(2) }}>
        {tr("ln.duration", { x: days > 0 ? daysLabel(days) : "—" })}
      </Text>
      <Text style={{ color: colors.muted, fontSize: 13, marginBottom: space(2) }}>{tr("ln.quick")}</Text>
      <View style={styles.quick}>
        {[1, 2, 3, 5, 7, 14].map((n) => (
          <Pressable key={n} accessibilityRole="button" onPress={() => setTo(addDays(from, n - 1))} style={[styles.qchip, days === n && styles.qchipOn]}>
            <Text weight="bold" style={{ color: days === n ? colors.onPrimary : colors.primary }}>
              {n}
            </Text>
          </Pressable>
        ))}
      </View>
      {days > 0 ? <Text style={{ color: colors.muted, marginBottom: space(3) }}>{tr("ln.back_on", { d: longDate(addDays(to, 1)) })}</Text> : null}
      {!annual ? <Text style={{ color: colors.muted, fontSize: 13, marginBottom: space(3) }}>{tr("ln.no_deduct")}</Text> : null}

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

      {type === "مرضية" ? (
        <Field
          label={tr("ln.gsl_opt")}
          value={gslCode}
          onChangeText={setGslCode}
          maxLength={40}
          placeholder={tr("ln.gsl_ph")}
          autoCapitalize="characters"
        />
      ) : null}

      <Text weight="medium" style={{ fontSize: 15, marginBottom: space(1) }}>
        {tr("ln.doc_opt")}
      </Text>
      <Text style={{ color: colors.muted, fontSize: 13, marginBottom: space(2) }}>
        {tr("ln.doc_hint")}
      </Text>
      <Pressable accessibilityRole="button" onPress={choose} style={[styles.drop, file && styles.dropOn]}>
        {file?.previewUri ? (
          <Image source={{ uri: file.previewUri }} style={styles.preview} resizeMode="contain" />
        ) : file ? (
          <View style={{ alignItems: "center", gap: space(1) }}>
            <Ionicons name="document-text" size={32} color={colors.primary} />
            <Text weight="medium">{file.name}</Text>
          </View>
        ) : (
          <View style={{ alignItems: "center", gap: space(1) }}>
            <View style={styles.dropIcon}>
              <Ionicons name="cloud-upload-outline" size={24} color={colors.primary} />
            </View>
            <Text weight="bold" style={{ color: colors.primary }}>
              {tr("ln.doc_pick")}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 12 }}>JPG · PNG · PDF · ≤ 10MB</Text>
          </View>
        )}
      </Pressable>
      {file ? (
        <View style={styles.fileActions}>
          <Pressable accessibilityRole="button" onPress={choose} style={{ padding: space(2) }}>
            <Text weight="medium" style={{ color: colors.primary }}>
              {tr("ln.doc_change")}
            </Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => setFile(null)} style={{ padding: space(2) }}>
            <Text weight="medium" style={{ color: colors.danger }}>
              {tr("ln.doc_remove")}
            </Text>
          </Pressable>
        </View>
      ) : null}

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
  mates: { padding: space(4), borderRadius: radius.md, backgroundColor: colors.infoBg, marginBottom: space(4) },
  quick: { flexDirection: "row", gap: space(2), marginBottom: space(3) },
  qchip: { flex: 1, minHeight: 44, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  qchipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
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
  drop: {
    minHeight: 120,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    padding: space(3),
    marginBottom: space(3),
  },
  dropOn: { borderStyle: "solid", borderColor: colors.primary },
  dropIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  preview: { width: "100%", height: 180, borderRadius: 10 },
  fileActions: { flexDirection: "row", justifyContent: "center", gap: space(5), marginTop: -space(2), marginBottom: space(3) },
});
