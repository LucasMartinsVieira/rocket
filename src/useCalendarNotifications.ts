import * as Notifications from "expo-notifications";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { AppState } from "react-native";
import {
  type CalendarTarget,
  calendarTarget,
  syncCalendarNotifications,
} from "./calendarNotifications";
import type { CalendarPlan, MediaEntry } from "./model";

export function useCalendarNotifications({
  ready,
  plans,
  entries,
  canNavigate,
  onOpen,
}: {
  ready: boolean;
  plans: CalendarPlan[];
  entries: MediaEntry[];
  canNavigate: boolean;
  onOpen: (target: CalendarTarget) => void;
}) {
  const [warning, setWarning] = useState("");
  const response = Notifications.useLastNotificationResponse();
  const handled = useRef<Notifications.NotificationResponse | null>(null);
  const open = useEffectEvent(onOpen);
  useEffect(() => {
    if (!ready || !canNavigate || !response || response === handled.current)
      return;
    const target = calendarTarget(response.notification.request);
    if (
      !target ||
      response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER
    )
      return;
    handled.current = response;
    Notifications.clearLastNotificationResponse();
    open(target);
  }, [ready, canNavigate, response]);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    const update = async () => {
      const message = await syncCalendarNotifications(plans, entries).catch(
        () =>
          "Could not update calendar notifications. Reopen Rocket to retry.",
      );
      if (active) setWarning(message);
    };
    void update();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void update();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [ready, plans, entries]);
  return { warning };
}
