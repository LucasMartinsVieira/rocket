import { useEffect, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { activityWords, recentFirst } from "../../activity";
import { daysBetween } from "../../goals";
import {
  entryDateError,
  formatCalendarDate,
  type MediaActivity,
  type MediaEntry,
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
import { Icon } from "../Icon";
import { useStyles } from "./styles";

export type HistoryProps = {
  activities: MediaActivity[];
  onActivity: (edit: ActivityEdit, remove?: boolean) => Promise<void>;
  onHistoryEditing: (editing: boolean) => void;
};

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

export function ActivityHistory({
  entry,
  activities,
  onActivity,
  onHistoryEditing,
}: HistoryProps & { entry: MediaEntry }) {
  const s = useActivityStyles();
  const styles = useStyles();
  const palette = usePalette();
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState<MediaActivity | "new" | null>(null);
  useEffect(() => {
    if (!editing) return;
    onHistoryEditing(true);
    return () => onHistoryEditing(false);
  }, [editing, onHistoryEditing]);
  const records = [...activities].sort(recentFirst);
  const visible = expanded ? records : records.slice(0, 3);
  const { past, noun } = activityWords(entry.type);
  const count = records.filter((a) => a.state === "Completed").length;
  return (
    <View style={styles.section}>
      <View style={s.row}>
        <View style={s.fill}>
          <Text style={s.heading} accessibilityRole="header">
            Activity history
          </Text>
          {count ? (
            <Text style={s.hint}>
              {past} {count === 1 ? "once" : `${count} times`}
            </Text>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add past completion"
          onPress={() => setEditing("new")}
          style={s.button}
        >
          <Icon name="plus" color={palette.violetText} size={21} />
        </Pressable>
      </View>
      {!records.length ? (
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
            onPress={() => setEditing(record)}
          >
            <View style={styles.rail}>
              {index < visible.length - 1 ? <View style={styles.line} /> : null}
              <View
                style={[
                  styles.marker,
                  record.state === "Ongoing" && styles.current,
                ]}
              />
            </View>
            <View style={styles.copy}>
              <Text style={s.body}>
                {noun[0].toUpperCase() + noun.slice(1)} {records.length - index}{" "}
                · {record.current ? entry.status : record.state}
              </Text>
              <Text style={s.hint}>{dateSummary(record)}</Text>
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
          record={editing === "new" ? undefined : editing}
          mediaId={entry.id}
          onActivity={onActivity}
          close={() => setEditing(null)}
        />
      ) : null}
    </View>
  );
}

function ActivityEditor({
  record,
  mediaId,
  onActivity,
  close,
}: Pick<HistoryProps, "onActivity"> & {
  record?: MediaActivity;
  mediaId: string;
  close: () => void;
}) {
  const s = useActivityStyles();
  const [startDate, setStart] = useState(record?.startDate ?? null);
  const [endDate, setEnd] = useState(record?.endDate ?? null);
  const { run, busy, error } = useActivityWrite();
  const issue = entryDateError(startDate, endDate);
  const save = (remove = false) =>
    run(async () => {
      await onActivity(
        remove && record
          ? record
          : { id: record?.id, mediaId, startDate, endDate },
        remove,
      );
      close();
    });
  return (
    <ActivitySheet onClose={close} busy={busy}>
      <Text style={s.heading} accessibilityRole="header">
        {record ? "Edit activity" : "Add past completion"}
      </Text>
      <Text style={s.hint}>
        {record?.state === "Ongoing"
          ? "Mark the title Completed to record a finish."
          : "Only completions with a finish date count toward goals."}{" "}
        The title’s status stays the same.
      </Text>
      <DateField
        label="Start date"
        disabled={busy}
        value={startDate}
        onChange={setStart}
        onClear={() => setStart(null)}
      />
      {record?.state !== "Ongoing" || record.endDate ? (
        <DateField
          label={record?.state === "Abandoned" ? "End date" : "Finish date"}
          disabled={busy}
          value={endDate}
          onChange={setEnd}
          onClear={() => setEnd(null)}
        />
      ) : null}
      {issue || error ? (
        <Text style={s.error} accessibilityRole="alert">
          {issue || error}
        </Text>
      ) : null}
      <Action
        primary
        label="Save"
        disabled={busy || !!issue}
        onPress={() => void save()}
      />
      {record ? (
        <Action
          danger
          label="Remove activity"
          disabled={busy}
          onPress={() =>
            Alert.alert(
              "Remove activity?",
              "This removes its dates and any contribution to goals. The title stays in your library.",
              [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Remove",
                  style: "destructive",
                  onPress: () => void save(true),
                },
              ],
            )
          }
        />
      ) : null}
    </ActivitySheet>
  );
}
