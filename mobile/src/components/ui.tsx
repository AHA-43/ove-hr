import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps, ReactNode } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef, useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { friendlyError, type LeaveStatus } from "@/lib/api";
import { fontOf, isRtl, tr } from "@/lib/i18n";
import { colors, gradients, radius, shadow, space, TABBAR_SPACE, TOUCH } from "@/lib/theme";
import { haptic, hapticErr, m, useCountUp } from "@/lib/motion";
import { OveIcon, oveFor } from "@/components/OveIcon";
import { CupScene } from "@/components/CupArt";
import { usePullCup } from "@/components/PullCup";

type IconName = ComponentProps<typeof Ionicons>["name"];

export function Text({ style, weight = "regular", ...p }: TextProps & { weight?: "regular" | "medium" | "bold" }) {
  return <RNText {...p} style={[styles.text, { fontFamily: fontOf(weight) }, style]} />;
}

export function Screen({
  children,
  refreshing,
  onRefresh,
  scroll = true,
  fab,
}: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  scroll?: boolean;
  fab?: { label: string; icon: IconName; onPress: () => void };
}) {
  const pc = usePullCup(onRefresh, refreshing);
  const bar = useRef<unknown>(null);
  const onScroll = (e: { nativeEvent: { contentOffset: { y: number }; contentSize: { height: number }; layoutMeasurement: { height: number } } }) => {
    if (Platform.OS !== "web") return;
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const max = contentSize.height - layoutMeasurement.height;
    const node = bar.current as unknown as HTMLElement | null;
    if (node && max > 240) {
      node.style.transform = `scaleX(${Math.min(1, Math.max(0, contentOffset.y / max))})`;
      node.style.opacity = contentOffset.y > 24 ? "1" : "0";
    }
  };
  return (
    <SafeAreaView style={styles.screen} edges={["top"]} {...(m("page") as object)}>
      {scroll ? (
        <ScrollView
          ref={pc.ref}
          onScroll={onScroll}
          scrollEventThrottle={16}
          contentContainerStyle={styles.content}
          refreshControl={
            onRefresh && Platform.OS !== "web" ? (
              <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
            ) : undefined
          }
        >
          {pc.indicator}
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, { flex: 1 }]}>{children}</View>
      )}
      {scroll && Platform.OS === "web" ? <View ref={bar as never} pointerEvents="none" style={styles.progress} /> : null}
      {fab ? (
        <Pressable accessibilityRole="button" accessibilityLabel={fab.label} {...m("fab press")} onPress={() => { haptic(); fab.onPress(); }} style={styles.fab}>
          <Ionicons name={fab.icon} size={22} color={colors.onPrimary} />
          <Text weight="bold" style={{ color: colors.onPrimary, fontSize: 15 }}>
            {fab.label}
          </Text>
        </Pressable>
      ) : null}
    </SafeAreaView>
  );
}

/** Stack header title: the page name with the "ove" underline bar beneath it. */
export function HeaderTitle({ children }: { children: string }) {
  return (
    <View style={{ alignSelf: "flex-start" }}>
      <Text weight="bold" numberOfLines={1} style={{ fontSize: 18, color: colors.text }} accessibilityRole="header">
        {children}
      </Text>
      <View {...m("bar")} style={{ height: 4, backgroundColor: colors.accent, marginTop: 2 }} />
    </View>
  );
}

export function Title({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <View style={{ marginBottom: space(5), marginTop: space(2) }}>
      <View style={{ alignSelf: "flex-start" }}>
        <Text weight="bold" style={styles.title} accessibilityRole="header">
          {children}
        </Text>
        <View {...m("bar")} style={styles.titleBar} />
      </View>
      {sub ? <Text style={[styles.sub, { marginTop: space(2) }]}>{sub}</Text> : null}
    </View>
  );
}

