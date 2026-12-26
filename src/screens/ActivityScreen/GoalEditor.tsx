import { useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { activityWords } from "../../activity";
import {
  Action,
  DateField,
  useActivityStyles,
  useActivityWrite,
} from "../../components/ActivityControls";
import { Icon, MEDIA_TYPE_ICONS } from "../../components/Icon";
import { Cover } from "../../components/MediaUI";
import { useLayoutStyles } from "../../components/shared/layout.styles";
import {
  type Completion,
  goalProgress,
  goalTitle,
  periodLabel,
  periodRange,
  validGoal,
} from "../../goals";
import {
  formatCalendarDate,
  GOAL_PERIODS,
  type Goal,
  type GoalPeriod,
  MEDIA_TYPES,
  type MediaType,
} from "../../model";
import type { GoalDraft } from "../../repositories/goalRepository";
import { usePalette } from "../../themeContext";
import { useEditorStyles } from "./editor.styles";
import { useStyles } from "./styles";

const mediaLabels: Record<MediaType, string> = {
  Anime: "Anime",
  Manga: "Manga",
  Movie: "Movies",
  "TV Show": "TV shows",
  Book: "Books",
  Game: "Games",
};

export function GoalEditor({
  goal,
  period: preferred,
  records,
  today,
  onSave,
  onCancel,
}: {
  goal?: Goal;
  period: GoalPeriod;
  records: Completion[];
  today: string;
  onSave: (draft: GoalDraft) => Promise<void>;
  onCancel: () => void;
}) {
  const s = useActivityStyles();
  const styles = useStyles();
  const editor = useEditorStyles();
  const layout = useLayoutStyles();
  const palette = usePalette();
  const { width, fontScale = 1 } = useWindowDimensions();
  const scaledWidth = Math.min(width, 640) / fontScale;
  const { run, busy, error } = useActivityWrite();
  const [mediaType, setType] = useState<MediaType>(goal?.mediaType ?? "Book");
  const [quantity, setQuantity] = useState(goal?.target.toString() ?? "");
  const [focused, setFocused] = useState(false);
  const [includeRepeats, setRepeats] = useState(goal?.includeRepeats ?? true);
  const [period, setPeriod] = useState(goal?.period ?? preferred);
  const [range, setRange] = useState(
    goal
      ? { startDate: goal.startDate, endDate: goal.endDate }
      : periodRange(period === "Custom" ? "Quarter" : period, today),
  );
  const { startDate, endDate } = range;
  const current =
    period !== "Custom" && periodRange(period, today).startDate === startDate;
  const target = /^\d+$/.test(quantity) ? Number(quantity) : 0;
  const validTarget = Number.isSafeInteger(target) && target > 0;
  const draft = {
    mediaType,
    target,
    includeRepeats,
    period,
    startDate,
    endDate,
  };
  const valid = validGoal(draft);
  const { items, achieved } = goalProgress(
    { ...draft, id: "" },
    records,
    today,
  );
  const covers = items.filter(({ entry }) => entry.coverUri).slice(0, 3);
  const repeatLabel = `Include ${activityWords(mediaType).repeat}`;
  const repeatHint = includeRepeats
    ? "Count each completion in this period."
    : "Count each title once in this period.";
  const changePeriod = (next: GoalPeriod) => {
    setPeriod(next);
    if (next !== "Custom") setRange(periodRange(next, today));
  };
  const move = (offset: number) => {
    if (period !== "Custom") setRange(periodRange(period, startDate, offset));
  };

  const step = (offset: 1 | -1) => {
    const disabled =
      busy ||
      (offset < 0
        ? !validTarget || target <= 1
        : target >= Number.MAX_SAFE_INTEGER);
    return (
      <Pressable
        accessibilityLabel={offset < 0 ? "Decrease target" : "Increase target"}
        accessibilityRole="button"
        disabled={disabled}
        accessibilityState={{ disabled }}
        onPress={() => setQuantity(String(target + offset))}
        style={({ pressed }) => [
          editor.stepButton,
          pressed && s.pressed,
          disabled && editor.disabled,
        ]}
      >
        <Icon
          name={offset < 0 ? "minus" : "plus"}
          size={22}
          color={palette.violetText}
        />
      </Pressable>
    );
  };

  return (
    <Modal
      onRequestClose={() => {
        if (!busy) onCancel();
      }}
    >
      <SafeAreaView style={layout.screen} edges={["top", "bottom"]}>
        <View style={editor.header}>
          <Pressable
            accessibilityLabel="Cancel"
            accessibilityRole="button"
            disabled={busy}
            onPress={onCancel}
            style={({ pressed }) => [
              styles.goalIconButton,
              (busy || pressed) && s.pressed,
            ]}
          >
            <Icon name="x" size={20} color={palette.ink} />
          </Pressable>
          <Text style={editor.title} accessibilityRole="header">
            {goal ? "Edit goal" : "New goal"}
          </Text>
          <Action
            primary
            label="Save"
            disabled={busy || !valid}
            onPress={() => void run(() => onSave({ ...draft, id: goal?.id }))}
          />
        </View>
        <KeyboardAvoidingView
          style={s.fill}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={editor.body}
          >
            <View style={editor.section}>
              <Text style={editor.label}>Media type</Text>
              <View
                style={editor.mediaGrid}
                accessibilityRole="radiogroup"
                accessibilityLabel="Media type"
              >
                {MEDIA_TYPES.map((type) => {
                  const selected = type === mediaType;
                  return (
                    <Pressable
                      key={type}
                      accessibilityRole="radio"
                      accessibilityLabel={mediaLabels[type]}
                      accessibilityState={{ checked: selected }}
                      disabled={busy}
                      onPress={() => setType(type)}
                      style={({ pressed }) => [
                        editor.mediaOption,
                        scaledWidth < 300 && editor.twoColumns,
                        selected && editor.selectedMedia,
                        pressed && s.pressed,
                      ]}
                    >
                      <Icon
                        name={MEDIA_TYPE_ICONS[type]}
                        size={22}
                        color={selected ? palette.violetText : palette.muted}
                      />
                      <Text
                        style={[
                          editor.choiceLabel,
                          selected && editor.selectedLabel,
                        ]}
                      >
                        {mediaLabels[type]}
                      </Text>
                      {selected ? (
                        <View style={editor.marker}>
                          <Icon
                            name="check"
                            size={12}
                            strokeWidth={3}
                            color={palette.onViolet}
                          />
                        </View>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <View style={editor.section}>
              <Text style={editor.label}>Target</Text>
              <View style={[editor.stepper, focused && editor.focused]}>
                {step(-1)}
                <TextInput
                  accessibilityLabel="Target"
                  accessibilityHint={`Number of ${mediaLabels[mediaType]} to complete`}
                  style={editor.quantity}
                  keyboardType="number-pad"
                  editable={!busy}
                  selectTextOnFocus
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  placeholder="0"
                  placeholderTextColor={palette.faint}
                  value={quantity}
                  onChangeText={setQuantity}
                />
                {step(1)}
              </View>
              {quantity && !validTarget ? (
                <Text accessibilityRole="alert" style={s.error}>
                  Enter a positive whole number.
                </Text>
              ) : null}
            </View>
            <View style={editor.section}>
              <Text style={editor.label}>Period</Text>
              <View style={editor.calendar}>
                <View
                  style={editor.periodChoices}
                  accessibilityRole="radiogroup"
                  accessibilityLabel="Period"
                >
                  {GOAL_PERIODS.map((value) => (
                    <Pressable
                      key={value}
                      accessibilityRole="radio"
                      accessibilityLabel={value}
                      accessibilityState={{ checked: period === value }}
                      disabled={busy}
                      onPress={() => {
                        if (period !== value) changePeriod(value);
                      }}
                      style={({ pressed }) => [
                        editor.segment,
                        scaledWidth < 340 && editor.twoColumns,
                        period === value && editor.selectedSegment,
                        pressed && s.pressed,
                      ]}
                    >
                      <Text
                        style={[
                          editor.choiceLabel,
                          period === value && editor.segmentLabel,
                        ]}
                      >
                        {value}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                {period === "Custom" ? (
                  <View style={editor.customDates}>
                    <DateField
                      label="Start date"
                      value={startDate}
                      disabled={busy}
                      onChange={(startDate) =>
                        setRange({ ...range, startDate })
                      }
                    />
                    <DateField
                      label="End date"
                      value={endDate}
                      disabled={busy}
                      onChange={(endDate) => setRange({ ...range, endDate })}
                    />
                    {endDate < startDate ? (
                      <Text accessibilityRole="alert" style={s.error}>
                        End date must be on or after the start date.
                      </Text>
                    ) : null}
                  </View>
                ) : (
                  <View style={editor.navigator}>
                    <Pressable
                      accessibilityLabel={`Previous ${period.toLowerCase()}`}
                      accessibilityRole="button"
                      disabled={busy || startDate === "0001-01-01"}
                      style={({ pressed }) => [s.button, pressed && s.pressed]}
                      onPress={() => move(-1)}
                    >
                      <Icon
                        name="chevronLeft"
                        size={22}
                        color={palette.violetText}
                      />
                    </Pressable>
                    <View style={editor.range} accessibilityLiveRegion="polite">
                      <Text style={[editor.label, styles.center]}>
                        {current ? `This ${period.toLowerCase()} · ` : ""}
                        {periodLabel(period, startDate)}
                      </Text>
                      <Text style={[editor.caption, styles.center]}>
                        {formatCalendarDate(startDate)} –{" "}
                        {formatCalendarDate(endDate)}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityLabel={`Next ${period.toLowerCase()}`}
                      accessibilityRole="button"
                      disabled={busy || endDate === "9999-12-31"}
                      style={({ pressed }) => [s.button, pressed && s.pressed]}
                      onPress={() => move(1)}
                    >
                      <Icon
                        name="chevronRight"
                        size={22}
                        color={palette.violetText}
                      />
                    </Pressable>
                  </View>
                )}
                {period !== "Custom" && !current ? (
                  <Action
                    label={`This ${period.toLowerCase()}`}
                    onPress={() => changePeriod(period)}
                    disabled={busy}
                  />
                ) : null}
              </View>
            </View>
            <Pressable
              accessibilityRole="switch"
              accessibilityLabel={repeatLabel}
              accessibilityHint={repeatHint}
              accessibilityState={{ checked: includeRepeats, disabled: busy }}
              disabled={busy}
              onPress={() => setRepeats(!includeRepeats)}
              style={({ pressed }) => [editor.repeats, pressed && s.pressed]}
            >
              <Icon name="refresh" size={20} color={palette.muted} />
              <View style={editor.copy}>
                <Text style={editor.label}>{repeatLabel}</Text>
                <Text style={editor.caption}>{repeatHint}</Text>
              </View>
              <View
                pointerEvents="none"
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                <Switch
                  value={includeRepeats}
                  trackColor={{
                    true: palette.violet,
                    false: palette.surfaceHighest,
                  }}
                  thumbColor={includeRepeats ? palette.onViolet : palette.muted}
                />
              </View>
            </Pressable>
            {valid ? (
              <View
                style={editor.preview}
                accessible
                accessibilityLiveRegion="polite"
              >
                {covers.length ? (
                  <View
                    style={editor.covers}
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                  >
                    {covers.map(({ entry, activity }) => (
                      <View key={activity.id} style={editor.cover}>
                        <Cover uri={entry.coverUri} type={entry.type} />
                      </View>
                    ))}
                  </View>
                ) : (
                  <Icon
                    name="trophy"
                    size={24}
                    color={achieved ? palette.secondary : palette.violetText}
                  />
                )}
                <View style={editor.copy}>
                  <Text style={editor.label}>
                    {goalTitle(mediaType, target)}
                  </Text>
                  <Text style={editor.caption}>
                    {items.length} of {target} already completed
                  </Text>
                  <View style={[styles.track, editor.track]}>
                    <View
                      style={[
                        styles.progress,
                        achieved && styles.reached,
                        {
                          width: `${Math.min(100, (100 * items.length) / target)}%`,
                        },
                      ]}
                    />
                  </View>
                </View>
              </View>
            ) : null}
            {error ? (
              <Text accessibilityRole="alert" style={s.error}>
                {error}
              </Text>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
