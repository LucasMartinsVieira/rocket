import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  withTiming,
} from "react-native-reanimated";
import { requestCalendarPermission } from "../../calendarNotifications";
import { usePalette } from "../../themeContext";
import { Icon, type IconName } from "../Icon";
import { thumbTravel, useStyles } from "./styles";

const transition = {
  duration: 150,
  easing: Easing.out(Easing.cubic),
  reduceMotion: ReduceMotion.System,
};

export function NotificationSwitch({
  label,
  icon,
  description,
  enabled,
  disabled,
  onChange,
}: {
  label: string;
  icon?: IconName;
  description?: string;
  enabled: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  const styles = useStyles();
  const palette = usePalette();
  const [asking, setAsking] = useState(false);
  const trackColor = enabled ? palette.violet : palette.surfaceHighest;
  const thumbColor = enabled ? palette.onViolet : palette.muted;
  const track = useAnimatedStyle(() => ({
    backgroundColor: withTiming(trackColor, transition),
  }));
  const thumb = useAnimatedStyle(() => ({
    backgroundColor: withTiming(thumbColor, transition),
    marginStart: withTiming(enabled ? thumbTravel : 0, transition),
  }));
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
      {icon ? <Icon name={icon} size={21} color={palette.violetText} /> : null}
      <View style={styles.copy}>
        <Text style={[styles.label, icon && styles.heading]}>{label}</Text>
        {description ? (
          <Text style={styles.description}>{description}</Text>
        ) : null}
      </View>
      <Animated.View
        style={[styles.track, track, (disabled || asking) && styles.disabled]}
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <Animated.View style={[styles.thumb, thumb]} />
      </Animated.View>
    </Pressable>
  );
}
