import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/components/ui";
import { tr } from "@/lib/i18n";
import { m } from "@/lib/motion";
import { isOffline, onOfflineChange } from "@/lib/offline";
import { colors, shadow } from "@/lib/theme";

/** Small pill at the top while the app is showing its saved copy (no internet). */
export function OfflineBanner() {
  const [off, setOff] = useState(isOffline());
  const insets = useSafeAreaInsets();
  useEffect(() => {
    const un = onOfflineChange(setOff);
    const goOn = () => setOff(false);
    if (typeof window !== "undefined") window.addEventListener("online", goOn);
    return () => {
      un();
      if (typeof window !== "undefined") window.removeEventListener("online", goOn);
    };
  }, []);
  if (!off) return null;
  return (
    <View pointerEvents="none" style={{ position: "absolute", top: insets.top + 6, left: 0, right: 0, alignItems: "center", zIndex: 50 }}>
      <View
        {...m("sheet")}
        accessibilityLiveRegion="polite"
        style={{ flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.text, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, ...shadow.md }}
      >
        <Ionicons name="cloud-offline" size={15} color={colors.bg} />
        <Text weight="bold" style={{ color: colors.bg, fontSize: 13 }}>
          {tr("off.banner")}
        </Text>
      </View>
    </View>
  );
}
