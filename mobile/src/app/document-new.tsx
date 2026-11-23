import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { DateField } from "@/components/DateField";
import { alertBox } from "@/components/Dialog";
import { Button, Chips, Field, Screen, Text } from "@/components/ui";
import { friendlyError, uploadDocument, type DocKind } from "@/lib/api";
import { addDays, today } from "@/lib/dates";
import { tr } from "@/lib/i18n";
import { MAX_BYTES, pickFile, type Picked } from "@/lib/pickFile";
import { colors, radius, space } from "@/lib/theme";

const KINDS: DocKind[] = ["health", "iqama", "passport", "other"];
const KEY = { health: "doc.health", iqama: "doc.iqama", passport: "doc.passport", other: "doc.other", contract: "doc.contract", letter: "doc.letter" } as const;

export default function DocumentNew() {
  const [kind, setKind] = useState<DocKind>("health");
  const [file, setFile] = useState<Picked | null>(null);
  const [docNo, setDocNo] = useState("");
  const [expires, setExpires] = useState(addDays(today(), 365));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dated = kind !== "other";

  async function choose() {
    setError("");
    try {
      const f = await pickFile();
      if (f) setFile(f);
    } catch (e) {
      setError(friendlyError(e));
    }
  }

  async function submit() {
    setError("");
    if (!file) return setError(tr("docs.err_file"));
    if (file.blob.size > MAX_BYTES) return setError(tr("docs.err_big"));
    setBusy(true);
    try {
      await uploadDocument(file.blob, { kind, fileName: file.name, mime: file.mime, docNo: docNo.trim(), expiresOn: dated ? expires : "" });
      alertBox(tr("docs.sent_title"), tr("docs.sent_msg"));
      router.back();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Text weight="medium" style={styles.label}>
        {tr("docs.kind")}
      </Text>
      <Chips options={KINDS.map((k) => ({ value: k, label: tr(KEY[k]) }))} value={kind} onChange={setKind} />
      {kind === "health" ? <Text style={styles.hint}>{tr("docs.hint_health")}</Text> : null}

      <Pressable accessibilityRole="button" onPress={choose} style={[styles.drop, file && styles.dropOn]}>
        {file?.previewUri ? (
          <Image source={{ uri: file.previewUri }} style={styles.preview} resizeMode="contain" />
        ) : file ? (
          <View style={{ alignItems: "center", gap: space(2) }}>
            <Ionicons name="document-text" size={44} color={colors.primary} />
            <Text weight="medium">{file.name}</Text>
          </View>
        ) : (
          <View style={{ alignItems: "center", gap: space(2) }}>
            <View style={styles.dropIcon}>
              <Ionicons name="camera" size={30} color={colors.primary} />
            </View>
            <Text weight="bold" style={{ color: colors.primary }}>
              {tr("docs.pick")}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 13 }}>JPG · PNG · PDF · ≤ 10MB</Text>
          </View>
        )}
      </Pressable>
      {file ? (
        <Pressable accessibilityRole="button" onPress={choose} style={{ alignSelf: "center", padding: space(2), marginTop: -space(2), marginBottom: space(2) }}>
          <Text weight="medium" style={{ color: colors.accent }}>
            {tr("docs.change")}
          </Text>
        </Pressable>
      ) : null}

      <Field label={tr("docs.doc_no")} value={docNo} onChangeText={setDocNo} maxLength={60} inputMode="numeric" />
      {dated ? <DateField label={tr("docs.expiry")} value={expires} onChange={setExpires} min={today()} /> : null}

      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger, marginBottom: space(3), textAlign: "center" }}>
          {error}
        </Text>
      ) : null}
      <Button title={tr("docs.send")} icon="cloud-upload-outline" onPress={submit} loading={busy} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 15, marginBottom: space(2) },
  hint: { color: colors.muted, fontSize: 14, marginTop: -space(2), marginBottom: space(3) },
  drop: {
    minHeight: 190,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    padding: space(4),
    marginBottom: space(4),
  },
  dropOn: { borderStyle: "solid", borderColor: colors.primary },
  dropIcon: { width: 64, height: 64, borderRadius: 22, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  preview: { width: "100%", height: 220, borderRadius: 12 },
});
