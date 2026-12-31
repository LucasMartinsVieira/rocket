import { Pressable, ScrollView, Text, View } from "react-native";
import { useAppearanceSettings } from "../../AppearanceProvider";
import { APPEARANCE_LABELS } from "../../appearance";
import { Icon } from "../../components/Icon";
import { usePalette } from "../../themeContext";
import { useStyles } from "./styles";

type Props = {
  activityDates: string;
  onOpenActivityDates: () => void;
  onOpenAbout: () => void;
  installedVersion: string | null;
  onOpenAppearance: () => void;
  onOpenNotifications: () => void;
  onOpenProviderIntegrations: () => void;
  onOpenCredits: () => void;
  onOpenBackup: () => void;
  onOpenSetup: () => void;
};

export function SettingsScreen({
  activityDates,
  onOpenActivityDates,
  onOpenAbout,
  installedVersion,
  onOpenAppearance,
  onOpenNotifications,
  onOpenProviderIntegrations,
  onOpenCredits,
  onOpenBackup,
  onOpenSetup,
}: Props) {
  const palette = usePalette();
  const styles = useStyles();
  const { preference } = useAppearanceSettings();
  const appearanceLabel = APPEARANCE_LABELS[preference];
  return (
    <ScrollView contentContainerStyle={styles.settingsBody}>
      <Pressable
        onPress={onOpenAppearance}
        style={styles.settingsLink}
        accessibilityRole="button"
        accessibilityLabel={`Appearance, ${appearanceLabel}`}
      >
        <View style={styles.settingsLinkIcon}>
          <Icon name="moon" size={21} color={palette.violetText} />
        </View>
        <View style={styles.settingsLinkCopy}>
          <Text style={styles.settingsLinkTitle}>Appearance</Text>
          <Text style={styles.settingsLinkSubtitle}>{appearanceLabel}</Text>
        </View>
        <Icon name="chevronRight" size={20} color={palette.faint} />
      </Pressable>
      <Pressable
        onPress={onOpenActivityDates}
        style={styles.settingsLink}
        accessibilityRole="button"
        accessibilityLabel={`Activity dates, ${activityDates}`}
      >
        <View style={styles.settingsLinkIcon}>
          <Icon name="history" size={21} color={palette.violetText} />
        </View>
        <View style={styles.settingsLinkCopy}>
          <Text style={styles.settingsLinkTitle}>Activity dates</Text>
          <Text style={styles.settingsLinkSubtitle}>{activityDates}</Text>
        </View>
        <Icon name="chevronRight" size={20} color={palette.faint} />
      </Pressable>
      <Pressable
        onPress={onOpenNotifications}
        style={styles.settingsLink}
        accessibilityRole="button"
        accessibilityLabel="Notifications"
      >
        <View style={styles.settingsLinkIcon}>
          <Icon name="bell" size={21} color={palette.violetText} />
        </View>
        <View style={styles.settingsLinkCopy}>
          <Text style={styles.settingsLinkTitle}>Notifications</Text>
          <Text style={styles.settingsLinkSubtitle}>
            Calendar summaries and reminders
          </Text>
        </View>
        <Icon name="chevronRight" size={20} color={palette.faint} />
      </Pressable>
      <Pressable
        onPress={onOpenProviderIntegrations}
        style={styles.settingsLink}
        accessibilityRole="button"
        accessibilityLabel="Provider Integrations"
      >
        <View style={styles.settingsLinkIcon}>
          <Icon name="settings" size={21} color={palette.violetText} />
        </View>
        <View style={styles.settingsLinkCopy}>
          <Text style={styles.settingsLinkTitle}>Provider Integrations</Text>
          <Text style={styles.settingsLinkSubtitle}>
            Manage credentials stored on this device
          </Text>
        </View>
        <Icon name="chevronRight" size={20} color={palette.faint} />
      </Pressable>
      <Pressable
        onPress={onOpenBackup}
        style={styles.settingsLink}
        accessibilityRole="button"
        accessibilityLabel="Backup & Restore"
      >
        <View style={styles.settingsLinkIcon}>
          <Icon name="archiveRestore" size={21} color={palette.violetText} />
        </View>
        <View style={styles.settingsLinkCopy}>
          <Text style={styles.settingsLinkTitle}>Backup & Restore</Text>
          <Text style={styles.settingsLinkSubtitle}>
            Export or restore a local library snapshot
          </Text>
        </View>
        <Icon name="chevronRight" size={20} color={palette.faint} />
      </Pressable>
      <Pressable
        onPress={onOpenSetup}
        style={({ pressed }) => [
          styles.settingsLink,
          pressed && styles.pressed,
        ]}
        accessibilityRole="button"
        accessibilityLabel="Getting started"
      >
        <View style={styles.settingsLinkIcon}>
          <Icon name="sparkles" size={21} color={palette.violetText} />
        </View>
        <View style={styles.settingsLinkCopy}>
          <Text style={styles.settingsLinkTitle}>Getting started</Text>
          <Text style={styles.settingsLinkSubtitle}>
            Revisit Rocket’s setup
          </Text>
        </View>
        <Icon name="chevronRight" size={20} color={palette.faint} />
      </Pressable>
      <Pressable
        onPress={onOpenCredits}
        style={styles.settingsLink}
        accessibilityRole="button"
        accessibilityLabel="Credits"
      >
        <View style={styles.settingsLinkIcon}>
          <Icon name="book" size={21} color={palette.violetText} />
        </View>
        <View style={styles.settingsLinkCopy}>
          <Text style={styles.settingsLinkTitle}>Credits</Text>
          <Text style={styles.settingsLinkSubtitle}>
            Data sources and licenses
          </Text>
        </View>
        <Icon name="chevronRight" size={20} color={palette.faint} />
      </Pressable>
      <Pressable
        onPress={onOpenAbout}
        style={styles.settingsLink}
        accessibilityRole="button"
      >
        <View style={styles.settingsLinkIcon}>
          <Icon name="info" size={21} color={palette.violetText} />
        </View>
        <View style={styles.settingsLinkCopy}>
          <Text style={styles.settingsLinkTitle}>About</Text>
          <Text style={styles.settingsLinkSubtitle}>
            {installedVersion
              ? `Rocket ${installedVersion}`
              : "Android app updates"}
          </Text>
        </View>
        <Icon name="chevronRight" size={20} color={palette.faint} />
      </Pressable>
    </ScrollView>
  );
}
