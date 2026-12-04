import { NotoSansBengali_400Regular, NotoSansBengali_500Medium, NotoSansBengali_700Bold } from "@expo-google-fonts/noto-sans-bengali";
import {
  NotoSansDevanagari_400Regular,
  NotoSansDevanagari_500Medium,
  NotoSansDevanagari_700Bold,
} from "@expo-google-fonts/noto-sans-devanagari";
import { IBMPlexSansArabic_400Regular, IBMPlexSansArabic_500Medium, IBMPlexSansArabic_700Bold, useFonts } from "@expo-google-fonts/ibm-plex-sans-arabic";
import { router, Stack } from "expo-router";
import { Platform } from "react-native";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { DialogHost } from "@/components/Dialog";
import { ToastHost } from "@/components/Toast";
import { SuccessHost } from "@/components/SuccessBurst";
import { OfflineBanner } from "@/components/OfflineBanner";
import { HeaderTitle } from "@/components/ui";
import { AuthProvider, useAuth } from "@/lib/auth";
import { fontOf, I18nProvider, tr, useI18n } from "@/lib/i18n";
import { colors, isDark } from "@/lib/theme";
import { onPushNavigate, registerServiceWorker } from "@/lib/webpush";
import { installMotion } from "@/lib/motion";

installMotion();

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
    if (!done) return;
    SplashScreen.hideAsync().catch(() => {});
    // Web splash (public/index.html): let the bar finish drawing, then fade out.
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const el = document.getElementById("ove-splash");
      const at = (window as unknown as { __oveSplashAt?: number }).__oveSplashAt ?? 0;
      const wait = Math.max(0, 1300 - (Date.now() - at));
      const t = setTimeout(() => {
        el?.classList.add("gone");
        setTimeout(() => el?.remove(), 500);
      }, wait);
      return () => clearTimeout(t);
    }
  }, [done]);

  // Web: service worker for push notifications; a tapped notification opens its screen.
  useEffect(() => {
    registerServiceWorker();
    return onPushNavigate((path) => router.push(path as never));
  }, []);

  if (!done) return null;
  return (
    <>
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.primary,
        headerTitleStyle: { fontFamily: fontOf("bold") },
        headerTitle: ({ children }) => <HeaderTitle>{children}</HeaderTitle>,
        contentStyle: { backgroundColor: colors.bg },
        headerBackButtonDisplayMode: "minimal",
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="login" options={{ headerShown: false }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="leave-new" options={{ title: tr("nav.new_leave"), presentation: "modal" }} />
      <Stack.Screen name="my-penalties" options={{ title: tr("mp.title") }} />
      <Stack.Screen name="iban" options={{ title: tr("ib.title") }} />
      <Stack.Screen name="availability" options={{ title: tr("av.title") }} />
      <Stack.Screen name="suggestion" options={{ title: tr("sg.title") }} />
      <Stack.Screen name="privacy" options={{ title: tr("nav.privacy") }} />
      <Stack.Screen name="penalties" options={{ title: tr("nav.penalties") }} />
      <Stack.Screen name="attendance" options={{ title: tr("nav.attendance") }} />
      <Stack.Screen name="branches" options={{ title: tr("br.title") }} />
      <Stack.Screen name="advance-new" options={{ title: tr("adv.btn_new"), presentation: "modal" }} />
      <Stack.Screen name="swap-new" options={{ title: tr("nav.swap"), presentation: "modal" }} />
      <Stack.Screen name="reset-password" options={{ headerShown: false }} />
      <Stack.Screen name="payslips" options={{ title: tr("nav.payslips") }} />
      <Stack.Screen name="documents" options={{ title: tr("nav.documents") }} />
      <Stack.Screen name="assets" options={{ title: tr("asset.title") }} />
      <Stack.Screen name="document-new" options={{ title: tr("nav.doc_new"), presentation: "modal" }} />
      <Stack.Screen name="punch-request" options={{ title: tr("pr.title") }} />
      <Stack.Screen name="other-new" options={{ title: tr("req.q_other") }} />
      <Stack.Screen name="contracts" options={{ title: tr("ct.title") }} />
      <Stack.Screen name="announcements" options={{ title: tr("ann.title") }} />
      <Stack.Screen name="announce-new" options={{ title: tr("ann.new"), presentation: "modal" }} />
      <Stack.Screen name="permission-new" options={{ title: tr("nav.perm_new"), presentation: "modal" }} />
      <Stack.Screen name="letter-new" options={{ title: tr("nav.letter_new"), presentation: "modal" }} />
    </Stack>
    <OfflineBanner />
    <DialogHost />
    <SuccessHost />
    <ToastHost />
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
          <StatusBar style={isDark ? "light" : "dark"} />
          <LanguageKeyedRoot />
        </AuthProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
