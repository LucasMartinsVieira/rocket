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
import {
  CompletionOrder,
  LibrarySearch,
} from "../../components/LibraryControls";
import { Chip, Cover } from "../../components/MediaUI";
import {
  completions,
  daysBetween,
  goalProgress,
  goalTitle,
  groupGoals,
  mediaLabels,
  periodLabel,
} from "../../goals";
import {
  type CompletionSort,
  completionIndex,
  filterLibrary,
} from "../../library";
import {
  formatCalendarDate,
  type Goal,
  type GoalPeriod,
  type MediaActivity,
  type MediaEntry,
  type MediaType,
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
  onAddFinishDate: (entry: MediaEntry) => void;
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

export function CompletionFinder({
  type,
  entries,
  activities,
  onAddFinishDate,
  onBack,
}: Pick<Props, "entries" | "activities" | "onAddFinishDate"> & {
  type: MediaType;
  onBack: () => void;
}) {
  const s = useActivityStyles();
  const styles = useStyles();
  const palette = usePalette();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<CompletionSort>("Recently added");
  const undated = useMemo(
    () => completionIndex(activities, "Not recorded"),
    [activities],
  );
  const matches = useMemo(
    () =>
      filterLibrary(entries, {
        type,
        search,
        completions: undated,
        sort,
      }),
    [entries, type, search, undated, sort],
  );
  return (
    <View style={styles.finder}>
      <View style={styles.bar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to goal details"
          onPress={onBack}
          style={({ pressed }) => [styles.goalIconButton, pressed && s.pressed]}
        >
          <Icon name="arrowLeft" size={21} color={palette.ink} />
        </Pressable>
        <Text style={s.heading} accessibilityRole="header">
          Undated completions
        </Text>
      </View>
      <LibrarySearch value={search} onChange={setSearch} />
      <View style={styles.bar}>
        <Icon name={MEDIA_TYPE_ICONS[type]} size={18} color={palette.muted} />
        <Text style={s.hint}>{mediaLabels[type]} · All time</Text>
        <View style={s.fill} />
        <CompletionOrder value={sort} onChange={setSort} />
      </View>
      <FlatList
        key={sort}
        data={matches}
        style={s.fill}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        keyExtractor={(entry) => entry.id}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={s.hint}>
              {search.trim()
                ? "No titles in this view"
                : "No undated completions for this media type."}
            </Text>
            {search.trim() ? (
              <Action label="Clear search" onPress={() => setSearch("")} />
            ) : null}
          </View>
        }
        renderItem={({ item }) => {
          const detail = [item.releaseYear, item.creator]
            .filter(Boolean)
            .join(" · ");
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Add finish date for ${item.title}${detail ? `, ${detail}` : ""}`}
              onPress={() => onAddFinishDate(item)}
              style={({ pressed }) => [styles.entry, pressed && s.pressed]}
            >
              <Thumbnail entry={item} />
              <View style={s.fill}>
                <Text style={s.body} numberOfLines={2}>
                  {item.title}
                </Text>
                {detail ? (
                  <Text style={s.hint} numberOfLines={1}>
                    {detail}
                  </Text>
                ) : null}
                <Text style={styles.editGoalLabel}>Add finish date</Text>
              </View>
              <Icon name="plus" size={19} color={palette.violetText} />
            </Pressable>
          );
        }}
      />
    </View>
  );
}

export function GoalDetails({
  progress,
  today,
  hasUndated,
  entries,
  activities,
  onAddFinishDate,
  onBack,
  onEdit,
  onRemove,
  onOpen,
}: Pick<
  Props,
  "onRemove" | "onOpen" | "entries" | "activities" | "onAddFinishDate"
> & {
  progress: Progress;
  today: string;
  hasUndated: boolean;
  onBack: () => void;
  onEdit: () => void;
}) {
  const { goal, items } = progress;
  const s = useActivityStyles();
  const styles = useStyles();
  const palette = usePalette();
  const { run, busy, error } = useActivityWrite();
  const [finding, setFinding] = useState(false);
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (finding) setFinding(false);
      else if (!busy) onBack();
      return true;
    });
    return () => sub.remove();
  }, [busy, finding, onBack]);
  if (finding) {
    return (
      <CompletionFinder
        type={goal.mediaType}
        entries={entries}
        activities={activities}
        onAddFinishDate={onAddFinishDate}
        onBack={() => setFinding(false)}
      />
    );
  }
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
      data={items}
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
          <Text style={styles.section}>Completed titles</Text>
          <Text style={s.hint}>
            {goal.includeRepeats
              ? `Includes ${activityWords(goal.mediaType).repeat}.`
              : "Each title counts once in this period."}
          </Text>
        </>
      }
      ListEmptyComponent={
        <Text style={s.hint}>No completions counted for this period.</Text>
      }
      ListFooterComponent={
        <View style={styles.goalFooter}>
          <Text style={s.hint}>
            Only completions with a finish date in this period count toward the
            goal.
          </Text>
          {hasUndated && goal.startDate <= today ? (
            <Pressable
              accessibilityRole="button"
              accessibilityHint="Search undated completions for this media type across all time"
              disabled={busy}
              accessibilityState={{ disabled: busy }}
              style={({ pressed }) => [
                styles.findLink,
                (pressed || busy) && s.pressed,
              ]}
              onPress={() => setFinding(true)}
            >
              <Text style={styles.editGoalLabel}>
                Find a missing completion
              </Text>
              <Icon name="chevronRight" size={17} color={palette.violetText} />
            </Pressable>
          ) : null}
        </View>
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
            {item.activity.endDate ? (
              <Text style={s.hint}>
                Finished {formatCalendarDate(item.activity.endDate)}
              </Text>
            ) : null}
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
  onAddFinishDate,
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
          hasUndated={records.some(
            ({ entry, activity }) =>
              entry.type === goal.mediaType && !activity.endDate,
          )}
          entries={entries}
          activities={activities}
          onAddFinishDate={onAddFinishDate}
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
