// Brand illustrations: an OVE cup whose steam is the three-window mark (●●●).
import { View } from "react-native";
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Path, Rect } from "react-native-svg";
import { m } from "@/lib/motion";
import { colors } from "@/lib/theme";

/** Large empty-state scene: soft halo, saucer, cup, rising steam dots. */
export function CupScene({ size = 150, tone = "calm" }: { size?: number; tone?: "calm" | "alert" }) {
  const body = tone === "alert" ? colors.danger : colors.primary;
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no">
      <Svg width={size} height={size} viewBox="0 0 160 160">
        <Circle cx={80} cy={84} r={66} fill={colors.primarySoft} />
        <Circle cx={80} cy={84} r={50} fill={colors.surface} opacity={0.6} />
        <Ellipse cx={80} cy={128} rx={46} ry={8} fill={colors.olive} opacity={0.45} />
        <Path d="M44 72h64v20a30 30 0 0 1-30 30h-4a30 30 0 0 1-30-30z" fill={body} />
        <Path d="M108 80h6a12 12 0 0 1 0 24h-8" stroke={body} strokeWidth={6} fill="none" strokeLinecap="round" />
        <Rect x={44} y={72} width={64} height={7} rx={3.5} fill={colors.olive} />
        <Rect x={62} y={100} width={28} height={4} rx={2} fill={colors.olive} opacity={0.9} />
      </Svg>
      <View style={{ position: "absolute", top: size * 0.2, left: 0, right: 0, flexDirection: "row", justifyContent: "center", gap: size * 0.05 }}>
        {[0, 1, 2].map((i) => (
          <View
            key={i}
            {...m("steam")}
            style={[{ width: size * 0.065, height: size * 0.065, borderRadius: size, backgroundColor: colors.accent }, { animationDelay: `${i * 280}ms` } as object]}
          />
        ))}
      </View>
    </View>
  );
}

/** Small cup that fills with coffee (0..1); `brewing` keeps it filling in a loop. */
export function FillCup({ level, brewing, size = 40 }: { level: number; brewing?: boolean; size?: number }) {
  const h = 22 * Math.max(0, Math.min(1, level));
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no">
      <Svg width={size} height={size} viewBox="0 0 40 40">
        <Defs>
          <ClipPath id="cupIn">
            <Path d="M9 13h20v9a10 10 0 0 1-10 10h0A10 10 0 0 1 9 22z" />
          </ClipPath>
        </Defs>
        <G clipPath="url(#cupIn)">
          <Rect x={8} y={brewing ? 13 : 33 - h} width={22} height={22} fill={colors.gold} {...(brewing ? m("brew") : {})} />
        </G>
        <Path d="M9 13h20v9a10 10 0 0 1-10 10h0A10 10 0 0 1 9 22z" stroke={colors.primary} strokeWidth={2.4} fill="none" strokeLinejoin="round" />
        <Path d="M29 16h2a4 4 0 0 1 0 8h-2" stroke={colors.primary} strokeWidth={2.4} fill="none" strokeLinecap="round" />
        <Circle cx={14} cy={7} r={1.6} fill={colors.accent} opacity={level >= 1 || brewing ? 1 : 0.25} />
        <Circle cx={19} cy={6} r={1.6} fill={colors.accent} opacity={level >= 1 || brewing ? 1 : 0.25} />
        <Circle cx={24} cy={7} r={1.6} fill={colors.accent} opacity={level >= 1 || brewing ? 1 : 0.25} />
      </Svg>
    </View>
  );
}
