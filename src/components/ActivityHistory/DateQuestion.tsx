import { useState } from "react";
import { Text, View } from "react-native";
import {
  activityWords,
  type DatePrompt,
  type StatusChange,
} from "../../activity";
import {
  entryDateError,
  formatCalendarDate,
  todayCalendarDate,
} from "../../model";
import {
  Action,
  ActivitySheet,
  DateField,
  useActivityStyles,
} from "../ActivityControls";
import { Chip } from "../MediaUI";

export function DateQuestion({
  prompt,
  onAnswer,
}: {
  prompt: DatePrompt;
  onAnswer: (value: StatusChange | null) => void;
}) {
  const s = useActivityStyles();
  const { entry, kind } = prompt;
  const { action, noun } = activityWords(entry.type);
  const today = todayCalendarDate();
  const previous = new Date();
  previous.setDate(previous.getDate() - 1);
  const yesterday = todayCalendarDate(previous);
  const [day, setDay] = useState(today);
  const [start, setStart] = useState(entry.startDate);
  const finish = kind === "finish";
  const dates = finish
    ? { startDate: start, endDate: day }
    : { startDate: day, endDate: entry.endDate };
  const error = entryDateError(dates.startDate, dates.endDate);
  return (
    <ActivitySheet onClose={() => onAnswer(null)}>
      <Text style={s.heading} accessibilityRole="header">
        {kind === "correct"
          ? "Reopen this completion?"
          : `When did you ${finish ? "finish" : "start"} ${action}?`}
      </Text>
      <Text style={s.hint}>{entry.title}</Text>
      {kind === "correct" ? (
        <>
          <Text style={s.body}>
            Continuing removes the previous finish date and its contribution to
            goals. Starting again keeps that completion and sets the status to
            Revisiting.
          </Text>
          <Action
            primary
            label={`Continue previous ${noun}`}
            onPress={() =>
              onAnswer({
                status: "In Progress",
                startDate: entry.startDate,
                endDate: null,
              })
            }
          />
          <Action
            label={`Start a new ${noun}`}
            onPress={() =>
              onAnswer({ status: "Revisiting", startDate: null, endDate: null })
            }
          />
        </>
      ) : (
        <>
          {finish && entry.startDate ? (
            <Text style={s.hint}>
              Started {formatCalendarDate(entry.startDate)}
            </Text>
          ) : null}
          <View style={[s.row, s.wrap]}>
            <Chip
              label="Today"
              selected={day === today}
              onPress={() => setDay(today)}
            />
            <Chip
              label="Yesterday"
              selected={day === yesterday}
              onPress={() => setDay(yesterday)}
            />
          </View>
          <DateField
            label={finish ? "Finish date" : "Start date"}
            value={day}
            onChange={setDay}
          />
          {finish && !entry.startDate ? (
            <DateField
              label="Start date (optional)"
              value={start}
              onChange={setStart}
              onClear={() => setStart(null)}
            />
          ) : null}
          {error ? (
            <Text style={s.error} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
          <Action
            primary
            label={finish ? "Set finish date" : "Set start date"}
            disabled={!!error}
            onPress={() => onAnswer({ ...dates, status: entry.status })}
          />
          <Action
            label="Continue without date"
            onPress={() => onAnswer(entry)}
          />
        </>
      )}
    </ActivitySheet>
  );
}
