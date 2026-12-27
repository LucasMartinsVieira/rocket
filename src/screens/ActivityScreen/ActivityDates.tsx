import { Pressable, ScrollView, Text, View } from "react-native";
import { DATE_PREFERENCES, type DatePreference } from "../../activity";
import {
  useActivityStyles,
  useActivityWrite,
} from "../../components/ActivityControls";
import { Icon, type IconName } from "../../components/Icon";
import { usePalette } from "../../themeContext";
import { usePreferenceOptions } from "../shared/preferenceOptions.styles";
import { useStyles } from "./styles";

const choices: Record<DatePreference, { icon: IconName; description: string }> =
  {
    "Ask me": {
      icon: "ask",
      description: "Choose a date each time or skip it.",
    },
    "Use today’s date": {
      icon: "calendarCheck",
      description: "Automatically fill in missing dates using your local time.",
    },
    "Don’t ask": {
      icon: "calendarOff",
      description: "Leave dates blank until you add them yourself.",
    },
  };

export function ActivityDates({
  preference,
  onChange,
}: {
  preference: DatePreference;
  onChange: (value: DatePreference) => Promise<void>;
}) {
  const s = useActivityStyles();
  const styles = useStyles();
  const options = usePreferenceOptions();
  const palette = usePalette();
  const { run, busy, error } = useActivityWrite();
  return (
    <ScrollView contentContainerStyle={styles.dateSettings}>
      <Text style={styles.dateIntro}>
        Choose how Rocket records dates when you start or finish a title.
      </Text>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Activity dates"
        style={options.options}
      >
        {DATE_PREFERENCES.map((option) => {
          const selected = preference === option;
          const { icon, description } = choices[option];
          return (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityLabel={option}
              accessibilityHint={description}
              accessibilityState={{ checked: selected, disabled: busy }}
              disabled={busy}
              onPress={() => void run(() => onChange(option))}
              style={({ pressed }) => [
                options.option,
                styles.dateOption,
                selected && options.selectedOption,
                pressed && options.pressed,
              ]}
            >
              <Icon
                name={icon}
                size={22}
                color={selected ? palette.violetText : palette.muted}
              />
              <View style={styles.dateCopy}>
                <Text style={styles.dateLabel}>{option}</Text>
                <Text style={styles.dateDescription}>{description}</Text>
              </View>
              <View style={[options.mark, selected && options.selectedMark]}>
                {selected ? (
                  <Icon name="check" color={palette.onViolet} size={14} />
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      {error ? (
        <Text style={s.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <View style={styles.dateNote}>
        <Icon name="trophy" size={18} color={palette.muted} />
        <Text style={[styles.dateDescription, s.fill]}>
          Goals only count titles with a finish date. You can add or edit dates
          in a title’s activity history.
        </Text>
      </View>
    </ScrollView>
  );
}