/** Single-choice chips (radio group). */
export function Chips<T extends string | number>({
  options,
  value,
  onChange,
  fill,
}: {
  options: { value: T; label: string; icon?: IconName }[];
  value: T;
  onChange: (v: T) => void;
  /** one row, every chip the same width */
  fill?: boolean;
}) {
  return (
    <View style={[styles.chips, fill && { flexWrap: "nowrap" }]} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(o.value)}
            style={[styles.chip, on && styles.chipOn, fill && { flex: 1, minWidth: 0, paddingHorizontal: 6 }]}
          >
            {o.icon ? <Ionicons name={o.icon} size={16} color={on ? colors.onPrimary : colors.primary} /> : null}
            <Text weight="bold" style={{ color: on ? colors.onPrimary : colors.primary }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Small section heading with an optional action on the opposite side. */
export function Section({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.section}>
      <Text weight="bold" style={{ fontSize: 18 }} accessibilityRole="header">
        {title}
      </Text>
      {action && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} hitSlop={10}>
          <Text weight="medium" style={{ color: colors.accent, fontSize: 14 }}>
            {action}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function IconCircle({
  name,
  size = 44,
  color = colors.primary,
  bg = colors.primarySoft,
}: {
  name: IconName;
  size?: number;
  color?: string;
  bg?: string;
}) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2.6, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>
      <Glyph name={name} size={Math.round(size * 0.54)} color={color} />
    </View>
  );
}

/** OVE brand icon when one exists for this name, otherwise the generic icon. */
export function Glyph({ name, size, color }: { name: IconName; size: number; color: string }) {
  const o = oveFor(name);
  if (o) return <OveIcon name={o} size={size} color={color} accent={accentFor(color)} />;
  return <Ionicons name={name} size={size} color={color} />;
}
/** Light accent on dark/white glyphs, deeper olive on dark-on-light glyphs. */
export const accentFor = (c: string) => (/^#?f{3,6}$/i.test(c.replace("#", "")) || c === "#fff" || c === "#FFFFFF" ? colors.olive : colors.accent);

/** Settings-style row: tinted icon, label, optional value, chevron when tappable. */
export function ListRow({
  icon,
  label,
  value,
  onPress,
  tone,
  first,
}: {
  icon: IconName;
  label: string;
  value?: string;
  onPress?: () => void;
  tone?: { fg: string; bg: string };
  first?: boolean;
}) {
  const body = (
    <View {...m("slide")} style={[styles.listRow, !first && { borderTopWidth: 1, borderTopColor: colors.border }]}>
      <IconCircle name={icon} size={38} color={tone?.fg ?? colors.primary} bg={tone?.bg ?? colors.primarySoft} />
      <Text weight={onPress ? "medium" : "regular"} style={{ flex: 1, color: onPress ? (tone?.fg ?? colors.text) : colors.muted }}>
        {label}
      </Text>
      {value ? (
        <Text weight="medium" selectable style={{ flexShrink: 1, maxWidth: "58%" }}>
          {value}
        </Text>
      ) : null}
      {onPress ? <Ionicons name={isRtl() ? "chevron-back" : "chevron-forward"} size={18} color={colors.muted} /> : null}
    </View>
  );
  return onPress ? (
    <Pressable {...m("press")} accessibilityRole="button" onPress={() => { haptic(); onPress(); }} style={({ pressed }) => pressed && { backgroundColor: "rgba(43,74,43,0.04)" }}>
      {body}
    </Pressable>
  ) : (
    body
  );
}

/** A number that counts up when it first appears. */
export function CountUp({ value, format, style }: { value: number; format?: (n: number) => string; style?: object }) {
  const v = useCountUp(value);
  return (
    <Text weight="bold" style={style as never}>
      {format ? format(v) : String(Math.round(v))}
    </Text>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View {...m("card")} style={[styles.card, style]}>{children}</View>;
}

export function Button({
  title,
  onPress,
  variant = "primary",
  icon,
  loading,
  disabled,
}: {
  title: string;
  onPress: () => void;
  variant?: "primary" | "outline" | "danger";
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
}) {
  const fg = variant === "primary" ? colors.onPrimary : variant === "danger" ? colors.danger : colors.primary;
  const inner = loading ? (
    <ActivityIndicator color={fg} />
  ) : (
    <>
      {icon ? <Ionicons name={icon} size={20} color={fg} /> : null}
      <Text weight="bold" style={{ color: fg, fontSize: 17 }}>
        {title}
      </Text>
    </>
  );
  return (
    <Pressable
      {...m("press")}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading }}
      onPress={() => {
        haptic(12);
        onPress();
      }}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.btnWrap,
        variant === "primary" && shadow.glow,
        (disabled || loading) && { opacity: 0.55 },
        pressed && { opacity: 0.85, transform: [{ scale: 0.985 }] },
      ]}
    >
      {variant === "primary" ? (
        <LinearGradient colors={gradients.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.btn}>
          {inner}
        </LinearGradient>
      ) : (
        <View style={[styles.btn, { backgroundColor: variant === "danger" ? colors.dangerBg : colors.primarySoft }]}>{inner}</View>
      )}
    </Pressable>
  );
}

