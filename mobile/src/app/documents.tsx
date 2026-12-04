import { Swipeable } from "@/components/Swipeable";
import { undoable } from "@/components/Toast";
import { Ionicons } from "@/components/Icon";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { alertBox } from "@/components/Dialog";
import { Button, Card, Empty, ErrorState, IconCircle, Loading, Row, Screen, StatusBadge, Text } from "@/components/ui";
import { cancelDocument, docUrl, friendlyError, getDocuments, type DocKind, type MyDocument } from "@/lib/api";
import { shortDate } from "@/lib/dates";
import { tr, type Key } from "@/lib/i18n";
import { openAfter } from "@/lib/pickFile";
import { colors, space } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";

type IconName = React.ComponentProps<typeof Ionicons>["name"];
export const DOC_META: Record<DocKind, { key: Key; icon: IconName; fg: string; bg: string }> = {
  health: { key: "doc.health", icon: "medkit", fg: colors.success, bg: colors.successBg },
  iqama: { key: "doc.iqama", icon: "card", fg: colors.info, bg: colors.infoBg },
  passport: { key: "doc.passport", icon: "globe", fg: colors.gold, bg: colors.sand },
  contract: { key: "doc.contract", icon: "document-text", fg: colors.primary, bg: colors.primarySoft },
  letter: { key: "doc.letter", icon: "mail-open", fg: colors.gold, bg: colors.sand },
  other: { key: "doc.other", icon: "document-attach", fg: colors.muted, bg: colors.surfaceAlt },
};

export default function Documents() {
  const { data, error, loading, refreshing, refresh, retry } = useAsync(getDocuments);
  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Text style={{ color: colors.muted, marginBottom: space(4) }}>{tr("ids.private")}</Text>
      <View style={{ marginBottom: space(4) }}>
        <Button title={tr("nav.doc_new")} icon="cloud-upload-outline" onPress={() => router.push("/document-new")} />
      </View>
      {loading ? (
        <Loading />
      ) : error || !data ? (
        <ErrorState error={error} onRetry={retry} />
      ) : !data.length ? (
        <Empty icon="folder-open-outline" title={tr("docs.empty_title")} hint={tr("docs.empty_hint")} action={{ title: tr("nav.doc_new"), icon: "cloud-upload-outline", onPress: () => router.push("/document-new") }} />
      ) : (
        data.map((d) => <DocCard key={d.id} d={d} onChanged={retry} />)
      )}
    </Screen>
  );
}

function DocCard({ d, onChanged }: { d: MyDocument; onChanged: () => void }) {
  const [busy] = useState(false);
  const [gone, setGone] = useState(false);
  const m = DOC_META[d.kind] ?? DOC_META.other;
  const pdf = d.mime === "application/pdf";

  function view() {
    openAfter(() => docUrl(d.path)).catch((e) => alertBox(tr("common.load_failed"), friendlyError(e)));
  }
  function cancel() {
    undoable({
      text: tr("common.cancelled"),
      hide: setGone,
      commit: () => cancelDocument(d),
      onDone: onChanged,
      onFail: (e) => alertBox(tr("common.cancel_failed"), friendlyError(e)),
    });
  }

  if (gone) return null;
  return (
    <Swipeable enabled={d.source === "employee" && d.status === "pending"} onAction={cancel}>
    <Card>
      <Row style={{ gap: space(3), alignItems: "flex-start" }}>
        <IconCircle name={m.icon} color={m.fg} bg={m.bg} />
        <View style={{ flex: 1 }}>
          <Row style={{ justifyContent: "space-between" }}>
            <Text weight="bold" style={{ fontSize: 17, flexShrink: 1 }}>
              {tr(m.key)}
            </Text>
            {d.source === "employee" ? <StatusBadge status={d.status} /> : null}
          </Row>
          {d.doc_no ? <Text style={styles.meta}>{tr("docs.no", { no: d.doc_no })}</Text> : null}
          {d.expires_on ? <Text style={styles.meta}>{tr("docs.expires", { date: `${shortDate(d.expires_on)} ${d.expires_on.slice(0, 4)}` })}</Text> : null}
          <Text style={[styles.meta, { fontSize: 12 }]}>
            {d.source === "employee" ? tr("docs.by_you") : tr("docs.by_hr")} · {shortDate(d.created_at.slice(0, 10))}
          </Text>
          {d.note ? (
            <Text style={{ color: d.status === "rejected" ? colors.danger : colors.success, marginTop: 2 }}>
              {tr("common.admin_note", { note: d.note })}
            </Text>
          ) : null}
        </View>
      </Row>
      <Row style={{ marginTop: space(3), gap: space(2) }}>
        <Pressable accessibilityRole="button" onPress={view} style={styles.action}>
          <Ionicons name={pdf ? "document-outline" : "image-outline"} size={18} color={colors.primary} />
          <Text weight="bold" style={{ color: colors.primary }}>
            {tr("docs.view")}
          </Text>
        </Pressable>
        {d.source === "employee" && d.status === "pending" ? (
          <Pressable accessibilityRole="button" onPress={cancel} disabled={busy} style={[styles.action, { backgroundColor: colors.dangerBg }]}>
            {busy ? <ActivityIndicator color={colors.danger} /> : <Ionicons name="trash-outline" size={18} color={colors.danger} />}
            <Text weight="bold" style={{ color: colors.danger }}>
              {tr("common.cancel_request")}
            </Text>
          </Pressable>
        ) : null}
      </Row>
    </Card>
    </Swipeable>
  );
}

const styles = StyleSheet.create({
  meta: { color: colors.muted, fontSize: 14, marginTop: 2 },
  action: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 42,
    paddingHorizontal: space(4),
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
  },
});
