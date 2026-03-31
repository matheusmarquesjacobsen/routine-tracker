import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function setupNotifications(): Promise<void> {
  if (Platform.OS === "web") return;

  const { status: existing } = await Notifications.getPermissionsAsync();
  let finalStatus = existing;
  if (existing !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== "granted") return;

  await Notifications.cancelAllScheduledNotificationsAsync();

  // Daily at 8am
  await Notifications.scheduleNotificationAsync({
    content: {
      title: "Bússola",
      body: "Bom dia! Hora de fazer seu check-in de hoje.",
    },
    trigger: {
      hour: 8,
      minute: 0,
      repeats: true,
    } as Notifications.DailyTriggerInput,
  });

  // Monthly — 5th of each month at 8am (next 12 occurrences)
  const now = new Date();
  for (let i = 0; i < 12; i++) {
    const target = new Date(now.getFullYear(), now.getMonth() + i, 5, 8, 0, 0, 0);
    if (target <= now) continue;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: "Bússola — Check-in do mês",
        body: "Check-in do mês disponível! Reserve 2 minutos para atualizar suas metas.",
      },
      trigger: target,
    });
  }
}
