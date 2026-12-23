import { useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";
import { requestCalendarPermission } from "../../calendarNotifications";
import { usePalette } from "../../themeContext";
import { useStyles } from "./styles";

export function NotificationSwitch({
  label,
  description,
  enabled,
  disabled,
  onChange,
}: {
  label: string;
  description?: string;
  enabled: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  const styles = useStyles();
  const palette = usePalette();
  const [asking, setAsking] = useState(false);
  const toggle = async () => {
    if (enabled) return onChange(false);
    setAsking(true);
    const allowed = await requestCalendarPermission();
    setAsking(false);
    if (allowed) onChange(true);
  };
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={description}
      accessibilityState={{
        checked: enabled,
        disabled: disabled || asking,
        busy: asking,
      }}
      disabled={disabled || asking}
      onPress={() => void toggle()}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.copy}>
        <Text style={styles.label}>{label}</Text>
        {description ? (
          <Text style={styles.description}>{description}</Text>
        ) : null}
      </View>
      <View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <Switch
          value={enabled}
          disabled={disabled || asking}
          trackColor={{ true: palette.violet }}
        />
      </View>
    </Pressable>
  );
}
