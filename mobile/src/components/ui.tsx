import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps, ReactNode } from "react";
import {
  ActivityIndicator,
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
import { SafeAreaView } from "react-native-safe-area-context";
import { friendlyError, type LeaveStatus } from "@/lib/api";
import { fontOf, tr } from "@/lib/i18n";
import { colors, radius, space, TOUCH } from "@/lib/theme";

type IconName = ComponentProps<typeof Ionicons>["name"];

export function Text({ style, weight = "regular", ...p }: TextProps & { weight?: "regular" | "medium" | "bold" }) {
  return <RNText {...p} style={[styles.text, { fontFamily: fontOf(weight) }, style]} />;
}

export function Screen({
  children,
  refreshing,
  onRefresh,
  scroll = true,
}: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  scroll?: boolean;
}) {
  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            onRefresh ? (
              <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
            ) : undefined
          }
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, { flex: 1 }]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Title({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <View style={{ marginBottom: space(5) }}>
      <Text weight="bold" style={styles.title}>
        {children}
      </Text>
      {sub ? <Text style={styles.sub}>{sub}</Text> : null}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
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
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading }}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.btn,
        variant === "primary" ? styles.btnPrimary : styles.btnOutline,
        variant === "danger" && { borderColor: colors.danger },
        (disabled || loading) && { opacity: 0.55 },
        pressed && { opacity: 0.8 },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={20} color={fg} /> : null}
          <Text weight="bold" style={{ color: fg, fontSize: 17 }}>
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

export function Field({ label, error, ...p }: TextInputProps & { label: string; error?: string }) {
  return (
    <View style={{ marginBottom: space(4) }}>
      <Text weight="medium" style={styles.label}>
        {label}
      </Text>
      <TextInput
        placeholderTextColor={colors.muted}
        {...p}
        style={[
          styles.input,
          { fontFamily: fontOf("regular") },
          !!error && { borderColor: colors.danger },
          p.multiline && { minHeight: 96, paddingTop: 12 },
        ]}
      />
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

export function Loading({ label }: { label?: string }) {
  return (
    <View style={styles.center} accessibilityLiveRegion="polite">
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={styles.centerText}>{label ?? tr("common.loading")}</Text>
    </View>
  );
}

export function Empty({ icon = "cafe-outline", title, hint }: { icon?: IconName; title: string; hint?: string }) {
  return (
    <View style={styles.center}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={34} color={colors.primary} />
      </View>
      <Text weight="bold" style={{ fontSize: 18, marginTop: space(3) }}>
        {title}
      </Text>
      {hint ? <Text style={styles.centerText}>{hint}</Text> : null}
    </View>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <View style={styles.center}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.dangerBg }]}>
        <Ionicons name="cloud-offline-outline" size={34} color={colors.danger} />
      </View>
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
  text: { color: colors.text, fontSize: 16 }, // direction and alignment follow the layout direction (RTL for Arabic only)
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space(5), paddingBottom: space(10), flexGrow: 1 },
  title: { fontSize: 28, lineHeight: 38 },
  sub: { color: colors.muted, fontSize: 15, marginTop: 2 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space(4),
    marginBottom: space(3),
  },
  btn: {
    minHeight: TOUCH,
    borderRadius: radius.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space(2),
    paddingHorizontal: space(5),
  },
  btnPrimary: { backgroundColor: colors.primary },
  btnOutline: { backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.primary },
  label: { fontSize: 15, marginBottom: space(2) },
  input: {
    minHeight: TOUCH,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: space(4),
    fontSize: 16,
    color: colors.text,
  },
  fieldError: { color: colors.danger, fontSize: 14, marginTop: space(1) },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: space(8), minHeight: 300 },
  centerText: { color: colors.muted, textAlign: "center", marginTop: space(2), lineHeight: 24 },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.surfaceAlt,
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
