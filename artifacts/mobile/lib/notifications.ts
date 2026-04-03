import * as Notifications from "expo-notifications";
import { AppState, Platform } from "react-native";
import { supabase } from "./supabase";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

function localTodayString(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

async function isDailyCheckinComplete(): Promise<boolean> {
  try {
    const { data } = await supabase
      .from("checkins")
      .select("id")
      .eq("data", localTodayString())
      .maybeSingle();
    return !!data;
  } catch {
    return false;
  }
}

async function isMonthlyCheckinComplete(monthKey: string): Promise<boolean> {
  try {
    const { data } = await supabase
      .from("checkins")
      .select("id")
      .eq("data", monthKey)
      .maybeSingle();
    return !!data;
  } catch {
    return false;
  }
}

async function scheduleAll(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();

  // ── 1. Daily morning reminder — every day at 08:30 ──────────────────────────
  await Notifications.scheduleNotificationAsync({
    identifier: "daily-morning",
    content: {
      title: "Bússola",
      body: "Bom dia. Hora de preencher seu check-in diário.",
    },
    trigger: {
      hour: 8,
      minute: 30,
      repeats: true,
    } as Notifications.DailyTriggerInput,
  });

  // ── 2. Conditional night reminder — today at 21:30 if not yet completed ──────
  const now = new Date();
  const nightTime = new Date();
  nightTime.setHours(21, 30, 0, 0);

  if (now < nightTime) {
    const dailyDone = await isDailyCheckinComplete();
    if (!dailyDone) {
      await Notifications.scheduleNotificationAsync({
        identifier: `daily-night-${localTodayString()}`,
        content: {
          title: "Bússola",
          body: "Você ainda não preencheu seu check-in diário hoje.",
        },
        trigger: nightTime,
      });
      console.log("[notifications] night reminder scheduled for 21:30 today");
    } else {
      console.log("[notifications] daily check-in already done — skipping night reminder");
    }
  }

  // ── 3. Monthly notification — day 7 at 08:30 for each pending month ──────────
  for (let i = 0; i < 12; i++) {
    const target = new Date(now.getFullYear(), now.getMonth() + i, 7, 8, 30, 0, 0);
    if (target <= now) continue;

    const monthKey = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, "0")}-01`;
    const monthlyDone = await isMonthlyCheckinComplete(monthKey);
    if (monthlyDone) {
      console.log(`[notifications] monthly check-in for ${monthKey} already done — skipping`);
      continue;
    }

    await Notifications.scheduleNotificationAsync({
      identifier: `monthly-${monthKey}`,
      content: {
        title: "Bússola",
        body: "Hora de atualizar seu check-in mensal.",
      },
      trigger: target,
    });
  }

  console.log("[notifications] scheduling complete");
}

let appStateListener: { remove: () => void } | null = null;

export async function setupNotifications(): Promise<void> {
  if (Platform.OS === "web") return;

  const { status: existing } = await Notifications.getPermissionsAsync();
  let finalStatus = existing;
  if (existing !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== "granted") {
    console.log("[notifications] permission not granted — skipping setup");
    return;
  }

  await scheduleAll();

  // Re-run scheduling on every app foreground so the night reminder is
  // recalculated based on the latest check-in state
  if (!appStateListener) {
    appStateListener = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        console.log("[notifications] app resumed — re-checking schedules");
        scheduleAll().catch(() => {});
      }
    });
  }
}

// Called immediately after a successful daily check-in save
export async function cancelNightReminder(): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    await Notifications.cancelScheduledNotificationAsync(`daily-night-${localTodayString()}`);
    console.log("[notifications] night reminder cancelled after check-in save");
  } catch {
    // Notification may not exist yet — safe to ignore
  }
}

// Called immediately after a successful monthly check-in save
export async function cancelMonthlyReminder(): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    const d = new Date();
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
    await Notifications.cancelScheduledNotificationAsync(`monthly-${monthKey}`);
    console.log("[notifications] monthly reminder cancelled after check-in save");
  } catch {
    // Safe to ignore
  }
}
