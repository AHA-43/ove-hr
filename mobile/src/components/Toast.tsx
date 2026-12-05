import { Ionicons } from "@/components/Icon";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/components/ui";
import { haptic, hapticErr, m } from "@/lib/motion";
import { tr } from "@/lib/i18n";
import { refreshAll } from "@/lib/useAsync";
import { colors, radius, shadow, space } from "@/lib/theme";

type T = { id: number; text: string; action?: string; onAction?: () => void; ms: number; bad?: boolean };
let push: ((t: Omit<T, "id">) => void) | null = null;

/** Small bottom message. With `action` it shows a button (e.g. Undo) and stays a little longer. */
export function toast(text: string, opts: { action?: string; onAction?: () => void; ms?: number; bad?: boolean } = {}) {
  if (opts.bad) hapticErr();
  else haptic(10);
  push?.({ text, ...(opts.bad ? { bad: true } : {}), ...(opts.action ? { action: opts.action } : {}), ...(opts.onAction ? { onAction: opts.onAction } : {}), ms: opts.ms ?? (opts.action ? 5200 : 2600) });
}

/**
 * Undo instead of "are you sure?": the change is only really made after the grace period.
 * `hide(true)` hides the item at once, `hide(false)` brings it back if the person taps Undo.
 * The timer lives outside the screen, so leaving the screen still commits (never loses the action).
 */
export function undoable(opts: { text: string; hide: (h: boolean) => void; commit: () => Promise<void>; onDone: () => void; onFail: (e: unknown) => void }) {
  let undone = false;
  opts.hide(true);
  toast(opts.text, {
    action: tr("common.undo"),
    onAction: () => {
      undone = true;
      opts.hide(false);
    },
    ms: 5200,
  });
  setTimeout(() => {
    if (undone) return;
    opts.commit().then(opts.onDone, (e) => {
      opts.hide(false);
      opts.onFail(e);
    });
  }, 5300);
}

/**
 * Optimistic send: the caller has already shown the success moment and left the form; the request runs in the
 * background. If it fails the person is told why and can retry in one tap (the payload is kept in `send`).
 */
export function sendInBackground(send: () => Promise<unknown>, onFail: (e: unknown) => string) {
  const attempt = () =>
    send().then(refreshAll, (e) =>
      toast(onFail(e), { bad: true, action: tr("common.retry"), onAction: attempt, ms: 9000 }),
    );
  void attempt();
}

export function ToastHost() {
  const [t, setT] = useState<T | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let n = 0;
    push = (x) => {
      setT({ ...x, id: ++n });
      clearTimeout(timer);
      timer = setTimeout(() => setT(null), x.ms);
    };
    return () => {
      push = null;
      clearTimeout(timer);
    };
  }, []);
  if (!t) return null;
  return (
    <View pointerEvents="box-none" style={styles.wrap}>
      <View key={t.id} {...m("sheet")} accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.bar}>
        <Ionicons name={t.bad ? "alert-circle" : "checkmark-circle"} size={20} color={t.bad ? "#ffb4a8" : "#9be3b4"} />
        <Text style={styles.txt}>{t.text}</Text>
        {t.action ? (
          <Pressable
            accessibilityRole="button"
            hitSlop={10}
            onPress={() => {
              t.onAction?.();
              setT(null);
            }}
            style={styles.btn}
          >
            <Text weight="bold" style={{ color: colors.gold, fontSize: 15 }}>
              {t.action}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", start: 0, end: 0, bottom: 84, alignItems: "center", zIndex: 9998, paddingHorizontal: space(4) },
  bar: { flexDirection: "row", alignItems: "center", gap: space(3), backgroundColor: "#1d2a20", borderRadius: radius.lg, paddingVertical: 12, paddingHorizontal: space(4), maxWidth: 480, width: "100%", ...shadow.lg },
  txt: { color: "#fff", flex: 1, fontSize: 15 },
  btn: { minHeight: 44, justifyContent: "center", paddingHorizontal: space(2) },
});
