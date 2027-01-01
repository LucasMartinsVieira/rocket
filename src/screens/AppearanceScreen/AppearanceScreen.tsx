import { Pressable, ScrollView, Text, View } from "react-native";
import { useAppearanceSettings } from "../../AppearanceProvider";
import { APPEARANCE_LABELS, type AppearancePreference } from "../../appearance";
import { Icon } from "../../components/Icon";
import { darkPalette, lightPalette, type Palette } from "../../theme";
import { usePalette } from "../../themeContext";
import { usePreferenceOptions } from "../shared/preferenceOptions.styles";
import { useStyles } from "./styles";

const choices: readonly AppearancePreference[] = ["dark", "light", "device"];

function ThemeSwatch({
  colors,
  preview,
}: {
  colors: readonly Palette[];
  preview: boolean;
}) {
  const styles = useStyles();
  return (
    <View
      style={[styles.swatch, preview && styles.largeSwatch]}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      {colors.map((color) => (
        <View
          key={color.background}
          style={[styles.swatchHalf, { backgroundColor: color.background }]}
        >
          <View
            style={[styles.swatchHeader, { backgroundColor: color.violet }]}
          />
          <View style={styles.swatchCovers}>
            <View
              style={[
                styles.swatchCover,
                { backgroundColor: color.surfaceHighest },
              ]}
            />
            <View
              style={[
                styles.swatchCover,
                { backgroundColor: color.surfaceHighest },
              ]}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

export function AppearanceScreen({ setup = false }: { setup?: boolean }) {
  const { preference, failedChoice, select } = useAppearanceSettings();
  const palette = usePalette();
  const styles = useStyles();
  const options = usePreferenceOptions();

  const content = (
    <>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Theme"
        style={[options.options, setup && styles.previews]}
      >
        {choices.map((choice) => {
          const selected = choice === preference;
          const colors =
            choice === "device"
              ? [lightPalette, darkPalette]
              : [choice === "light" ? lightPalette : darkPalette];
          return (
            <Pressable
              key={choice}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityHint={
                choice === "device"
                  ? "Uses your device’s light or dark appearance"
                  : undefined
              }
              onPress={() => select(choice)}
              style={({ pressed }) => [
                setup ? styles.choice : options.option,
                !setup && selected && options.selectedOption,
                pressed && options.pressed,
              ]}
            >
              <View
                style={setup && [styles.frame, selected && styles.selected]}
              >
                <ThemeSwatch colors={colors} preview={setup} />
              </View>
              <Text
                style={
                  setup
                    ? [styles.caption, selected && styles.active]
                    : styles.optionLabel
                }
              >
                {APPEARANCE_LABELS[choice]}
              </Text>
              {(!setup || selected) && (
                <View
                  style={[
                    options.mark,
                    selected && options.selectedMark,
                    setup && styles.tick,
                  ]}
                >
                  {selected ? (
                    <Icon name="check" size={14} color={palette.onViolet} />
                  ) : null}
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
      {failedChoice ? (
        <View style={styles.error}>
          <Text accessibilityLiveRegion="polite" style={styles.errorText}>
            Could not save your appearance.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => select(failedChoice)}
            style={styles.retry}
          >
            <Text style={styles.retryText}>Try again</Text>
          </Pressable>
        </View>
      ) : null}
    </>
  );
  return setup ? (
    content
  ) : (
    <ScrollView contentContainerStyle={styles.content}>{content}</ScrollView>
  );
}
