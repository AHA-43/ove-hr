import { hapticErr, m } from "@/lib/motion";
import { Ionicons } from "@/components/Icon";
import { useEffect, useState } from "react";
import { Alert, Modal, Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/components/ui";
import { tr } from "@/lib/i18n";
import { colors, radius, shadow, space } from "@/lib/theme";

export type DialogButton = { text: string; style?: "default" | "cancel" | "destructive"; onPress?: () => void };
type DialogState = { title: string; message?: string; buttons: DialogButton[] };

let show: ((d: DialogState) => void) | null = null;

/**
 * Same call shape as Alert.alert, but works on the web too (react-native-web's Alert is a no-op,
 * so confirmations such as sign-out silently did nothing in the browser).
 */
export function alertBox(title: string, message?: string, buttons?: DialogButton[]) {
  const list = buttons?.length ? buttons : [{ text: tr("common.ok") }];
  if (!buttons?.length && /failed|error|تعذّر|فشل|خطأ/i.test(title)) hapticErr();
  if (show) show({ title, message, buttons: list });
  else Alert.alert(title, message, list);
}

/** Mount once near the root. */
export function DialogHost() {
  const [d, setD] = useState<DialogState | null>(null);
  useEffect(() => {
    show = setD;
    return () => {
      if (show === setD) show = null;
    };
  }, []);
  if (!d) return null;
  const danger = d.buttons.some((b) => b.style === "destructive");
  const press = (b: DialogButton) => {
    setD(null);
    b.onPress?.();
  };
  const cancel = d.buttons.find((b) => b.style === "cancel");
  return (
    <Modal transparent visible animationType="fade" onRequestClose={() => (cancel ? press(cancel) : setD(null))}>
      <Pressable style={styles.backdrop} onPress={() => (cancel ? press(cancel) : undefined)} accessibilityRole="none">
        <Pressable {...(m("dlg") as object)} style={styles.card} onPress={() => {}} accessibilityRole="alert" accessibilityViewIsModal>
          <View style={[styles.icon, { backgroundColor: danger ? colors.dangerBg : colors.primarySoft }]}>
            <Ionicons name={danger ? "alert-circle" : "checkmark-circle"} size={30} color={danger ? colors.danger : colors.primary} />
          </View>
          <Text weight="bold" style={styles.title}>
            {d.title}
          </Text>
          {d.message ? <Text style={styles.msg}>{d.message}</Text> : null}
          <View style={styles.row}>
            {d.buttons.map((b) => {
              const destructive = b.style === "destructive";
              const isCancel = b.style === "cancel";
              return (
                <Pressable
                  key={b.text}
                  accessibilityRole="button"
                  onPress={() => press(b)}
                  style={({ pressed }) => [
                    styles.btn,
                    {
                      backgroundColor: destructive ? colors.danger : isCancel ? colors.surfaceAlt : colors.primary,
                    },
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <Text weight="bold" style={{ color: isCancel ? colors.text : "#fff", fontSize: 16 }}>
                    {b.text}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15,31,18,0.45)",
    alignItems: "center",
    justifyContent: "center",
    padding: space(6),
  },
  card: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: space(6),
    alignItems: "center",
    ...shadow.lg,
  },
  icon: { width: 60, height: 60, borderRadius: 22, alignItems: "center", justifyContent: "center", marginBottom: space(3) },
  title: { fontSize: 20, textAlign: "center" },
  msg: { color: colors.muted, textAlign: "center", marginTop: space(2), lineHeight: 24 },
  row: { flexDirection: "row", gap: space(3), marginTop: space(5), alignSelf: "stretch" },
  btn: { flex: 1, minHeight: 50, borderRadius: radius.md, alignItems: "center", justifyContent: "center", paddingHorizontal: space(3) },
});
