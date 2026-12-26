import DateTimePicker, {
  DateTimePickerAndroid,
} from "@react-native-community/datetimepicker";
import { type ReactNode, useRef, useState } from "react";
import {
  Alert,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { formatCalendarDate, todayCalendarDate } from "../../model";
import { usePalette } from "../../themeContext";
import { Icon } from "../Icon";
import { useActivityStyles } from "./styles";

export function Action({
  label,
  onPress,
  primary,
  danger,
  disabled,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  danger?: boolean;
  disabled?: boolean;
}) {
  const s = useActivityStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        primary && s.primary,
        (pressed || disabled) && s.pressed,
      ]}
    >
      <Text style={[s.label, primary && s.primaryLabel, danger && s.error]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function ActivitySheet({
  children,
  onClose,
  busy,
}: {
  children: ReactNode;
  onClose: () => void;
  busy?: boolean;
}) {
  const s = useActivityStyles();
  return (
    <Modal
      transparent
      onRequestClose={() => {
        if (!busy) onClose();
      }}
    >
      <View style={s.overlay}>
        <Pressable
          accessible={false}
          disabled={busy}
          style={s.fill}
          onPress={onClose}
        />
        <SafeAreaView edges={["bottom"]} style={s.sheet}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={s.content}
          >
            {children}
            <Action label="Cancel" disabled={busy} onPress={onClose} />
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

export function DateField({
  label,
  value,
  onChange,
  onClear,
  disabled,
}: {
  label: string;
  value: string | null;
  onChange: (day: string) => void;
  onClear?: () => void;
  disabled?: boolean;
}) {
  const s = useActivityStyles();
  const palette = usePalette();
  const [open, setOpen] = useState(false);
  const day = value ? new Date(`${value}T12:00:00`) : new Date();
  const pick = () => {
    Keyboard.dismiss();
    if (Platform.OS !== "android") return setOpen(!open);
    DateTimePickerAndroid.open({
      mode: "date",
      value: day,
      onValueChange: (_, next) => onChange(todayCalendarDate(next)),
      onError: () =>
        Alert.alert("Could not open the date picker", "Please try again."),
    });
  };
  return (
    <View>
      <View style={s.row}>
        <Pressable
          accessibilityRole="button"
          disabled={disabled}
          style={({ pressed }) => [s.field, pressed && s.pressed]}
          onPress={pick}
        >
          <Text style={s.hint}>{label}</Text>
          <Text style={s.label}>
            {value ? formatCalendarDate(value) : "Choose date"}
          </Text>
        </Pressable>
        {value && onClear ? (
          <Pressable
            accessibilityLabel={`Clear ${label.toLowerCase()}`}
            accessibilityRole="button"
            disabled={disabled}
            style={s.button}
            onPress={() => {
              setOpen(false);
              onClear();
            }}
          >
            <Icon name="x" size={18} color={palette.muted} />
          </Pressable>
        ) : null}
      </View>
      {open ? (
        <DateTimePicker
          mode="date"
          value={day}
          display="spinner"
          textColor={palette.ink}
          onValueChange={(_, next) => onChange(todayCalendarDate(next))}
        />
      ) : null}
    </View>
  );
}

export function useActivityWrite() {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(task: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch {
      setError("Could not save your changes. Please try again.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return { busy, error, run };
}
