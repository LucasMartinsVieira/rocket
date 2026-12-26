import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  AppState,
  BackHandler,
  FlatList,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { activityWords } from "../../activity";
import {
  Action,
  useActivityStyles,
  useActivityWrite,
} from "../../components/ActivityControls";
import { Icon, MEDIA_TYPE_ICONS } from "../../components/Icon";
import { Chip, Cover } from "../../components/MediaUI";
import {
  type Completion,
  completions,
  daysBetween,
  goalProgress,
  goalTitle,
  groupGoals,
  periodLabel,
} from "../../goals";
import {
  formatCalendarDate,
  type Goal,
  type GoalPeriod,
  type MediaActivity,
  type MediaEntry,
  todayCalendarDate,
} from "../../model";
import type { GoalDraft } from "../../repositories/goalRepository";
import { usePalette } from "../../themeContext";
import { GoalEditor } from "./GoalEditor";
import { useStyles } from "./styles";

type Props = {
  entries: MediaEntry[];
  activities: MediaActivity[];
  goals: Goal[];
  period: GoalPeriod;
  onOpen: (entry: MediaEntry) => void;
  onSave: (draft: GoalDraft) => Promise<Goal>;
  onRemove: (id: string) => Promise<void>;
  onEditing: (editing: boolean) => void;
};
type Progress = ReturnType<typeof goalProgress>;

function Thumbnail({ entry }: { entry: MediaEntry }) {
  const styles = useStyles();
  const palette = usePalette();
  return (
    <View
      style={styles.cover}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {entry.coverUri ? (
        <Cover uri={entry.coverUri} type={entry.type} title={entry.title} />
      ) : (
        <Icon
          name={MEDIA_TYPE_ICONS[entry.type]}
          size={19}
          color={palette.muted}
        />
      )}
    </View>
  );
}

function GoalSummary({
  progress,
  today,
  preview = false,
}: {
  progress: Progress;
  today: string;
  preview?: boolean;
}) {
  const { goal, items, count, achieved } = progress;
  const { mediaType, target, period, startDate, endDate } = goal;
  const s = useActivityStyles();
  const styles = useStyles();
  const palette = usePalette();
  const percent = achieved
    ? 100
    : Math.min(99, Math.round((100 * count) / target));
  const days = daysBetween(today, endDate);
  const remaining =
    days === 0
      ? "Ends today"
      : days < 0
        ? "Period ended"
        : `${days} ${days === 1 ? "day" : "days"} left`;
  return (
    <View style={styles.goal}>
      <View style={s.row}>
        <Icon
          name={MEDIA_TYPE_ICONS[mediaType]}
          size={22}
          color={palette.violetText}
        />
        <View style={s.fill}>
          <Text style={s.heading}>{goalTitle(mediaType, target)}</Text>
        </View>
        {preview ? (
          <Icon name="chevronRight" size={20} color={palette.muted} />
        ) : null}
      </View>
      <Text style={s.hint}>
        {period === "Custom" ? "" : `${periodLabel(period, startDate)} · `}
        {formatCalendarDate(startDate)} – {formatCalendarDate(endDate)}
      </Text>
      <View style={s.row}>
        <Text style={[styles.count, s.fill]}>
          {count} of {target}
        </Text>
        <Text style={s.hint}>{percent}%</Text>
      </View>
      <View style={styles.track}>
        <View
          style={[
            styles.progress,
            achieved && styles.reached,
            { width: `${percent}%` },
          ]}
        />
      </View>
      {achieved ? (
        <View style={s.row}>
          <Icon name="circleCheck" size={16} color={palette.secondary} />
          <Text style={styles.achieved}>Goal achieved</Text>
        </View>
      ) : (
        <Text style={s.hint}>
          {startDate > today
            ? `Starts ${formatCalendarDate(startDate)}`
            : days < 0
              ? remaining
              : `${target - count} remaining · ${remaining}`}
        </Text>
      )}
      {preview && items.length > 0 ? (
        <View style={styles.covers}>
          {items.map((item) => (
            <Thumbnail key={item.activity.id} entry={item.entry} />
          ))}
          {count > items.length ? (
            <Text style={s.hint}>+{count - items.length}</Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function GoalDetails({
  progress,
  today,
  records,
  onBack,
  onEdit,
  onRemove,
  onOpen,
}: Pick<Props, "onRemove" | "onOpen"> & {
  progress: Progress;
  today: string;
  records: Completion[];
  onBack: () => void;
  onEdit: () => void;
}) {
  const { goal, items } = progress;
  const s = useActivityStyles();
  const styles = useStyles();
  const palette = usePalette();
  const { run, busy, error } = useActivityWrite();
  const [review, setReview] = useState(false);
  const undated = records.filter(
    (item) => item.entry.type === goal.mediaType && !item.activity.endDate,
  );
  const reviewing = review && undated.length > 0;
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!busy) onBack();
      return true;
    });
    return () => sub.remove();
  }, [busy, onBack]);
  const remove = () =>
    Alert.alert(
      "Delete goal?",
      "Your library and activity history will stay intact.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () =>
            void run(async () => {
              await onRemove(goal.id);
              onBack();
            }),
        },
      ],
    );
  return (
    <FlatList
      data={reviewing ? undated : items}
      contentContainerStyle={styles.body}
      keyExtractor={(item) => item.activity.id}
      ListHeaderComponent={
        <>
          <View style={styles.goalToolbar}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to goals"
              accessibilityState={{ disabled: busy }}
              onPress={onBack}
              disabled={busy}
              style={({ pressed }) => [
                styles.goalIconButton,
                (pressed || busy) && s.pressed,
              ]}
            >
              <Icon name="arrowLeft" size={21} color={palette.ink} />
            </Pressable>
            <View style={s.fill} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Edit goal"
              accessibilityState={{ disabled: busy }}
              onPress={onEdit}
              disabled={busy}
              style={({ pressed }) => [
                styles.editGoal,
                (pressed || busy) && s.pressed,
              ]}
            >
              <Icon name="pencil" size={17} color={palette.violetText} />
              <Text style={styles.editGoalLabel}>Edit goal</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Delete goal"
              accessibilityState={{ disabled: busy }}
              onPress={remove}
              disabled={busy}
              style={({ pressed }) => [
                styles.goalIconButton,
                (pressed || busy) && s.pressed,
              ]}
            >
              <Icon name="trash" size={19} color={palette.red} />
            </Pressable>
          </View>
          {error ? (
            <Text style={s.error} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
          <GoalSummary progress={progress} today={today} />
          <Text style={styles.section}>
            {reviewing ? "Missing finish dates" : "Completed titles"}
          </Text>
          <Text style={s.hint}>
            {reviewing
              ? "Open a title and edit its activity history to add a finish date."
              : goal.includeRepeats
                ? `Includes ${activityWords(goal.mediaType).repeat}.`
                : "Each title counts once in this period."}
          </Text>
          {undated.length ? (
            <Action
              label={
                reviewing
                  ? "Show counted titles"
                  : `Review missing finish dates (${undated.length})`
              }
              onPress={() => setReview(!reviewing)}
            />
          ) : null}
        </>
      }
      ListEmptyComponent={
        <Text style={s.hint}>
          Finish a title during this period and add its finish date to count it
          here.
        </Text>
      }
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          onPress={() => onOpen(item.entry)}
          style={({ pressed }) => [styles.entry, pressed && s.pressed]}
        >
          <Thumbnail entry={item.entry} />
          <View style={s.fill}>
            <Text style={s.body}>{item.entry.title}</Text>
            <Text style={s.hint}>
              {item.activity.endDate
                ? `Finished ${formatCalendarDate(item.activity.endDate)}`
                : "No finish date"}
            </Text>
          </View>
          <Icon name="chevronRight" size={18} color={palette.muted} />
        </Pressable>
      )}
    />
  );
}

