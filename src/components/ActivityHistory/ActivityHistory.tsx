import { useEffect, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { activityWords, initialActivity, recentFirst } from "../../activity";
import { daysBetween } from "../../goals";
import {
  type EntryDraft,
  entryDateError,
  formatCalendarDate,
  type MediaActivity,
  type MediaEntry,
  todayCalendarDate,
} from "../../model";
import type { ActivityEdit } from "../../repositories/activityRepository";
import { usePalette } from "../../themeContext";
import {
  Action,
  ActivitySheet,
  DateField,
  useActivityStyles,
  useActivityWrite,
} from "../ActivityControls";
import { Icon, MEDIA_TYPE_ICONS } from "../Icon";
import { Cover } from "../MediaUI";
import { useDetailStyles } from "../shared/entryDetails.styles";
import { useStyles } from "./styles";

export type HistoryProps = {
  activities: MediaActivity[];
  onActivity: (edit: ActivityEdit, remove?: boolean) => Promise<void>;
  onHistoryEditing: (editing: boolean) => void;
};

function activityLabel(entry: MediaEntry, number: number) {
  const { noun } = activityWords(entry.type);
  return `${noun[0].toUpperCase() + noun.slice(1)} ${number}`;
}

function dateSummary(record: MediaActivity) {
  const { startDate, endDate, state } = record;
  if (startDate && endDate) {
    const days = daysBetween(startDate, endDate);
    return days
      ? `${formatCalendarDate(startDate)} – ${formatCalendarDate(endDate)} · ${days} ${days === 1 ? "day" : "days"}`
      : formatCalendarDate(endDate);
  }
  if (endDate)
    return `${state === "Completed" ? "Finished" : "End date:"} ${formatCalendarDate(endDate)}`;
  if (startDate)
    return `Started ${formatCalendarDate(startDate)}${state === "Completed" ? " · No finish date" : ""}`;
  return "Dates unknown";
}

export function DraftActivityHistory({
  draft,
  setValue,
}: {
  draft: EntryDraft;
  setValue: <K extends keyof EntryDraft>(key: K, value: EntryDraft[K]) => void;
}) {
  const past = draft.pastCompletions ?? [];
  // Keys are local to this editor. Only the date pairs go to the repository.
  const entry = { ...draft, id: "current", updatedAt: todayCalendarDate() };
  const records = past.map<MediaActivity>(({ startDate, endDate }, index) => ({
    id: String(index),
    mediaId: entry.id,
    state: "Completed",
    current: false,
    createdAt: entry.updatedAt,
    startDate,
    endDate,
  }));
  return (
    <ActivityHistory
      pending
      entry={entry}
      activities={[...initialActivity(entry), ...records.sort(recentFirst)]}
      onActivity={async ({ id, startDate, endDate }, remove) => {
        if (id === entry.id) {
          if (remove) setValue("status", "Planned");
          else {
            setValue("startDate", startDate);
            setValue("endDate", endDate);
          }
          return;
        }
        const next = [...past];
        if (remove) next.splice(Number(id), 1);
        else if (id === undefined) next.push({ startDate, endDate });
        else next[Number(id)] = { startDate, endDate };
        setValue("pastCompletions", next);
      }}
    />
  );
}

export function ActivityHistory({
  entry,
  activities,
  onActivity,
  onHistoryEditing,
  pending = false,
}: Pick<HistoryProps, "activities" | "onActivity"> & {
  entry: MediaEntry;
  onHistoryEditing?: HistoryProps["onHistoryEditing"];
  pending?: boolean;
}) {
  const s = useActivityStyles();
  const styles = useStyles();
  const detail = useDetailStyles();
  const palette = usePalette();
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState<
    | {
        record: MediaActivity;
        label: string;
      }
    | "new"
    | null
  >(null);
  useEffect(() => {
    if (!editing || !onHistoryEditing) return;
    onHistoryEditing(true);
    return () => onHistoryEditing(false);
  }, [editing, onHistoryEditing]);
  const records = pending ? activities : [...activities].sort(recentFirst);
  const visible = expanded ? records : records.slice(0, 3);
  const { past } = activityWords(entry.type);
  const count = records.filter((a) => a.state === "Completed").length;
  return (
    <View style={pending ? styles.draftSection : detail.section}>
      <View style={detail.sectionHeader}>
        <View>
          <Text
            style={pending ? styles.draftHeading : detail.heading}
            accessibilityRole="header"
          >
            Activity history
          </Text>
          {count ? (
            <Text style={s.hint} accessibilityLiveRegion="polite">
              {past} {count === 1 ? "once" : `${count} times`}
            </Text>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add past completion"
          onPress={() => setEditing("new")}
          style={({ pressed }) => [detail.action, pressed && detail.dim]}
        >
          <Icon name="plus" color={palette.violetText} size={16} />
          <Text style={detail.actionText}>
            {pending ? "Add past completion" : "Add completion"}
          </Text>
        </Pressable>
      </View>
      {!records.length && !pending ? (
        <Text style={s.hint}>
          Add a past completion or change the title’s status to record activity.
        </Text>
      ) : null}
      <View>
        {visible.map((record, index) => (
          <Pressable
            key={record.id}
            accessibilityRole="button"
            accessibilityHint="Edit activity dates"
            style={({ pressed }) => [styles.event, pressed && s.pressed]}
            onPress={() =>
              setEditing({
                record,
                label: activityLabel(entry, records.length - index),
              })
            }
          >
            <View style={styles.rail}>
              {index < visible.length - 1 ? <View style={styles.line} /> : null}
              <View
                style={[
                  styles.marker,
                  (pending ? record.current : record.state === "Ongoing") &&
                    styles.current,
                ]}
              />
            </View>
            <View style={styles.copy}>
              <Text style={s.body}>
                {activityLabel(entry, records.length - index)} ·{" "}
                {record.current ? entry.status : record.state}
                {pending && record.current && record.state === "Completed"
                  ? " · Latest"
                  : ""}
              </Text>
              <Text style={s.hint}>
                {pending &&
                record.current &&
                !record.startDate &&
                !record.endDate
                  ? record.state === "Ongoing"
                    ? "Add start date (optional)"
                    : "Add dates (optional)"
                  : dateSummary(record)}
              </Text>
            </View>
            <Icon name="pencil" size={16} color={palette.muted} />
          </Pressable>
        ))}
      </View>
      {records.length > 3 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          style={s.button}
          onPress={() => setExpanded(!expanded)}
        >
          <Text style={s.label}>
            {expanded ? "Show less" : `View all ${records.length} activities`}
          </Text>
        </Pressable>
      ) : null}
      {editing ? (
        <ActivityEditor
          pending={pending}
          record={editing === "new" ? undefined : editing.record}
          entry={entry}
          label={editing === "new" ? undefined : editing.label}
          onActivity={onActivity}
          close={() => setEditing(null)}
        />
      ) : null}
    </View>
  );
}

export function FinishDateEditor({
  entry,
  activities,
  onActivity,
  close,
}: Pick<HistoryProps, "activities" | "onActivity"> & {
  entry: MediaEntry;
  close: () => void;
}) {
  const s = useActivityStyles();
  const styles = useStyles();
  const palette = usePalette();
  const [selected, setSelected] = useState<string | null>(null);
  // Match the numbering in the title's full activity timeline.
  const choices = [...activities].sort(recentFirst).flatMap((record, index) =>
    record.state === "Completed" && !record.endDate
      ? [
          {
            record,
            label: activityLabel(entry, activities.length - index),
          },
        ]
      : [],
  );
  const choice =
    choices.length === 1
      ? choices[0]
      : choices.find(({ record }) => record.id === selected);
  if (choice) {
    return (
      <ActivityEditor
        key={choice.record.id}
        record={choice.record}
        entry={entry}
        label={choice.label}
        addingFinish
        onActivity={onActivity}
        close={close}
      />
    );
  }
  return (
    <ActivitySheet onClose={close}>
      <Text style={s.heading} accessibilityRole="header">
        Choose a completion
      </Text>
      <Text style={s.body}>{entry.title}</Text>
      {choices.length === 0 ? (
        <Text style={s.hint}>No undated completions for this title.</Text>
      ) : null}
      {choices.map(({ record, label }) => (
        <Pressable
          key={record.id}
          accessibilityRole="button"
          style={({ pressed }) => [styles.event, pressed && s.pressed]}
          onPress={() => setSelected(record.id)}
        >
          <View style={styles.copy}>
            <Text style={s.body}>
              {label}
              {record.current ? " · Current" : ""}
            </Text>
            <Text style={s.hint}>
              {record.startDate
                ? `Started ${formatCalendarDate(record.startDate)}`
                : "Start date unknown"}
              {" · "}Added{" "}
              {formatCalendarDate(
                todayCalendarDate(new Date(record.createdAt)),
              )}
            </Text>
          </View>
          <Icon name="chevronRight" size={18} color={palette.muted} />
        </Pressable>
      ))}
    </ActivitySheet>
  );
}

function editorHint(record: MediaActivity | undefined, endDate: string | null) {
  if (!record)
    return "Adding a past completion keeps the title’s current status.";
  if (record.state === "Ongoing")
    return "Mark the title Completed to record a finish.";
  if (record.state === "Abandoned")
    return "This activity won’t count toward goals.";
  if (record.endDate && !endDate)
    return "Clearing the finish date removes this completion from goals.";
  return null;
}

export function ActivityEditor({
  record,
  entry,
  label,
  addingFinish = false,
  pending = false,
  onActivity,
  close,
}: Pick<HistoryProps, "onActivity"> & {
  record?: MediaActivity;
  entry: MediaEntry;
  label?: string;
  addingFinish?: boolean;
  pending?: boolean;
  close: () => void;
}) {
  const s = useActivityStyles();
  const styles = useStyles();
  const palette = usePalette();
  const [startDate, setStart] = useState(record?.startDate ?? null);
  const [endDate, setEnd] = useState(record?.endDate ?? null);
  const { run, busy, error } = useActivityWrite();
  const issue = entryDateError(startDate, endDate);
  const abandoned = record?.state === "Abandoned";
  const showEnd = record?.state !== "Ongoing" || !!record.endDate;
  const disabled = busy || !!issue || (addingFinish && !endDate);
  const title = addingFinish
    ? "Add finish date"
    : record
      ? "Edit activity"
      : "Add past completion";
  const state = record?.current ? entry.status : record?.state;
  const hint =
    pending && !record
      ? "Dates are optional. This adds one past completion and keeps the current status."
      : pending && record?.state === "Completed"
        ? "Dates are optional. Only completions with a finish date count toward goals."
        : editorHint(record, endDate);
  const save = (remove = false) =>
    run(async () => {
      await onActivity(
        remove && record
          ? record
          : { id: record?.id, mediaId: entry.id, startDate, endDate },
        remove,
      );
      close();
    });
  const confirmRemoval = () =>
    Alert.alert(
      "Remove activity?",
      pending
        ? record?.current
          ? "This resets the status to Planned. Past completions stay in the draft."
          : "This completion won’t be saved with the title or count toward goals."
        : "This removes its dates and any contribution to goals. The title stays in your library.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => void save(true),
        },
      ],
    );
  return (
    <ActivitySheet
      title={title}
      onClose={close}
      busy={busy}
      footer={
        <View style={styles.actions}>
          {record && !addingFinish ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove activity"
              accessibilityState={{ disabled: busy }}
              disabled={busy}
              style={({ pressed }) => [
                styles.remove,
                (pressed || busy) && s.pressed,
              ]}
              onPress={confirmRemoval}
            >
              <Icon name="trash" size={20} color={palette.red} />
            </Pressable>
          ) : null}
          <View style={s.fill}>
            <Action
              primary
              label={pending ? (record ? "Done" : "Add completion") : "Save"}
              disabled={disabled}
              onPress={() => void save()}
            />
          </View>
        </View>
      }
    >
      <View style={styles.preview}>
        <View
          style={styles.poster}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          {entry.coverUri ? (
            <Cover type={entry.type} uri={entry.coverUri} />
          ) : (
            <Icon
              name={MEDIA_TYPE_ICONS[entry.type]}
              size={24}
              color={palette.muted}
            />
          )}
        </View>
        <View style={styles.previewCopy}>
          <Text style={styles.meta}>
            {[entry.type, entry.releaseYear].filter(Boolean).join(" · ")}
          </Text>
          <Text style={styles.title} numberOfLines={2}>
            {entry.title || "Untitled"}
          </Text>
          {label ? (
            <Text style={styles.meta}>
              {label} · {state}
            </Text>
          ) : null}
        </View>
      </View>
      <View style={styles.dates}>
        <DateField
          label="Start date"
          optional={addingFinish}
          icon="calendar"
          disabled={busy}
          value={startDate}
          onChange={setStart}
          onClear={() => setStart(null)}
        />
        {showEnd ? (
          <>
            <View style={styles.seam} />
            <DateField
              label={abandoned ? "End date" : "Finish date"}
              icon={abandoned ? "calendarOff" : "calendarCheck"}
              disabled={busy}
              value={endDate}
              onChange={setEnd}
              onClear={() => setEnd(null)}
            />
            {record?.state === "Completed" && !record.endDate ? (
              <FinishShortcuts
                value={endDate}
                start={startDate}
                disabled={busy}
                onChange={setEnd}
              />
            ) : null}
          </>
        ) : null}
      </View>
      {issue || error ? (
        <Text style={s.error} accessibilityRole="alert">
          {issue || error}
        </Text>
      ) : hint ? (
        <Text style={styles.note}>{hint}</Text>
      ) : null}
    </ActivitySheet>
  );
}

export function FinishShortcuts({
  value,
  start,
  disabled,
  onChange,
}: {
  value: string | null;
  start: string | null;
  disabled: boolean;
  onChange: (date: string) => void;
}) {
  const styles = useStyles();
  const s = useActivityStyles();
  const palette = usePalette();
  const now = new Date();
  const today = todayCalendarDate(now);
  now.setDate(now.getDate() - 1);
  const choices = [
    ["Today", today],
    ["Yesterday", todayCalendarDate(now)],
  ];
  return (
    <View style={styles.shortcuts}>
      {choices.map(([label, day]) => {
        const selected = value === day;
        const unavailable = disabled || (!!start && day < start);
        return (
          <Pressable
            key={label}
            accessibilityRole="button"
            accessibilityLabel={`Set finish date to ${label.toLowerCase()}`}
            accessibilityState={{ selected, disabled: unavailable }}
            disabled={unavailable}
            onPress={() => onChange(day)}
            style={({ pressed }) => [
              styles.shortcut,
              selected && styles.selected,
              (pressed || unavailable) && s.pressed,
            ]}
          >
            {selected ? (
              <Icon name="check" size={16} color={palette.violetText} />
            ) : null}
            <Text style={[styles.shortcutText, selected && s.label]}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
