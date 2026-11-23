import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { Platform, Pressable, View } from "react-native";
import { Button, Card, Row, Text } from "@/components/ui";
import { tr } from "@/lib/i18n";
import { colors, space } from "@/lib/theme";

type PromptEvent = Event & { prompt: () => Promise<void> };
let deferred: PromptEvent | null = null;
if (Platform.OS === "web" && typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as PromptEvent;
  });
}

const KEY = "ove.installHintClosed";

/** Web only: invites the employee to add the app to the home screen, so it opens like a normal app. */
export function InstallHint() {
  const [show, setShow] = useState(false);
  const [canPrompt, setCanPrompt] = useState(false);
  const ios = Platform.OS === "web" && typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const standalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone) return;
    let alive = true;
    AsyncStorage.getItem(KEY)
      .catch(() => null)
      .then((v) => {
        if (alive && !v) {
          setShow(true);
          setCanPrompt(!!deferred);
        }
      });
    const t = setInterval(() => setCanPrompt(!!deferred), 1500);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  if (!show) return null;
  const close = () => {
    setShow(false);
    AsyncStorage.setItem(KEY, "1").catch(() => {});
  };

  return (
    <Card style={{ borderWidth: 1, borderColor: "rgba(126,139,99,0.4)", backgroundColor: colors.surface }}>
      <Row style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
        <Row style={{ flex: 1, gap: space(3) }}>
          <Ionicons name="phone-portrait-outline" size={26} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text weight="bold">{tr("install.title")}</Text>
            <Text style={{ color: colors.muted, fontSize: 14, marginTop: 2 }}>
              {canPrompt ? tr("install.android") : ios ? tr("install.ios") : tr("install.other")}
            </Text>
          </View>
        </Row>
        <Pressable onPress={close} hitSlop={12} accessibilityLabel={tr("common.dismiss")}>
          <Ionicons name="close" size={20} color={colors.muted} />
        </Pressable>
      </Row>
      {canPrompt ? (
        <View style={{ marginTop: space(3) }}>
          <Button
            title={tr("install.btn")}
            icon="download-outline"
            onPress={async () => {
              await deferred?.prompt().catch(() => {});
              deferred = null;
              close();
            }}
          />
        </View>
      ) : null}
    </Card>
  );
}
