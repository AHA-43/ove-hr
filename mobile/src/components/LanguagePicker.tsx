import { Pressable, StyleSheet, Text as RNText, View } from "react-native";
import { FONT_FAMILIES, LANGS, tr, useI18n } from "@/lib/i18n";
import { colors, radius, space } from "@/lib/theme";

/** Four language chips. Each label is written in its own script and font. */
export function LanguagePicker({ compact }: { compact?: boolean }) {
  const { lang, setLang } = useI18n();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={tr("lang.title")} style={[styles.row, compact && { gap: space(2) }]}>
      {LANGS.map((l) => {
        const on = l.code === lang;
        return (
          <Pressable
            key={l.code}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => !on && setLang(l.code)}
            style={[styles.chip, on && styles.chipOn]}
          >
            <RNText
              style={{
                fontFamily: FONT_FAMILIES[l.code][on ? "bold" : "medium"],
                fontSize: 15,
                color: on ? colors.onPrimary : colors.primary,
              }}
            >
              {l.label}
            </RNText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: space(2) },
  chip: {
    minHeight: 44,
    minWidth: 76,
    paddingHorizontal: space(4),
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  chipOn: { backgroundColor: colors.primary },
});
