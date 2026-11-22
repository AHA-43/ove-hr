import AsyncStorage from "@react-native-async-storage/async-storage";
import { getLocales } from "expo-localization";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { DevSettings, I18nManager, Platform, Pressable, StyleSheet, Text as RNText, View } from "react-native";
import { ar } from "./ar";
import { bn } from "./bn";
import { en, type Key } from "./en";
import { ne } from "./ne";

export type { Key };
export type Lang = "ar" | "en" | "bn" | "ne";

/** Native names, shown in the language picker. */
export const LANGS: { code: Lang; label: string }[] = [
  { code: "ar", label: "العربية" },
  { code: "en", label: "English" },
  { code: "bn", label: "বাংলা" },
  { code: "ne", label: "नेपाली" },
];

const DICTS: Record<Lang, Record<Key, string>> = { ar, en, bn, ne };
const STORAGE_KEY = "ove.lang";

// The current language lives at module level so plain functions (errors, dates) can translate too.
// The whole navigator is re-created when it changes (see RootLayout), so nothing shows stale text.
let current: Lang = "en";
export const getLang = () => current;
export const isRtl = () => current === "ar";
export const arrow = () => (isRtl() ? "←" : "→");

export function tr(key: Key, vars?: Record<string, string | number>): string {
  let s = DICTS[current][key] ?? en[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

const ARABIC_LATIN =
  Platform.OS === "web"
    ? { regular: "Thmanyah_400", medium: "Thmanyah_500", bold: "Thmanyah_700" }
    : { regular: "IBMPlexSansArabic_400Regular", medium: "IBMPlexSansArabic_500Medium", bold: "IBMPlexSansArabic_700Bold" };

/** Each script needs a font that has its letters; IBM Plex Sans Arabic covers Arabic and Latin only. */
export const FONT_FAMILIES: Record<Lang, { regular: string; medium: string; bold: string }> = {
  ar: ARABIC_LATIN,
  en: ARABIC_LATIN,
  bn: { regular: "NotoSansBengali_400Regular", medium: "NotoSansBengali_500Medium", bold: "NotoSansBengali_700Bold" },
  ne: { regular: "NotoSansDevanagari_400Regular", medium: "NotoSansDevanagari_500Medium", bold: "NotoSansDevanagari_700Bold" },
};
export const fontOf = (weight: "regular" | "medium" | "bold" = "regular") => FONT_FAMILIES[current][weight];

const isLang = (v: unknown): v is Lang => v === "ar" || v === "en" || v === "bn" || v === "ne";

function detect(): Lang {
  try {
    const code = getLocales()[0]?.languageCode?.toLowerCase();
    if (isLang(code)) return code;
  } catch {
    // fall through
  }
  return "en";
}

/** Returns true when the app must be restarted before the new direction takes effect (native only). */
function applyDirection(lang: Lang): boolean {
  const rtl = lang === "ar";
  if (Platform.OS === "web") {
    if (typeof document !== "undefined") {
      document.documentElement.dir = rtl ? "rtl" : "ltr";
      document.documentElement.lang = lang;
    }
    return false;
  }
  I18nManager.allowRTL(true);
  if (I18nManager.isRTL !== rtl) {
    I18nManager.forceRTL(rtl);
    return true;
  }
  return false;
}

type Ctx = { lang: Lang; rtl: boolean; setLang: (l: Lang) => void };
const I18nCtx = createContext<Ctx | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ lang: Lang; restart: boolean } | null>(null);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .catch(() => null)
      .then((v) => {
        if (!alive) return;
        const lang = isLang(v) ? v : detect();
        current = lang;
        setState({ lang, restart: applyDirection(lang) });
      });
    return () => {
      alive = false;
    };
  }, []);

  const setLang = useCallback((lang: Lang) => {
    current = lang;
    AsyncStorage.setItem(STORAGE_KEY, lang).catch(() => {});
    setState({ lang, restart: applyDirection(lang) });
  }, []);

  const value = useMemo<Ctx | null>(
    () => (state ? { lang: state.lang, rtl: state.lang === "ar", setLang } : null),
    [state, setLang],
  );

  if (!state || !value) return null;
  if (state.restart) return <RestartNotice />;
  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

export function useI18n() {
  const c = useContext(I18nCtx);
  if (!c) throw new Error("useI18n outside I18nProvider");
  return { ...c, t: tr };
}

/**
 * Switching between Arabic (right-to-left) and the other languages (left-to-right)
 * needs a full app restart on phones. Shown in all four languages on purpose.
 */
function RestartNotice() {
  const lines = [
    "لتغيير اتجاه الشاشة، أغلق التطبيق تماماً ثم افتحه من جديد.",
    "To switch the screen direction, fully close the app and open it again.",
    "স্ক্রিনের দিক পরিবর্তন করতে অ্যাপটি সম্পূর্ণ বন্ধ করে আবার খুলুন।",
    "स्क्रिनको दिशा बदल्न एप पूर्ण रूपमा बन्द गरेर फेरि खोल्नुहोस्।",
  ];
  return (
    <View style={styles.restart}>
      {lines.map((l) => (
        <RNText key={l} style={styles.restartText}>
          {l}
        </RNText>
      ))}
      {__DEV__ ? (
        <Pressable accessibilityRole="button" onPress={() => DevSettings.reload()} style={styles.restartBtn}>
          <RNText style={styles.restartBtnText}>Reload</RNText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  restart: { flex: 1, backgroundColor: "#F5F2EA", alignItems: "center", justifyContent: "center", padding: 28, gap: 16 },
  restartText: { color: "#1E2A1C", fontSize: 17, textAlign: "center", lineHeight: 26 },
  restartBtn: { marginTop: 12, backgroundColor: "#2B4A2B", borderRadius: 14, paddingHorizontal: 28, minHeight: 52, justifyContent: "center" },
  restartBtnText: { color: "#fff", fontSize: 17, fontWeight: "700" },
});
