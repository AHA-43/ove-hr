import { NotoSansBengali_400Regular, NotoSansBengali_500Medium, NotoSansBengali_700Bold } from "@expo-google-fonts/noto-sans-bengali";
import {
  NotoSansDevanagari_400Regular,
  NotoSansDevanagari_500Medium,
  NotoSansDevanagari_700Bold,
} from "@expo-google-fonts/noto-sans-devanagari";
import { IBMPlexSansArabic_400Regular, IBMPlexSansArabic_500Medium, IBMPlexSansArabic_700Bold, useFonts } from "@expo-google-fonts/ibm-plex-sans-arabic";
import { Stack } from "expo-router";
import { Platform } from "react-native";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { DialogHost } from "@/components/Dialog";
import { AuthProvider, useAuth } from "@/lib/auth";
import { fontOf, I18nProvider, tr, useI18n } from "@/lib/i18n";
import { colors } from "@/lib/theme";

/** Thmanyah Sans is used with the publisher's written permission; it ships as web fonts only, so phones use IBM Plex. */
const THMANYAH = Platform.OS === "web"
  ? {
      Thmanyah_400: require("../../assets/fonts/thmanyah-sans-Regular.woff2"),
      Thmanyah_500: require("../../assets/fonts/thmanyah-sans-Medium.woff2"),
      Thmanyah_700: require("../../assets/fonts/thmanyah-sans-Bold.woff2"),
    }
  : {};

SplashScreen.preventAutoHideAsync().catch(() => {});

function Root() {
  const { ready } = useAuth();
  const [fontsLoaded, fontError] = useFonts({
    ...THMANYAH,
    IBMPlexSansArabic_400Regular,
    IBMPlexSansArabic_500Medium,
    IBMPlexSansArabic_700Bold,
    NotoSansBengali_400Regular,
    NotoSansBengali_500Medium,
    NotoSansBengali_700Bold,
    NotoSansDevanagari_400Regular,
    NotoSansDevanagari_500Medium,
    NotoSansDevanagari_700Bold,
  });
  const done = ready && (fontsLoaded || !!fontError);

  useEffect(() => {
    if (done) SplashScreen.hideAsync().catch(() => {});
  }, [done]);

  if (!done) return null;
  return (
    <>
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.primary,
        headerTitleStyle: { fontFamily: fontOf("bold") },
        contentStyle: { backgroundColor: colors.bg },
        headerBackButtonDisplayMode: "minimal",
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="login" options={{ headerShown: false }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="leave-new" options={{ title: tr("nav.new_leave"), presentation: "modal" }} />
      <Stack.Screen name="privacy" options={{ title: tr("nav.privacy") }} />
      <Stack.Screen name="penalties" options={{ title: tr("nav.penalties") }} />
      <Stack.Screen name="attendance" options={{ title: tr("nav.attendance") }} />
      <Stack.Screen name="branches" options={{ title: tr("br.title") }} />
      <Stack.Screen name="advance-new" options={{ title: tr("adv.btn_new"), presentation: "modal" }} />
      <Stack.Screen name="swap-new" options={{ title: tr("nav.swap"), presentation: "modal" }} />
      <Stack.Screen name="reset-password" options={{ headerShown: false }} />
    </Stack>
    <DialogHost />
    </>
  );
}

/** Re-creates every screen when the language changes, so all text, dates and fonts refresh together. */
function LanguageKeyedRoot() {
  const { lang } = useI18n();
  return <Root key={lang} />;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <AuthProvider>
          <StatusBar style="dark" />
          <LanguageKeyedRoot />
        </AuthProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
