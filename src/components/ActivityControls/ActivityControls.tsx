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
import { Icon, type IconName } from "../Icon";
import { useActivityStyles } from "./styles";

export function Action({
  label,
  onPress,
  primary,
  disabled,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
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
        primary && disabled && s.inactivePrimary,
        (pressed || (disabled && !primary)) && s.pressed,
      ]}
    >
      <Text
        style={[
          s.label,
          primary && s.primaryLabel,
          primary && disabled && s.inactiveLabel,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function ActivitySheet({
  children,
  onClose,
  busy,
  title,
  titleIcon,
  subtitle,
  headerAction,
  closeLabel = "Close activity editor",
  footer,
}: {
  children: ReactNode;
  onClose: () => void;
  busy?: boolean;
  title?: string;
  titleIcon?: IconName;
  subtitle?: string;
  headerAction?: ReactNode;
  closeLabel?: string;
  footer?: ReactNode;
}) {
  const s = useActivityStyles();
  const palette = usePalette();
  const dismiss = () => {
    if (!busy) onClose();
  };
  return (
    <Modal transparent onRequestClose={dismiss}>
      <View style={s.overlay}>
        <Pressable
          accessible={false}
          disabled={busy}
          style={s.fill}
          onPress={onClose}
        />
        <SafeAreaView
          edges={["bottom"]}
          style={s.sheet}
          accessibilityViewIsModal
          onAccessibilityEscape={dismiss}
        >
          <ScrollView
            automaticallyAdjustKeyboardInsets
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={
              title && footer ? s.editorContent : s.content
            }
          >
            {title ? (
              <View style={s.row}>
                {titleIcon && (
                  <Icon name={titleIcon} size={24} color={palette.violetText} />
                )}
                <View style={s.fill}>
                  <Text style={s.heading} accessibilityRole="header">
                    {title}
                  </Text>
                  {subtitle ? (
                    <Text style={s.hint} accessibilityLiveRegion="polite">
                      {subtitle}
                    </Text>
                  ) : null}
                </View>
                {headerAction}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={closeLabel}
                  accessibilityState={{ disabled: !!busy }}
                  disabled={busy}
                  onPress={dismiss}
                  style={({ pressed }) => [
                    s.close,
                    (pressed || busy) && s.pressed,
                  ]}
                >
                  <Icon name="x" size={20} color={palette.muted} />
                </Pressable>
              </View>
            ) : null}
            {children}
            {!title ? (
              <Action label="Cancel" disabled={busy} onPress={onClose} />
            ) : null}
          </ScrollView>
          {footer}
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
  icon,
  optional,
}: {
  label: string;
  value: string | null;
  onChange: (day: string) => void;
  onClear?: () => void;
  disabled?: boolean;
  icon?: "calendar" | "calendarCheck" | "calendarOff";
  optional?: boolean;
}) {
  const s = useActivityStyles();
  const palette = usePalette();
  const [open, setOpen] = useState(false);
  const day = value ? new Date(`${value}T12:00:00`) : new Date();
  const caption = optional ? `${label} (optional)` : label;
  const date = value
    ? formatCalendarDate(value)
    : optional
      ? "Not set"
      : "Choose date";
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
      <View style={icon ? s.dateRow : s.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${caption}: ${date}`}
          accessibilityState={{ disabled: !!disabled }}
          disabled={disabled}
          style={({ pressed }) => [
            icon ? s.dateButton : s.field,
            pressed && s.pressed,
          ]}
          onPress={pick}
        >
          {icon ? (
            <>
              <Icon
                name={icon}
                size={21}
                color={optional && !value ? palette.quiet : palette.violetText}
              />
              <View style={s.dateCopy}>
                <Text style={s.dateCaption}>{caption}</Text>
                <Text
                  style={[
                    s.dateValue,
                    !value && (optional ? s.inactiveLabel : s.datePlaceholder),
                  ]}
                >
                  {date}
                </Text>
              </View>
              {!value || !onClear ? (
                <Icon name="chevronRight" color={palette.quiet} size={18} />
              ) : null}
            </>
          ) : (
            <>
              <Text style={s.hint}>{caption}</Text>
              <Text style={s.label}>{date}</Text>
            </>
          )}
        </Pressable>
        {value && onClear ? (
          <Pressable
            accessibilityLabel={`Clear ${label.toLowerCase()}`}
            accessibilityRole="button"
            accessibilityState={{ disabled: !!disabled }}
            disabled={disabled}
            style={({ pressed }) => [s.button, pressed && s.pressed]}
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
