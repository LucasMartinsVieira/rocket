import { isRunningInExpoGo } from "expo";
import * as Notifications from "expo-notifications";
import { Alert, Linking, Platform } from "react-native";
import {
  type CalendarPlan,
  isCalendarDate,
  type MediaEntry,
  planTimestamp,
} from "./model";

// Expo Go 58 can throw on both Android channel APIs (expo/expo#53907).
// Omit the channel when scheduling there so Expo uses its fallback channel.
export const usesExpoGoFallbackChannel =
  Platform.OS === "android" && isRunningInExpoGo();
const channelId =
  Platform.OS === "android" && !usesExpoGoFallbackChannel
    ? "calendar"
    : undefined;
const prefix = "rocket.calendar.";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

async function ensureChannel() {
  if (!channelId) return;
  await Notifications.setNotificationChannelAsync(channelId, {
    name: "Calendar",
    importance: Notifications.AndroidImportance.DEFAULT,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
  });
}

function authorized(permission: Notifications.NotificationPermissionsStatus) {
  return (
    permission.granted ||
    permission.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
  );
}

async function calendarChannelEnabled() {
  if (!channelId) return true;
  const channel = await Notifications.getNotificationChannelAsync(channelId);
  return channel?.importance !== Notifications.AndroidImportance.NONE;
}

export async function requestCalendarPermission() {
  try {
    await ensureChannel();
    let permission = await Notifications.getPermissionsAsync();
    if (!authorized(permission) && permission.canAskAgain) {
      permission = await Notifications.requestPermissionsAsync();
    }
    if (authorized(permission) && (await calendarChannelEnabled())) return true;
  } catch (error) {
    if (__DEV__) console.warn("Calendar notification setup failed", error);
    showNotificationAlert(
      "Could not enable notifications",
      usesExpoGoFallbackChannel
        ? "Try again. If the problem continues, check Expo Go’s notification settings in Android."
        : "Try again. If the problem continues, check Rocket’s notification settings on your device.",
    );
    return false;
  }
  showNotificationAlert(
    "Notifications are off",
    usesExpoGoFallbackChannel
      ? "Allow notifications for Expo Go in Android settings, then try again in Rocket."
      : "Allow notifications in your device settings to receive calendar reminders. You can still save plans.",
  );
  return false;
}

function showNotificationAlert(title: string, message: string) {
  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    {
      text: "Open settings",
      onPress: () =>
        void Linking.openSettings().catch(() =>
          Alert.alert("Could not open settings"),
        ),
    },
  ]);
}

export type CalendarTarget = { day: string; mediaId?: string };

export function calendarTarget(
  request: Notifications.NotificationRequest,
): CalendarTarget | null {
  const data = request.content.data;
  if (
    !request.identifier.startsWith(prefix) ||
    typeof data?.day !== "string" ||
    !isCalendarDate(data.day)
  )
    return null;
  return {
    day: data.day,
    mediaId: typeof data.mediaId === "string" ? data.mediaId : undefined,
  };
}

type CalendarAlert = CalendarTarget & {
  identifier: string;
  at: number;
  title: string;
  body: string;
};

export function calendarAlerts(
  plans: CalendarPlan[],
  entries: MediaEntry[],
  now: number,
  summaryTime?: string,
): CalendarAlert[] {
  const titles = new Map(entries.map((entry) => [entry.id, entry.title]));
  const alerts: CalendarAlert[] = [];
  const days = new Map<string, string[]>();
  for (const { id, day, time, mediaId, reminder, label } of plans) {
    const title = titles.get(mediaId);
    if (!title) continue;
    if (summaryTime) {
      // Plans arrive in agenda order, including untimed plans at the end.
      const lines = days.get(day) ?? [];
      lines.push(`${time ?? "Anytime"} · ${title}`);
      days.set(day, lines);
    }
    if (!time || !reminder) continue;
    const at = planTimestamp(day, time);
    if (at <= now) continue;
    alerts.push({
      identifier: `${prefix}plan.${id}`,
      day,
      mediaId,
      at,
      title,
      body: `${label ? `${label} · ` : ""}Planned for ${time}`,
    });
  }
  if (summaryTime) {
    for (const [day, lines] of days) {
      const at = planTimestamp(day, summaryTime);
      if (at <= now) continue;
      const visible = lines.slice(0, 3);
      if (lines.length > 3) visible.push(`+${lines.length - 3} more`);
      alerts.push({
        identifier: `${prefix}summary.${day}`,
        day,
        at,
        title: `${lines.length} ${lines.length === 1 ? "plan" : "plans"} for today`,
        body: visible.join("\n"),
      });
    }
  }
  return alerts.sort((a, b) => a.at - b.at);
}

async function reconcile(
  plans: CalendarPlan[],
  entries: MediaEntry[],
  summaryTime?: string,
) {
  const alerts = calendarAlerts(plans, entries, Date.now(), summaryTime);
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const permitted =
    (!summaryTime && !alerts.length) ||
    (authorized(await Notifications.getPermissionsAsync()) &&
      (await calendarChannelEnabled()));
  const limit = Platform.OS === "ios" ? 64 : 450;
  const wanted = new Map(
    (permitted ? alerts.slice(0, limit) : []).map((item) => [
      item.identifier,
      item,
    ]),
  );
  let failed = false;
  for (const { identifier, content } of scheduled) {
    if (!identifier.startsWith(prefix)) continue;
    const next = wanted.get(identifier);
    if (
      next &&
      content.data?.at === next.at &&
      content.title === next.title &&
      content.body === next.body &&
      content.data.mediaId === next.mediaId
    ) {
      wanted.delete(identifier);
    } else {
      try {
        await Notifications.cancelScheduledNotificationAsync(identifier);
      } catch {
        failed = true;
      }
    }
  }
  if (wanted.size) await ensureChannel();
  for (const { identifier, title, body, day, mediaId, at } of wanted.values()) {
    if (at <= Date.now()) continue;
    try {
      await Notifications.scheduleNotificationAsync({
        identifier,
        content: {
          title,
          body,
          sound: "default",
          data: mediaId ? { day, mediaId, at } : { day, at },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: at,
          channelId,
        },
      });
    } catch {
      failed = true;
    }
  }
  if (failed) throw new Error("Could not update calendar notifications.");
  if (!permitted)
    return usesExpoGoFallbackChannel
      ? "Notifications are blocked. Allow notifications for Expo Go in Android settings."
      : "Notifications are blocked. Allow calendar notifications for Rocket in device settings.";
  if (alerts.length > limit)
    return `Only the next ${limit} notifications are scheduled. Open Rocket to schedule more as they arrive.`;
  return "";
}

// Serialize edits so a slower, older update cannot overwrite a newer schedule.
let queue = Promise.resolve();
export function syncCalendarNotifications(
  plans: CalendarPlan[],
  entries: MediaEntry[],
  summaryTime?: string,
) {
  const result = queue.then(() => reconcile(plans, entries, summaryTime));
  queue = result.then(
    () => {},
    () => {},
  );
  return result;
}
