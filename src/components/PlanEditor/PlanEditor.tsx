import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  type CalendarPlan,
  formatCalendarDate,
  hasUpcomingReminder,
  MAX_PLAN_LABEL_LENGTH,
  planTimestamp,
  todayCalendarDate,
} from "../../model";
import { usePalette } from "../../themeContext";
import { CalendarGrid } from "../CalendarGrid";
import { Icon } from "../Icon";
import { NotificationSwitch } from "../NotificationSwitch";
import { useActionStyles } from "../shared/actions.styles";
import { useFormStyles } from "../shared/form.styles";
import { useLayoutStyles } from "../shared/layout.styles";
import { TimeField } from "../TimeField";
import { useStyles } from "./styles";

export type PlanChanges = {
  onPlanningChange?: (editing: boolean) => void;
  onSavePlan: (
    plan: Omit<CalendarPlan, "id"> & { id?: string },
  ) => Promise<void>;
  onRemovePlan: (id: string) => Promise<void>;
};

export function PlanEditor({
  title,
  mediaId,
  plan,
  initialDay,
  onSavePlan,
  onRemovePlan,
  onPlanningChange,
  onClose,
}: PlanChanges & {
  title: string;
  mediaId: string;
  plan?: CalendarPlan;
  initialDay?: string;
  onClose: (savedDay?: string) => void;
}) {
  const palette = usePalette();
  const layoutStyles = useLayoutStyles();
  const styles = useStyles();
  const actionStyles = useActionStyles();
  const formStyles = useFormStyles();
  const today = todayCalendarDate();
  const [day, setDay] = useState(plan?.day ?? initialDay ?? today);
  const [month, setMonth] = useState(day.slice(0, 7));
  const [label, setLabel] = useState(plan?.label ?? "");
  const [time, setTime] = useState(plan?.time ?? null);
  const [reminder, setReminder] = useState(
    plan ? hasUpcomingReminder(plan) : false,
  );
  const future = time !== null && planTimestamp(day, time) > Date.now();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  useEffect(() => {
    onPlanningChange?.(true);
    return () => onPlanningChange?.(false);
  }, [onPlanningChange]);
  const close = () => {
    if (!pending.current) onClose();
  };

  const submit = async (remove?: CalendarPlan) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    Keyboard.dismiss();
    try {
      if (remove) await onRemovePlan(remove.id);
      else
        await onSavePlan({
          id: plan?.id,
          mediaId,
          day,
          label,
          time,
          reminder:
            reminder && time !== null && planTimestamp(day, time) > Date.now(),
        });
      onClose(remove ? undefined : day);
    } catch {
      setError(
        remove
          ? "Could not remove the plan. Try again."
          : "Could not save the plan. Try again.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  return (
    <Modal animationType="slide" onRequestClose={close}>
      <SafeAreaView edges={["top", "bottom"]} style={layoutStyles.screen}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cancel"
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            onPress={close}
            style={actionStyles.quietAction}
          >
            <Icon name="chevronLeft" size={24} color={palette.ink} />
          </Pressable>
          <Text style={styles.heading} accessibilityRole="header">
            {plan ? "Edit plan" : "Plan for a day"}
          </Text>
        </View>
        <KeyboardAvoidingView
          style={layoutStyles.fill}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.body}
          >
            <View style={styles.fields}>
              <Text style={styles.heading}>{title}</Text>
              <Text style={formStyles.helperText}>
                {formatCalendarDate(day)}
              </Text>
            </View>
            <CalendarGrid
              month={month}
              selected={day}
              today={today}
              onMonthChange={setMonth}
              onSelect={setDay}
            />
            <View style={styles.fields}>
              <TimeField
                label="Time (optional)"
                time={time}
                disabled={busy}
                onChange={setTime}
                onClear={() => {
                  setTime(null);
                  setReminder(false);
                }}
              />
              {time ? (
                <NotificationSwitch
                  label={`Remind me at ${time}`}
                  description={
                    future
                      ? undefined
                      : "Choose a future date and time for a reminder."
                  }
                  enabled={future && reminder}
                  disabled={busy || !future}
                  onChange={setReminder}
                />
              ) : null}
              <Text style={formStyles.fieldLabel}>Label (optional)</Text>
              <TextInput
                accessibilityLabel="Plan label"
                maxLength={MAX_PLAN_LABEL_LENGTH}
                editable={!busy}
                value={label}
                onChangeText={setLabel}
                placeholder="e.g. Read chapters 1–3"
                placeholderTextColor={palette.faint}
                style={formStyles.input}
              />
              {error ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {error}
                </Text>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: busy, busy }}
                disabled={busy}
                onPress={() => void submit()}
                style={[styles.save, busy && actionStyles.disabledButton]}
              >
                <Text style={styles.saveText}>Save plan</Text>
              </Pressable>
              {plan ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: busy }}
                  disabled={busy}
                  onPress={() =>
                    Alert.alert(
                      "Remove plan?",
                      "This removes the plan from your calendar.",
                      [
                        { text: "Cancel", style: "cancel" },
                        {
                          text: "Remove plan",
                          style: "destructive",
                          onPress: () => void submit(plan),
                        },
                      ],
                    )
                  }
                  style={actionStyles.quietAction}
                >
                  <Text style={styles.error}>Remove plan</Text>
                </Pressable>
              ) : null}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
