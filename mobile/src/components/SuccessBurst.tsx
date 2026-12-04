import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { Text } from "@/components/ui";
import { hapticOk, m } from "@/lib/motion";
import { colors, radius, shadow, space } from "@/lib/theme";

let show: ((t: string) => void) | null = null;

/** A short, friendly "done" moment: a green circle draws itself, the tick follows, then it fades. Falls back to nothing
 *  if the host is not mounted (the caller still navigates). */
export function flashSuccess(text: string) {
  hapticOk();
  show?.(text);
}

export function SuccessHost() {
  const [t, setT] = useState<string | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    show = (txt) => {
      setT(txt);
      clearTimeout(timer);
      timer = setTimeout(() => setT(null), 1500);
    };
    return () => {
      show = null;
      clearTimeout(timer);
    };
  }, []);
  if (!t) return null;
  return (
    <View pointerEvents="none" style={styles.wrap} accessibilityLiveRegion="polite" accessibilityLabel={t}>
      <View {...m("sheet")} style={styles.card}>
        <Svg width={72} height={72} viewBox="0 0 72 72">
          <Circle cx={36} cy={36} r={30} stroke={colors.success} strokeWidth={4} fill={colors.successBg} {...(m("draw") as object)} />
          <Path d="M23 37l9 9 18-20" stroke={colors.success} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none" {...(m("tick") as object)} />
        </Svg>
        <Text weight="bold" style={{ fontSize: 17, marginTop: space(3), textAlign: "center" }}>
          {t}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", top: 0, bottom: 0, start: 0, end: 0, alignItems: "center", justifyContent: "center", zIndex: 9999, backgroundColor: "rgba(10,20,12,0.28)" },
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, paddingVertical: space(6), paddingHorizontal: space(8), alignItems: "center", ...shadow.lg },
});
