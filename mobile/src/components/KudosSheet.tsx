import { m } from "@/lib/motion";
import { useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { Button, Text } from "@/components/ui";
import { flashSuccess } from "@/components/SuccessBurst";
import { friendlyError, sendKudos } from "@/lib/api";
import { alertBox } from "@/components/Dialog";
import { tr } from "@/lib/i18n";
import { colors, radius, shadow, space } from "@/lib/theme";

const PRESETS = ["k1", "k2", "k3"] as const;

/** Manager sheet: pick one of three warm messages and send a thank-you notification to a team member. */
export function KudosSheet({ who, onClose }: { who: { id: string; name: string } | null; onClose: () => void }) {
  const [pick, setPick] = useState<(typeof PRESETS)[number]>("k1");
  const [busy, setBusy] = useState(false);
  if (!who) return null;
  async function send() {
    if (!who) return;
    setBusy(true);
    try {
      await sendKudos(who.id, pick);
      onClose();
      flashSuccess(tr("kudos.sent"));
    } catch (e) {
      alertBox(tr("kudos.title"), friendlyError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.back} onPress={onClose} accessibilityLabel={tr("common.dismiss")}>
        <Pressable {...(m("dlg") as object)} style={styles.card} onPress={() => {}}>
          <Text weight="bold" style={{ fontSize: 20, textAlign: "center" }}>
            🌟 {tr("kudos.title")}
          </Text>
          <Text style={{ color: colors.muted, textAlign: "center", marginTop: 4, marginBottom: space(4) }}>{tr("kudos.sub", { name: who.name.split(" ")[0] ?? who.name })}</Text>
          {PRESETS.map((k) => (
            <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: pick === k }} onPress={() => setPick(k)} style={[styles.opt, pick === k && styles.optOn]}>
              <Text weight="medium" style={{ color: pick === k ? colors.onPrimary : colors.text, textAlign: "center" }}>
                {tr(`notif.${k}`)}
              </Text>
            </Pressable>
          ))}
          <View style={{ height: space(2) }} />
          <Button title={tr("kudos.send")} icon="heart-outline" onPress={send} loading={busy} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  back: { flex: 1, backgroundColor: "rgba(10,20,12,0.5)", justifyContent: "center", padding: space(5) },
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: space(5), ...shadow.lg },
  opt: { padding: space(4), borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border, marginBottom: space(2), backgroundColor: colors.surface },
  optOn: { backgroundColor: colors.primary, borderColor: colors.primary },
});
