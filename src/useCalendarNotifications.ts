import * as Notifications from "expo-notifications";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { AppState } from "react-native";
import {
  type CalendarTarget,
  calendarTarget,
  syncCalendarNotifications,
} from "./calendarNotifications";
import type { CalendarPlan, MediaEntry } from "./model";
import {
  type DailySummary,
  notificationRepository,
} from "./repositories/notificationRepository";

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
  const [summary, setSummary] = useState<DailySummary | null>(null);
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!ready || summary || error) return;
    let active = true;
    notificationRepository.load().then(
      (saved) => {
        if (active) setSummary(saved);
      },
      () => {
        if (active) setError("Could not load notification settings.");
      },
    );
    return () => {
      active = false;
    };
  }, [ready, summary, error]);
  const save = async (next: DailySummary) => {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    setError("");
    try {
      await notificationRepository.save(next);
      setSummary(next);
    } catch {
      setError("Could not save notification settings. Try again.");
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };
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
    if (!ready || !summary) return;
    let active = true;
    const update = async () => {
      const message = await syncCalendarNotifications(
        plans,
        entries,
        summary.enabled ? summary.time : undefined,
      ).catch(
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
  }, [ready, plans, entries, summary]);
  return {
    warning,
    summary,
    saving,
    error,
    save,
    retry: () => setError(""),
  };
}