export function Field({ label, error, ...p }: TextInputProps & { label: string; error?: string }) {
  const [focus, setFocus] = useState(false);
  const [show, setShow] = useState(false);
  const secret = !!p.secureTextEntry;
  return (
    <View style={{ marginBottom: space(4) }}>
      <Text weight="medium" style={styles.label}>
        {label}
      </Text>
      <View>
      <TextInput
        placeholderTextColor={colors.muted}
        {...p}
        secureTextEntry={secret && !show}
        onFocus={(e) => {
          setFocus(true);
          p.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocus(false);
          p.onBlur?.(e);
        }}
        style={[
          styles.input,
          { fontFamily: fontOf("regular") },
          focus && styles.inputFocus,
          !!error && { borderColor: colors.danger },
          p.multiline && { minHeight: 96, paddingTop: 12 },
          secret && { paddingEnd: 52 },
        ]}
      />
      {secret ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr(show ? "pw.hide" : "pw.show")}
          onPress={() => setShow(!show)}
          hitSlop={8}
          style={{ position: "absolute", end: 6, top: 0, bottom: 0, width: 44, alignItems: "center", justifyContent: "center" }}
        >
          <Ionicons name={show ? "eye-off-outline" : "eye-outline"} size={22} color={colors.muted} />
        </Pressable>
      ) : null}
      </View>
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

