import { Ionicons } from "@expo/vector-icons";
import { Redirect } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { useEffect, useState } from "react";
import { View, type ColorValue } from "react-native";
import { TabBar } from "@/components/TabBar";
import { getNotifications } from "@/lib/api";
import { Welcome } from "@/components/Welcome";
import { acceptConsent, hasConsent } from "@/lib/consent";
import { LanguagePicker } from "@/components/LanguagePicker";
import { Button, Empty, ErrorState, Loading, Screen } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { fontOf, tr } from "@/lib/i18n";
import { colors } from "@/lib/theme";

type IconName = React.ComponentProps<typeof Ionicons>["name"];
function icon(name: IconName) {
  return function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} color={color as string} size={size} />;
  };
}

/** Unread count for the tab badge: polled every minute, cleared when the list is opened. */
function useUnread(enabled: boolean) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const load = () =>
      getNotifications()
        .then((list) => alive && setN(list.filter((x) => !x.read_at).length))
        .catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [enabled]);
  return [n, setN] as const;
}

export default function TabsLayout() {
  const { session, link, reloadProfile, signOut } = useAuth();
  const [unread, setUnread] = useUnread(!!session && link === "linked");
  const [consent, setConsent] = useState<boolean | null>(null);
  useEffect(() => {
    if (!session || link !== "linked") return;
    hasConsent().then(setConsent).catch(() => setConsent(true)); // never block someone because the check failed
  }, [session, link]);
  if (!session) return <Redirect href="/login" />;

  if (link === "loading")
    return (
      <Screen scroll={false}>
        <Loading label={tr("tabs.loading")} />
      </Screen>
    );
  if (link === "error")
    return (
      <Screen scroll={false}>
        <ErrorState error={new Error("network")} onRetry={reloadProfile} />
      </Screen>
    );
  if (link === "unlinked")
    return (
      <Screen scroll={false}>
        <Empty
          icon="link-outline"
          title={tr("tabs.unlinked_title")}
          hint={
            (session.user.email ?? "").endsWith("@phone.ove-hr.app")
              ? tr("tabs.unlinked_phone", { phone: "+" + (session.user.email ?? "").split("@")[0] })
              : tr("tabs.unlinked_hint", { email: session.user.email ?? "" })
          }
        />
        <View style={{ gap: 12 }}>
          <Button title={tr("tabs.recheck")} icon="refresh" onPress={reloadProfile} />
          <Button title={tr("tabs.signout")} variant="outline" onPress={signOut} />
          <LanguagePicker compact />
        </View>
      </Screen>
    );

  if (consent === false)
    return (
      <Welcome
        onAgree={async () => {
          await acceptConsent().catch(() => {});
          setConsent(true);
        }}
      />
    );

  return (
    <Tabs
      tabBar={(p) => <TabBar {...p} />}
      screenListeners={({ route }) => ({
        // Opening the list marks everything read, so clear the badge on the way in and out.
        focus: () => {
          if (route.name === "notifications") setUnread(0);
        },
        blur: () => {
          if (route.name === "notifications") setUnread(0);
        },
      })}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, height: 64, paddingTop: 6 },
        tabBarLabelStyle: { fontFamily: fontOf("medium"), fontSize: 12 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: tr("tabs.home"), tabBarIcon: icon("home-outline") }} />
      <Tabs.Screen name="schedule" options={{ title: tr("tabs.schedule"), tabBarIcon: icon("calendar-outline") }} />
      <Tabs.Screen name="leave" options={{ title: tr("tabs.leave"), tabBarIcon: icon("document-text-outline") }} />
      <Tabs.Screen name="notifications" options={{
          title: tr("tabs.notifications"),
          tabBarIcon: icon("notifications-outline"),
          tabBarBadge: unread ? (unread > 9 ? "9+" : unread) : undefined,
        }} />
      <Tabs.Screen name="profile" options={{ title: tr("tabs.profile"), tabBarIcon: icon("person-outline") }} />
    </Tabs>
  );
}
