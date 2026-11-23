import { Ionicons } from "@expo/vector-icons";
import { View } from "react-native";
import { Text } from "@/components/ui";
import { tr } from "@/lib/i18n";
import { checkPassword, type PwRule } from "@/lib/password";
import { colors, radius, space } from "@/lib/theme";

const RULES: { k: PwRule; key: "pw.r_len" | "pw.r_letter" | "pw.r_digit" | "pw.r_simple" }[] = [
  { k: "len", key: "pw.r_len" },
  { k: "letter", key: "pw.r_letter" },
  { k: "digit", key: "pw.r_digit" },
  { k: "simple", key: "pw.r_simple" },
];

/** Live checklist under a new-password field: each rule turns green when met. */
export function PasswordRules({ pw }: { pw: string }) {
  const c = checkPassword(pw);
  const all = RULES.every((r) => c[r.k]);
  const started = pw.length > 0;
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        marginTop: -space(2),
        marginBottom: space(4),
        padding: space(3),
        borderRadius: radius.md,
        backgroundColor: all ? colors.successBg : colors.surfaceAlt,
        gap: 6,
      }}
    >
      <Text weight="bold" style={{ fontSize: 13, color: all ? colors.success : started ? colors.warning : colors.muted }}>
        {all ? tr("pw.ok") : started ? tr("pw.not_yet") : tr("pw.title")}
      </Text>
      {RULES.map((r) => {
        const ok = c[r.k];
        const fg = ok ? colors.success : started ? colors.danger : colors.muted;
        return (
          <View key={r.k} style={{ flexDirection: "row", alignItems: "center", gap: 8 }} accessibilityLabel={`${tr(r.key)}: ${ok ? "✓" : "✗"}`}>
            <Ionicons name={ok ? "checkmark-circle" : started ? "close-circle" : "ellipse-outline"} size={18} color={fg} />
            <Text style={{ fontSize: 13, color: ok ? colors.success : started ? colors.text : colors.muted, flex: 1 }}>{tr(r.key)}</Text>
          </View>
        );
      })}
      {all ? null : started ? <Text style={{ fontSize: 12, color: colors.muted }}>{tr("pw.example")}</Text> : null}
    </View>
  );
}