/** Skeleton cards that pulse while data loads (a spinner only on native). */
export function Loading({ label }: { label?: string }) {
  if (Platform.OS !== "web")
    return (
      <View style={styles.center} accessibilityLiveRegion="polite">
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.centerText}>{label ?? tr("common.loading")}</Text>
      </View>
    );
  return (
    <View accessibilityLabel={label ?? tr("common.loading")} accessibilityLiveRegion="polite" style={{ gap: space(3), paddingTop: space(1) }}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={[styles.card, styles.skel, { animationDelay: `${i * 120}ms` } as object]}>
          <View style={{ flexDirection: "row", gap: space(3), alignItems: "center" }}>
            <View {...(m("bone") as object)} style={[styles.bone, { width: 42, height: 42, borderRadius: 14 }]} />
            <View style={{ flex: 1, gap: 8 }}>
              <View {...(m("bone") as object)} style={[styles.bone, { width: "60%", height: 14 }]} />
              <View {...(m("bone") as object)} style={[styles.bone, { width: "85%", height: 12 }]} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

const pulse = { "0%": { opacity: 1 }, "50%": { opacity: 0.45 }, "100%": { opacity: 1 } };
const enter = { "0%": { opacity: 0, transform: [{ translateY: 10 }] }, "100%": { opacity: 1, transform: [{ translateY: 0 }] } };

export function Empty({ icon = "cafe-outline", title, hint, action }: { icon?: IconName; title: string; hint?: string; action?: { title: string; onPress: () => void; icon?: IconName } }) {
  return (
    <View style={styles.center}>
      <View>
        <CupScene />
        {icon !== "cafe-outline" ? (
          <View style={{ position: "absolute", bottom: 6, end: 0 }}>
            <IconCircle name={icon} size={46} color={colors.onPrimary} bg={colors.gold} />
          </View>
        ) : null}
      </View>
      <Text weight="bold" style={{ fontSize: 18, marginTop: space(2), textAlign: "center" }}>
        {title}
      </Text>
      {hint ? <Text style={styles.centerText}>{hint}</Text> : null}
      {action ? (
        <View style={{ marginTop: space(5), alignSelf: "stretch" }}>
          <Button title={action.title} {...(action.icon ? { icon: action.icon } : {})} onPress={action.onPress} />
        </View>
      ) : null}
    </View>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  useEffect(() => {
    hapticErr();
  }, []);
  return (
    <View style={styles.center}>
      <CupScene size={130} tone="alert" />
      <Text weight="bold" style={{ fontSize: 18, marginTop: space(3) }}>
        {tr("common.load_failed")}
      </Text>
      <Text style={styles.centerText}>{friendlyError(error)}</Text>
      <View style={{ marginTop: space(4), alignSelf: "stretch" }}>
        <Button title={tr("common.retry")} icon="refresh" variant="outline" onPress={onRetry} />
      </View>
    </View>
  );
}

const STATUS: Record<LeaveStatus, { key: "status.pending" | "status.approved" | "status.rejected"; fg: string; bg: string; icon: IconName }> = {
  pending: { key: "status.pending", fg: colors.warning, bg: colors.warningBg, icon: "time-outline" },
  approved: { key: "status.approved", fg: colors.success, bg: colors.successBg, icon: "checkmark-circle-outline" },
  rejected: { key: "status.rejected", fg: colors.danger, bg: colors.dangerBg, icon: "close-circle-outline" },
};

export function StatusBadge({ status }: { status: LeaveStatus }) {
  const s = STATUS[status];
  return (
    <View style={[styles.badge, { backgroundColor: s.bg }]}>
      <Ionicons name={s.icon} size={15} color={s.fg} />
      <Text weight="bold" style={{ color: s.fg, fontSize: 13 }}>
        {tr(s.key)}
      </Text>
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[{ flexDirection: "row", alignItems: "center", gap: space(2) }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  progress: { position: "absolute", top: 0, start: 0, end: 0, height: 3, backgroundColor: colors.accent, opacity: 0, transformOrigin: "left center", ...(Platform.OS === "web" ? ({ transition: "opacity .25s, transform .08s linear" } as object) : null) } as object,
  fab: { position: "absolute", end: space(4), bottom: TABBAR_SPACE - 8, flexDirection: "row", alignItems: "center", gap: space(2), minHeight: 52, paddingHorizontal: space(5), borderRadius: 26, backgroundColor: colors.primary, ...shadow.glow, zIndex: 20 },
  text: { color: colors.text, fontSize: 16 }, // direction and alignment follow the layout direction (RTL for Arabic only)
  screen: { flex: 1, backgroundColor: colors.bg },
  content: {
    padding: space(5),
    paddingBottom: TABBAR_SPACE,
    flexGrow: 1,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    ...(Platform.OS === "web" ? ({ animationKeyframes: [enter], animationDuration: "320ms", animationTimingFunction: "ease-out" } as object) : null),
  },
  skel: Platform.OS === "web" ? ({ animationKeyframes: [pulse], animationDuration: "1.3s", animationIterationCount: "infinite" } as object) : {},
  bone: { backgroundColor: colors.surfaceAlt, borderRadius: 7 },
  title: { fontSize: 30, lineHeight: 42, letterSpacing: -0.3 },
  // The wordmark's underline: flat, square, as wide as the word.
  titleBar: { alignSelf: "stretch", height: 6, backgroundColor: colors.accent, marginTop: 2 },
  sub: { color: colors.muted, fontSize: 15, marginTop: 2 },
  section: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: space(3),
    marginBottom: space(3),
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: "rgba(22,41,26,0.05)",
    padding: space(4),
    marginBottom: space(3),
    ...shadow.sm,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space(2), marginBottom: space(4) },
  chip: {
    minHeight: 46,
    paddingHorizontal: space(4),
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary, boxShadow: "0 6px 16px rgba(43,74,43,0.3)" },
  listRow: { flexDirection: "row", alignItems: "center", gap: space(3), paddingVertical: space(3), minHeight: 56 },
  btnWrap: { borderRadius: radius.md },
  btn: {
    minHeight: TOUCH + 2,
    borderRadius: radius.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space(2),
    paddingHorizontal: space(5),
  },
  label: { fontSize: 15, marginBottom: space(2) },
  input: {
    minHeight: TOUCH + 2,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: space(4),
    fontSize: 16,
    color: colors.text,
  },
  inputFocus: { borderColor: colors.primary, boxShadow: "0 0 0 4px rgba(43,74,43,0.12)" },
  fieldError: { color: colors.danger, fontSize: 14, marginTop: space(1) },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: space(8), minHeight: 300 },
  centerText: { color: colors.muted, textAlign: "center", marginTop: space(2), lineHeight: 24 },
  emptyIcon: {
    width: 84,
    height: 84,
    borderRadius: 30,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    alignSelf: "flex-start",
  },
});
