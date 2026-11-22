import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { savePushToken } from "./api";
import { tr } from "./i18n";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

let lastToken: string | null = null;
export const currentPushToken = () => lastToken;

/**
 * Asks for permission and saves this phone's Expo push token for the logged-in employee.
 * Silently does nothing on simulators, on web, or before the EAS project id is set.
 */
export async function registerForPush(): Promise<string | null> {
  if (Platform.OS === "web" || !Device.isDevice) return null;

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: tr("push.channel"),
      // eslint-disable-next-line import/namespace -- re-exported enum, verified by tsc
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: "#2B4A2B",
    });
  }

  const current = await Notifications.getPermissionsAsync();
  let granted = current.granted;
  if (!granted && current.canAskAgain) granted = (await Notifications.requestPermissionsAsync()).granted;
  if (!granted) return null;

  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return null;

  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    lastToken = data;
    await savePushToken(data, Platform.OS);
    return data;
  } catch {
    return null;
  }
}