export function Goals({
  goals,
  entries,
  activities,
  period,
  onSave,
  onRemove,
  onOpen,
  onEditing,
}: Props) {
  const s = useActivityStyles();
  const styles = useStyles();
  const palette = usePalette();
  const [today, setToday] = useState(todayCalendarDate());
  useEffect(() => {
    const update = () => setToday(todayCalendarDate());
    const timer = setInterval(update, 60_000);
    const sub = AppState.addEventListener("change", update);
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [past, setPast] = useState(false);
  const records = useMemo(
    () => completions(entries, activities),
    [entries, activities],
  );
  const { active, upcoming, history } = useMemo(
    () => groupGoals(goals, records, today),
    [goals, records, today],
  );
  const goal = goals.find((g) => g.id === selected);
  const edit = (open: boolean) => {
    setEditing(open);
    onEditing(open);
  };
  const summary = (progress: Progress) => (
    <Pressable
      key={progress.goal.id}
      accessibilityRole="button"
      accessibilityHint="Open goal details"
      onPress={() => setSelected(progress.goal.id)}
      style={({ pressed }) => pressed && s.pressed}
    >
      <GoalSummary progress={progress} today={today} preview />
    </Pressable>
  );
  return (
    <>
      {goal ? (
        <GoalDetails
          progress={goalProgress(goal, records, today)}
          records={records}
          today={today}
          onBack={() => setSelected(null)}
          onEdit={() => edit(true)}
          onOpen={onOpen}
          onRemove={onRemove}
        />
      ) : (
        <>
          <View style={styles.bar}>
            <Chip
              label={`Active (${active.length})`}
              selected={!past}
              onPress={() => setPast(false)}
            />
            <Chip
              label="History"
              selected={past}
              onPress={() => setPast(true)}
            />
            <View style={s.fill} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="New goal"
              style={s.button}
              onPress={() => edit(true)}
            >
              <Icon name="plus" size={24} color={palette.violetText} />
            </Pressable>
          </View>
          <ScrollView
            key={past ? "history" : "active"}
            contentContainerStyle={styles.body}
          >
            {past ? (
              history.size ? (
                Array.from(history, ([year, list]) => (
                  <View key={year}>
                    <Text accessibilityRole="header" style={styles.section}>
                      {year}
                    </Text>
                    {list.map(summary)}
                  </View>
                ))
              ) : (
                <View style={styles.empty}>
                  <Text style={s.hint}>
                    Goals appear here when their period ends.
                  </Text>
                </View>
              )
            ) : (
              <>
                {active.length ? (
                  active.map(summary)
                ) : (
                  <View style={styles.empty}>
                    <Icon name="trophy" size={34} color={palette.violetText} />
                    <Text style={s.heading}>No active goals</Text>
                    <Text style={[s.hint, styles.center]}>
                      Choose a target and a period. Rocket counts the titles you
                      finish, including ones you’ve already logged.
                    </Text>
                    <Action
                      primary
                      label="Create goal"
                      onPress={() => edit(true)}
                    />
                  </View>
                )}
                {upcoming.length ? (
                  <Text style={styles.section} accessibilityRole="header">
                    Upcoming
                  </Text>
                ) : null}
                {upcoming.map(summary)}
              </>
            )}
          </ScrollView>
        </>
      )}
      {editing ? (
        <GoalEditor
          goal={goal}
          today={today}
          period={period}
          records={records}
          onCancel={() => edit(false)}
          onSave={async (draft) => {
            const saved = await onSave(draft);
            setSelected(saved.id);
            setPast(saved.endDate < today);
            edit(false);
          }}
        />
      ) : null}
    </>
  );
}
