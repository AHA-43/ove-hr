import { Ionicons } from "@expo/vector-icons";
import { Redirect } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { View, type ColorValue } from "react-native";
import { Button, Empty, ErrorState, Loading, Screen } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { colors, fonts } from "@/lib/theme";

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
        <Loading label="جارٍ تحميل ملفك…" />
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
          title="حسابك غير مرتبط بملف موظف"
          hint={`سجّلت الدخول بالبريد ${session.user.email}. اطلب من الموارد البشرية إضافة هذا البريد في ملفك، ثم اضغط "تحقق مرة أخرى".`}
        />
        <View style={{ gap: 12 }}>
          <Button title="تحقق مرة أخرى" icon="refresh" onPress={reloadProfile} />
          <Button title="تسجيل الخروج" variant="outline" onPress={signOut} />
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
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 12 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "الرئيسية", tabBarIcon: icon("home-outline") }} />
      <Tabs.Screen name="schedule" options={{ title: "جدولي", tabBarIcon: icon("calendar-outline") }} />
      <Tabs.Screen name="leave" options={{ title: "الإجازات", tabBarIcon: icon("airplane-outline") }} />
      <Tabs.Screen name="notifications" options={{ title: "الإشعارات", tabBarIcon: icon("notifications-outline") }} />
      <Tabs.Screen name="profile" options={{ title: "حسابي", tabBarIcon: icon("person-outline") }} />
    </Tabs>
  );
}
