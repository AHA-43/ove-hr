import { Ionicons } from "@expo/vector-icons";
import { branchName } from "@/lib/branch";
import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { alertBox } from "@/components/Dialog";
import { Button, Card, Row, Section, Text } from "@/components/ui";
import { friendlyError, getMgrRequests, mgrReview, typeLabel, type MgrRequest, type Opinion } from "@/lib/api";
import { daysLabel, diffDays, shortDate } from "@/lib/dates";
import { arrow, fontOf, tr } from "@/lib/i18n";
import { colors, radius, space } from "@/lib/theme";
import { useAsync } from "@/lib/useAsync";

type IconName = React.ComponentProps<typeof Ionicons>["name"];
const OPS: { v: Opinion; key: "mgr.support" | "mgr.oppose" | "mgr.neutral"; icon: IconName; fg: string; bg: string }[] = [
  { v: "support", key: "mgr.support", icon: "thumbs-up", fg: colors.success, bg: colors.successBg },
  { v: "oppose", key: "mgr.oppose", icon: "thumbs-down", fg: colors.danger, bg: colors.dangerBg },
  { v: "neutral", key: "mgr.neutral", icon: "remove-circle", fg: colors.muted, bg: colors.surfaceAlt },
];

/** Branch manager: pending leave / swap requests of the team, with an opinion for HR. */
export function MgrReviews() {
  const { data, error, retry } = useAsync(() => getMgrRequests());
  if (error || !data) return null;
  return (
    <View style={{ marginBottom: space(4) }}>
      <Section title={`${tr("mgr.pending_title")}${data.length ? ` · ${data.length}` : ""}`} />
      {!data.length ? (
        <Text style={{ color: colors.muted, marginBottom: space(2) }}>{tr("mgr.none")}</Text>
      ) : (
        data.map((r) => <ReviewCard key={r.id} r={r} onSaved={retry} />)
      )}
    </View>
  );
}

function ReviewCard({ r, onSaved }: { r: MgrRequest; onSaved: () => void }) {
  const [editing, setEditing] = useState(!r.mgr_opinion);
  const [op, setOp] = useState<Opinion | null>(r.mgr_opinion);
  const [note, setNote] = useState(r.mgr_note || "");
  const [busy, setBusy] = useState(false);
  const cur = OPS.find((o) => o.v === r.mgr_opinion);
  const what =
    r.kind === "leave" && r.from_d && r.to_d
      ? `${typeLabel(r.type ?? "")} · ${shortDate(r.from_d)} ${arrow()} ${shortDate(r.to_d)} · ${daysLabel(diffDays(r.to_d, r.from_d) + 1)}`
      : tr("mgr.swap_with", { name: r.colleague ?? "", date: r.d ? shortDate(r.d) : "" });

  async function save() {
    if (!op) return;
    setBusy(true);
    try {
      await mgrReview(r.kind, r.id, op, note.trim());
      setEditing(false);
      onSaved();
    } catch (e) {
      alertBox(tr("mgr.pending_title"), friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <Row style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
        <View style={{ flex: 1 }}>
          <Text weight="bold" style={{ fontSize: 16 }}>
            {r.name}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 13 }}>{branchName(r.branch)}</Text>
        </View>
        <View style={[styles.kind, { backgroundColor: r.kind === "leave" ? colors.successBg : colors.infoBg }]}>
          <Ionicons name={r.kind === "leave" ? "airplane" : "swap-horizontal"} size={14} color={r.kind === "leave" ? colors.success : colors.info} />
        </View>
      </Row>
      <Text style={{ marginTop: space(2) }}>{what}</Text>
      {r.note ? <Text style={{ color: colors.muted, marginTop: 2 }}>“{r.note}”</Text> : null}

      {!editing && cur ? (
        <Row style={{ marginTop: space(3), justifyContent: "space-between" }}>
          <View style={[styles.pill, { backgroundColor: cur.bg }]}>
            <Ionicons name={cur.icon} size={14} color={cur.fg} />
            <Text weight="bold" style={{ color: cur.fg, fontSize: 13 }}>
              {tr("mgr.your_opinion", { op: tr(cur.key) })}
            </Text>
          </View>
          <Pressable accessibilityRole="button" onPress={() => setEditing(true)} hitSlop={8}>
            <Text weight="medium" style={{ color: colors.accent }}>
              {tr("mgr.change")}
            </Text>
          </Pressable>
        </Row>
      ) : (
        <>
          <View style={styles.ops}>
            {OPS.map((o) => {
              const on = op === o.v;
              return (
                <Pressable
                  key={o.v}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => setOp(o.v)}
                  style={[styles.op, { backgroundColor: on ? o.fg : o.bg }]}
                >
                  <Ionicons name={o.icon} size={16} color={on ? "#fff" : o.fg} />
                  <Text weight="bold" style={{ color: on ? "#fff" : o.fg, fontSize: 14 }}>
                    {tr(o.key)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {op ? (
            <>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder={tr("mgr.note_ph")}
                placeholderTextColor={colors.muted}
                maxLength={300}
                style={[styles.note, { fontFamily: fontOf("regular") }]}
              />
              <Button title={tr("mgr.send")} icon="send-outline" onPress={save} loading={busy} />
            </>
          ) : null}
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  kind: { width: 30, height: 30, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  ops: { flexDirection: "row", gap: space(2), marginTop: space(3), marginBottom: space(3) },
  op: { flex: 1, minHeight: 44, borderRadius: radius.md, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  note: {
    minHeight: 46,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    paddingHorizontal: space(3),
    marginBottom: space(3),
    color: colors.text,
    fontSize: 15,
  },
});
