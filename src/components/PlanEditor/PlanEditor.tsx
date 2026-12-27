import { useEffect, useMemo, useRef, useState } from "react";
import {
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
  MAX_PLAN_DAYS,
  MAX_PLAN_LABEL_LENGTH,
  type PlanDraft,
  planRangeDays,
  planRemovalOptions,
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
import { PlanRemoval } from "./PlanRemoval";
import { useStyles } from "./styles";

export type PlanChanges = {
  onPlanningChange?: (editing: boolean) => void;
  onSavePlan: (plan: PlanDraft, through?: string) => Promise<void>;
  onRemovePlans: (plans: CalendarPlan[]) => Promise<void>;
};

export function PlanEditor({
  title,
  mediaId,
  plan,
  plans = [],
  initialDay,
  onSavePlan,
  onRemovePlans,
  onPlanningChange,
  onClose,
}: PlanChanges & {
  title: string;
  mediaId: string;
  plan?: CalendarPlan;
  plans?: CalendarPlan[];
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
  const [range, setRange] = useState(false);
  const [through, setThrough] = useState<string>();
  const [month, setMonth] = useState(day.slice(0, 7));
  const [label, setLabel] = useState(plan?.label ?? "");
  const [time, setTime] = useState(plan?.time ?? null);
  const [reminder, setReminder] = useState(
    plan ? hasUpcomingReminder(plan) : false,
  );
  const counts = useMemo(() => {
    const byDay = new Map<string, number>();
    for (const item of plans) {
      if (item.mediaId === mediaId && item.id !== plan?.id)
        byDay.set(item.day, (byDay.get(item.day) ?? 0) + 1);
    }
    return byDay;
  }, [mediaId, plans, plan]);
  const days = useMemo(
    () => (through ? planRangeDays(day, through) : [day]),
    [day, through],
  );
  const available = useMemo(
    () => (range ? days.filter((date) => !counts.has(date)) : days),
    [range, days, counts],
  );
  const skipped = days.length - available.length;
  const last = available.at(-1);
  const future =
    time !== null && !!last && planTimestamp(last, time) > Date.now();
  const rangeError =
    range && through && !days.length
      ? `Choose up to ${MAX_PLAN_DAYS} days at a time.`
      : range && through && !available.length
        ? "This title is already planned for every day in the range."
        : "";
  const [error, setError] = useState("");
  const [removal, setRemoval] = useState<CalendarPlan[] | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const disabled = busy || (range && (!through || !available.length));
  const saveLabel =
    !range || (through && available.length === 1)
      ? "Save plan"
      : through && available.length
        ? `Save ${available.length} plans`
        : "Save plans";
  const selectDay = (date: string) => {
    if (pending.current) return;
    setError("");
    if (range && !through && date > day) {
      setThrough(date);
    } else {
      setDay(date);
      setThrough(undefined);
    }
  };
  useEffect(() => {
    onPlanningChange?.(true);
    return () => onPlanningChange?.(false);
  }, [onPlanningChange]);
  const close = () => {
    if (pending.current) return;
    if (removal) {
      setRemoval(null);
      setError("");
    } else onClose();
  };

  const submit = async (remove?: CalendarPlan[]) => {
    if (pending.current || (!remove && disabled)) return;
    pending.current = true;
    setBusy(true);
    setError("");
    Keyboard.dismiss();
    try {
      if (remove) await onRemovePlans(remove);
      else {
        await onSavePlan(
          {
            id: plan?.id,
            mediaId,
            day,
            label,
            time,
            reminder:
              reminder &&
              time !== null &&
              !!last &&
              planTimestamp(last, time) > Date.now(),
          },
          through,
        );
      }
      onClose(remove ? undefined : available[0]);
    } catch {
      setError(
        remove
          ? "Could not remove the selection. Try again or reopen the plan."
          : range
            ? "Could not save the plans. Try again."
            : "Could not save the plan. Try again.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  if (plan && removal) {
    return (
      <Modal animationType="slide" onRequestClose={close}>
        <PlanRemoval
          title={title}
          plan={plan}
          options={removal}
          onCancel={close}
          onConfirm={submit}
          busy={busy}
          error={error}
        />
      </Modal>
    );
  }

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
            {plan ? "Edit plan" : "New plan"}
          </Text>
          {plan ? (
            <Pressable
              accessibilityRole="button"
              accessibilityHint="Choose which calendar plans to remove"
              accessibilityState={{ disabled: busy }}
              disabled={busy}
              onPress={() => {
                Keyboard.dismiss();
                setError("");
                setRemoval(planRemovalOptions(plan, plans));
              }}
              style={({ pressed }) => [
                actionStyles.quietAction,
                styles.removeAction,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.error}>Remove plan</Text>
            </Pressable>
          ) : null}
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
              {!plan ? (
                <View style={styles.modes}>
                  {["One day", "Date range"].map((name, index) => {
                    const active = range === (index === 1);
                    return (
                      <Pressable
                        key={name}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: active, disabled: busy }}
                        disabled={busy}
                        onPress={() => {
                          if (active) return;
                          setRange(index === 1);
                          setThrough(undefined);
                          setMonth(day.slice(0, 7));
                          setError("");
                        }}
                        style={({ pressed }) => [
                          styles.mode,
                          active && styles.activeMode,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text
                          style={[styles.modeText, active && styles.saveText]}
                        >
                          {name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
              <Text style={styles.selection} accessibilityLiveRegion="polite">
                {formatCalendarDate(day)}
                {through ? ` – ${formatCalendarDate(through)}` : ""}
              </Text>
              {range ? (
                <Text style={formStyles.helperText}>
                  {through
                    ? "Tap a date to start a new range."
                    : "Tap the last day to plan every day in between."}
                </Text>
              ) : null}
            </View>
            <CalendarGrid
              month={month}
              selected={day}
              through={through}
              planCounts={counts}
              disabled={busy}
              today={today}
              onMonthChange={setMonth}
              onSelect={selectDay}
            />
            <View style={styles.fields}>
              {range && !through && counts.size > 0 ? (
                <Text style={formStyles.helperText}>
                  Days already planned for this title are marked with a dot and
                  will be skipped.
                </Text>
              ) : !range && counts.has(day) ? (
                <Text style={formStyles.helperText}>
                  This title already has a plan for this day.
                </Text>
              ) : null}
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
                      ? range
                        ? "Applies to each new plan whose time hasn’t passed."
                        : undefined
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
            </View>
          </ScrollView>
          <View style={[styles.fields, styles.footer]}>
            {rangeError || error ? (
              <Text accessibilityRole="alert" style={styles.error}>
                {rangeError || error}
              </Text>
            ) : through ? (
              <Text
                style={formStyles.helperText}
                accessibilityLiveRegion="polite"
              >
                {skipped
                  ? `Skipping ${skipped} ${skipped === 1 ? "day" : "days"} already planned for this title.`
                  : "Each day can be edited separately."}
              </Text>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled, busy }}
              disabled={disabled}
              onPress={() => void submit()}
              style={({ pressed }) => [
                styles.save,
                disabled && actionStyles.disabledButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.saveText}>{saveLabel}</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
