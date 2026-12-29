import { Pressable } from "react-native";
import Svg, { Path } from "react-native-svg";
import { usePalette } from "../../themeContext";
import { Icon, type IconName } from "../Icon";
import { useStyles } from "./styles";

export function ToggleButton({
  label,
  mark,
  active,
  onPress,
}: {
  label: string;
  mark: IconName;
  active: boolean;
  onPress: () => void;
}) {
  const palette = usePalette();
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.toggleButton,
        pressed && styles.togglePressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${label} view`}
      accessibilityState={{ selected: active }}
    >
      {active ? (
        <Svg
          accessible={false}
          pointerEvents="none"
          style={styles.toggleHighlight}
          width={36}
          height={36}
          viewBox="0 0 36 36"
        >
          <Path
            d="M10 0 H26 C33 0 36 3 36 10 V26 C36 33 33 36 26 36 H10 C3 36 0 33 0 26 V10 C0 3 3 0 10 0 Z"
            fill={palette.accentSurface}
          />
        </Svg>
      ) : null}
      <Icon
        name={mark}
        size={19}
        strokeWidth={active ? 2.5 : 2}
        color={active ? palette.onAccent : palette.quiet}
      />
    </Pressable>
  );
}
