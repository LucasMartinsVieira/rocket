import DateTimePicker, {
  DateTimePickerAndroid,
} from "@react-native-community/datetimepicker";
import { useState } from "react";
import { Alert, Keyboard, Platform, Pressable, Text, View } from "react-native";
import { usePalette } from "../../themeContext";
import { Icon } from "../Icon";
import { useActionStyles } from "../shared/actions.styles";
import { useStyles } from "./styles";

function clockTime(date: Date) {
  return [date.getHours(), date.getMinutes()]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

export function TimeField({
  label,
  time,
  disabled,
  highlighted = false,
  onChange,
  onClear,
}: {
  label: string;
  time: string | null;
  disabled?: boolean;
  highlighted?: boolean;
  onChange: (time: string) => void;
  onClear?: () => void;
}) {
  const styles = useStyles();
  const actions = useActionStyles();
  const palette = usePalette();
  const [draft, setDraft] = useState<Date | null>(null);
  const open = () => {
    Keyboard.dismiss();
    const value = time ? new Date(`2000-01-01T${time}:00`) : new Date();
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        mode: "time",
        value,
        onValueChange: (_, next) => onChange(clockTime(next)),
        onError: () =>
          Alert.alert("Could not open the time picker", "Please try again."),
      });
    } else {
      setDraft(value);
    }
  };
  return (
    <View>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}, ${time ?? "Anytime"}`}
          disabled={disabled}
          onPress={open}
          style={({ pressed }) => [
            styles.field,
            highlighted && styles.spacious,
            pressed && styles.pressed,
          ]}
        >
          <Icon
            name="clock"
            size={highlighted ? 21 : 18}
            color={palette.muted}
          />
          <Text style={styles.label}>{label}</Text>
          <View style={[styles.value, highlighted && styles.highlight]}>
            <Text style={styles.time}>{time ?? "Anytime"}</Text>
            <Icon
              name="chevronRight"
              size={17}
              color={highlighted ? palette.violetText : palette.muted}
            />
          </View>
        </Pressable>
        {time && onClear ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear time"
            style={actions.quietAction}
            disabled={disabled}
            onPress={() => {
              setDraft(null);
              onClear();
            }}
          >
            <Icon name="x" size={18} color={palette.muted} />
          </Pressable>
        ) : null}
      </View>
      {draft ? (
        <>
          <DateTimePicker
            mode="time"
            display="spinner"
            value={draft}
            textColor={palette.ink}
            onValueChange={(_, next) => setDraft(next)}
          />
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              style={actions.quietAction}
              onPress={() => setDraft(null)}
            >
              <Text style={actions.quietActionText}>Cancel</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={disabled}
              style={actions.quietAction}
              onPress={() => {
                onChange(clockTime(draft));
                setDraft(null);
              }}
            >
              <Text style={actions.quietActionText}>Done</Text>
            </Pressable>
          </View>
        </>
      ) : null}
    </View>
  );
}
