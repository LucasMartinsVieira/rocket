import { Pressable, ScrollView, Text } from "react-native";
import { NotificationSwitch } from "../../components/NotificationSwitch";
import { useActionStyles } from "../../components/shared/actions.styles";
import { TimeField } from "../../components/TimeField";
import type { useCalendarNotifications } from "../../useCalendarNotifications";
import { useStyles } from "./styles";

export function NotificationsScreen({
  summary,
  save,
  saving,
  warning,
  error,
  retry,
}: ReturnType<typeof useCalendarNotifications>) {
  const styles = useStyles();
  const actions = useActionStyles();
  return (
    <ScrollView contentContainerStyle={styles.body}>
      <Text accessibilityRole="header" style={styles.heading}>
        Calendar
      </Text>
      {summary ? (
        <>
          <NotificationSwitch
            label="Daily summary"
            description="Get one notification on days you have plans."
            enabled={summary.enabled}
            disabled={saving}
            onChange={(enabled) => void save({ ...summary, enabled })}
          />
          <TimeField
            label="Notification time"
            time={summary.time}
            disabled={saving}
            onChange={(time) => void save({ ...summary, time })}
          />
        </>
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      {!summary && error ? (
        <Pressable
          accessibilityRole="button"
          style={actions.quietAction}
          onPress={retry}
        >
          <Text style={actions.quietActionText}>Try again</Text>
        </Pressable>
      ) : null}
      {warning ? (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {warning}
        </Text>
      ) : null}
      <Text style={styles.note}>
        To get a reminder for a specific title, set a time and turn on its
        reminder when you plan it. These reminders work even when the daily
        summary is off.
      </Text>
      <Text style={styles.note}>
        Notifications can show titles and plan labels. Your device may delay
        delivery to save battery.
      </Text>
    </ScrollView>
  );
}
