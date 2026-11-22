import { Ionicons } from "@expo/vector-icons";
import { Redirect } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { View, type ColorValue } from "react-native";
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

export default function TabsLayout() {
  const { session, link, reloadProfile, signOut } = useAuth();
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
          hint={tr("tabs.unlinked_hint", { email: session.user.email ?? "" })}
        />
        <View style={{ gap: 12 }}>
          <Button title={tr("tabs.recheck")} icon="refresh" onPress={reloadProfile} />
          <Button title={tr("tabs.signout")} variant="outline" onPress={signOut} />
          <LanguagePicker compact />
        </View>
      </Screen>
    );

  return (
    <Tabs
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
      <Tabs.Screen name="notifications" options={{ title: tr("tabs.notifications"), tabBarIcon: icon("notifications-outline") }} />
      <Tabs.Screen name="profile" options={{ title: tr("tabs.profile"), tabBarIcon: icon("person-outline") }} />
    </Tabs>
  );
}
