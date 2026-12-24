import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { usesExpoGoFallbackChannel } from "../../calendarNotifications";
import { Icon } from "../../components/Icon";
import { NotificationSwitch } from "../../components/NotificationSwitch";
import { TimeField } from "../../components/TimeField";
import { usePalette } from "../../themeContext";
import type { useCalendarNotifications } from "../../useCalendarNotifications";
import { useStyles } from "./styles";

export function NotificationsScreen({
  summary,
  save,
  saving,
  warning,
  error,
  retry,
  onOpenCalendar,
}: ReturnType<typeof useCalendarNotifications> & {
  onOpenCalendar: () => void;
}) {
  const styles = useStyles();
  const palette = usePalette();
  return (
    <ScrollView contentContainerStyle={styles.body}>
      {summary ? (
        <View style={styles.summary}>
          <NotificationSwitch
            icon="calendar"
            label="Daily summary"
            description="Only on days you have plans."
            enabled={summary.enabled}
            disabled={saving}
            onChange={(enabled) => void save({ ...summary, enabled })}
          />
          <View style={styles.divider} />
          <TimeField
            highlighted
            label="Send at"
            time={summary.time}
            disabled={saving}
            onChange={(time) => void save({ ...summary, time })}
          />
        </View>
      ) : !error ? (
        <ActivityIndicator
          color={palette.violetText}
          accessibilityLabel="Loading notification settings"
        />
      ) : null}
      {error || warning ? (
        <View style={styles.notice}>
          <Icon name="triangleAlert" size={19} color={palette.error} />
          <View style={styles.copy}>
            {error ? (
              <Text accessibilityRole="alert" style={styles.error}>
                {error}
              </Text>
            ) : null}
            {warning ? (
              <Text accessibilityLiveRegion="polite" style={styles.error}>
                {warning}
              </Text>
            ) : null}
            {!summary && error ? (
              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.link,
                  pressed && styles.pressed,
                ]}
                onPress={retry}
              >
                <Text style={styles.linkText}>Try again</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
      <View style={styles.reminders}>
        <Icon name="bell" size={21} color={palette.violetText} />
        <View style={styles.copy}>
          <Text accessibilityRole="header" style={styles.heading}>
            Plan reminders
          </Text>
          <Text style={styles.description}>
            Set a time and turn on “Remind me” for any plan. This works even
            with the daily summary off.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={onOpenCalendar}
            style={({ pressed }) => [styles.link, pressed && styles.pressed]}
          >
            <Text style={styles.linkText}>Open calendar</Text>
            <Icon name="chevronRight" size={17} color={palette.violetText} />
          </Pressable>
        </View>
      </View>
      <View style={styles.device}>
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Opens this app’s settings on your device"
          onPress={() =>
            void Linking.openSettings().catch(() =>
              Alert.alert(
                "Could not open device settings",
                "Open your device’s Settings app to manage notifications.",
              ),
            )
          }
          style={({ pressed }) => [
            styles.deviceLink,
            pressed && styles.pressed,
          ]}
        >
          <Icon name="settingsAlt" size={21} color={palette.muted} />
          <View style={styles.copy}>
            <Text style={styles.deviceTitle}>Device settings</Text>
            <Text style={styles.note}>
              {usesExpoGoFallbackChannel
                ? "If alerts don’t arrive, open Expo Go’s notification settings and turn on “Miscellaneous” if listed."
                : "Manage notification permissions"}
            </Text>
          </View>
          <Icon name="externalLink" size={17} color={palette.muted} />
        </Pressable>
        <Text style={styles.note}>
          Notifications can show titles and plan labels. Battery saver may delay
          delivery.
        </Text>
      </View>
    </ScrollView>
  );
}
