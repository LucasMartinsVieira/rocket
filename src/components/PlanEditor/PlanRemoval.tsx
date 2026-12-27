import { useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  type CalendarPlan,
  formatCalendarDate,
  hasUpcomingReminder,
} from "../../model";
import { usePalette } from "../../themeContext";
import { Icon } from "../Icon";
import { useActionStyles } from "../shared/actions.styles";
import { useFormStyles } from "../shared/form.styles";
import { useLayoutStyles } from "../shared/layout.styles";
import { useStyles } from "./styles";

export function PlanRemoval({
  title,
  plan,
  options,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  title: string;
  plan: CalendarPlan;
  options: CalendarPlan[];
  busy: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: (plans: CalendarPlan[]) => void;
}) {
  const styles = useStyles();
  const layout = useLayoutStyles();
  const actions = useActionStyles();
  const form = useFormStyles();
  const palette = usePalette();
  const [checked, setChecked] = useState(new Set([plan.id]));
  const selected = options.filter((item) => checked.has(item.id));
  const multiple = options.length > 1;
  const all = selected.length === options.length;
  const first = options[0];
  const last = options[options.length - 1];
  const disabled = busy || !selected.length;
  const toggle = (id: string) => {
    setChecked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  return (
    <SafeAreaView edges={["top", "bottom"]} style={layout.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel removal"
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={onCancel}
          style={actions.quietAction}
        >
          <Icon name="chevronLeft" size={24} color={palette.ink} />
        </Pressable>
        <Text style={styles.heading} accessibilityRole="header">
          {multiple ? "Remove plans?" : "Remove plan?"}
        </Text>
      </View>
      <FlatList
        data={options}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.fields, styles.removalList]}
        ListHeaderComponent={
          <View style={styles.removalHeader}>
            <Text style={styles.heading}>{title}</Text>
            {multiple ? (
              <>
                <Text style={styles.selection}>
                  {formatCalendarDate(first.day)} –{" "}
                  {formatCalendarDate(last.day)}
                </Text>
                <Text style={form.helperText}>
                  {plan.rangeId
                    ? "These plans were saved together. Choose the dates to remove."
                    : "These consecutive days have the same time and label. Choose the dates to remove."}
                </Text>
                <View style={form.chipWrap}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: busy }}
                    disabled={busy}
                    onPress={() =>
                      setChecked(
                        new Set(
                          all ? [plan.id] : options.map((item) => item.id),
                        ),
                      )
                    }
                    style={({ pressed }) => [
                      styles.shortcut,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={actions.quietActionText}>
                      {all ? "Only this plan" : `Select all ${options.length}`}
                    </Text>
                  </Pressable>
                  {plan.day > first.day && plan.day < last.day ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ disabled: busy }}
                      disabled={busy}
                      onPress={() =>
                        setChecked(
                          new Set(
                            options
                              .filter((item) => item.day >= plan.day)
                              .map((item) => item.id),
                          ),
                        )
                      }
                      style={({ pressed }) => [
                        styles.shortcut,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text
                        style={actions.quietActionText}
                      >{`From ${formatCalendarDate(plan.day)}`}</Text>
                    </Pressable>
                  ) : null}
                </View>
              </>
            ) : null}
          </View>
        }
        renderItem={({ item }) => {
          const active = checked.has(item.id);
          const details = (
            <View style={layout.fill}>
              <Text style={styles.selection}>
                {formatCalendarDate(item.day)}
              </Text>
              <Text style={form.helperText}>
                {item.time ?? "Anytime"}
                {hasUpcomingReminder(item) ? " · Reminder on" : ""}
                {item.label ? ` · ${item.label}` : ""}
              </Text>
            </View>
          );
          if (!multiple) return <View style={styles.planRow}>{details}</View>;
          return (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: active, disabled: busy }}
              disabled={busy}
              onPress={() => toggle(item.id)}
              style={({ pressed }) => [
                styles.planRow,
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.checkbox, active && styles.checked]}>
                {active ? (
                  <Icon name="check" size={16} color={palette.onAccent} />
                ) : null}
              </View>
              {details}
            </Pressable>
          );
        }}
      />
      <View style={[styles.fields, styles.footer]}>
        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : (
          <Text style={form.helperText} accessibilityLiveRegion="polite">
            {multiple && selected.length === 1
              ? `Selected: ${formatCalendarDate(selected[0].day)}. `
              : ""}
            Only calendar plans and their reminders will be removed.
          </Text>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled, busy }}
          disabled={disabled}
          onPress={() => {
            if (!disabled) onConfirm(selected);
          }}
          style={({ pressed }) => [
            styles.save,
            styles.danger,
            disabled && actions.disabledButton,
            pressed && styles.pressed,
          ]}
        >
          <Text
            accessibilityLiveRegion="polite"
            style={[styles.saveText, styles.dangerText]}
          >
            {busy
              ? "Removing…"
              : !selected.length
                ? "Select plans to remove"
                : selected.length === 1
                  ? "Remove 1 plan"
                  : `Remove ${selected.length} plans`}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={onCancel}
          style={actions.quietAction}
        >
          <Text style={styles.selection}>Cancel</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}
