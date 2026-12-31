import { Pressable, Text } from "react-native";
import { usePalette } from "../../themeContext";
import { Icon, type IconName } from "../Icon";
import { useStyles } from "./styles";

export function SetupButton({
  label,
  icon,
  secondary,
  disabled = false,
  onPress,
}: {
  label: string;
  icon?: IconName;
  secondary?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const palette = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        !secondary && styles.primary,
        (pressed || disabled) && styles.dim,
      ]}
    >
      {icon && (
        <Icon
          name={icon}
          size={20}
          color={secondary ? palette.violetText : palette.setupInk}
        />
      )}
      <Text style={[styles.label, secondary && styles.secondary]}>{label}</Text>
    </Pressable>
  );
}
