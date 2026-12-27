import { useMemo, useState } from "react";
import {
  FlatList,
  Keyboard,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { Icon } from "../../components/Icon";
import { Cover } from "../../components/MediaUI";
import { useActionStyles } from "../../components/shared/actions.styles";
import { useFormStyles } from "../../components/shared/form.styles";
import { useLayoutStyles } from "../../components/shared/layout.styles";
import { filterLibrary } from "../../library";
import {
  type CalendarPlan,
  formatCalendarDate,
  type MediaEntry,
} from "../../model";
import { usePalette } from "../../themeContext";
import { usePickerStyles } from "../shared/listEntryPicker.styles";
import { useStyles } from "./styles";

export function PlanTitlePicker({
  day,
  entries,
  plans = [],
  lastPlanned,
  onBack,
  onPick,
}: {
  day: string;
  entries: MediaEntry[];
  plans?: CalendarPlan[];
  lastPlanned?: string | null;
  onBack: () => void;
  onPick: (entry: MediaEntry) => void;
}) {
  const palette = usePalette();
  const layoutStyles = useLayoutStyles();
  const styles = useStyles();
  const actionStyles = useActionStyles();
  const formStyles = useFormStyles();
  const pickerStyles = usePickerStyles();
  const [search, setSearch] = useState("");
  const { recent, orderedEntries } = useMemo(() => {
    // Use the selected date as the reference even when planning ahead.
    const since = Date.parse(day) - 7 * 86_400_000;
    const dates = new Map<string, string>();
    for (const plan of plans) {
      if (plan.day > day || Date.parse(plan.day) < since) continue;
      if (plan.day > (dates.get(plan.mediaId) ?? ""))
        dates.set(plan.mediaId, plan.day);
    }
    const first = entries
      .filter((entry) => dates.has(entry.id))
      .sort((a, b) => {
        const aDay = dates.get(a.id);
        const bDay = dates.get(b.id);
        if (!aDay || !bDay) return 0;
        return (
          Number(b.id === lastPlanned) - Number(a.id === lastPlanned) ||
          Number(aDay === day) - Number(bDay === day) ||
          bDay.localeCompare(aDay)
        );
      })
      .slice(0, 5);
    const recent = new Map(first.map(({ id }) => [id, dates.get(id)]));
    return {
      recent,
      orderedEntries: first.length
        ? [...first, ...entries.filter((entry) => !recent.has(entry.id))]
        : entries,
    };
  }, [plans, entries, day, lastPlanned]);
  const searching = !!search.trim();
  const matches = useMemo(() => {
    if (search.trim())
      return filterLibrary(entries, { type: "All", search, completions: null });
    return orderedEntries;
  }, [entries, search, orderedEntries]);

  return (
    <View style={layoutStyles.fill}>
      <View style={styles.header}>
        <Pressable
          onPress={onBack}
          accessibilityLabel="Back to calendar"
          accessibilityRole="button"
          style={actionStyles.quietAction}
        >
          <Icon name="arrowLeft" size={24} color={palette.ink} />
        </Pressable>
        <Text style={styles.title} accessibilityRole="header">
          Plan a title
        </Text>
      </View>
      <View style={styles.pickerContext}>
        <Text style={styles.pickerDate}>{formatCalendarDate(day)}</Text>
        {entries.length > 0 ? (
          <TextInput
            accessibilityLabel="Search library titles"
            placeholder="Search library titles…"
            placeholderTextColor={palette.faint}
            value={search}
            onChangeText={setSearch}
            style={formStyles.input}
          />
        ) : null}
      </View>
      <FlatList
        data={matches}
        keyExtractor={(entry) => entry.id}
        keyboardShouldPersistTaps="handled"
        style={layoutStyles.fill}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {entries.length
              ? "No matching titles."
              : "Add a title in Library before making a plan."}
          </Text>
        }
        renderItem={({ item, index }) => {
          const plannedDay = searching ? undefined : recent.get(item.id);
          const row = (
            <Pressable
              accessibilityRole="button"
              accessibilityHint="Opens the plan editor"
              onPress={() => {
                Keyboard.dismiss();
                onPick(item);
              }}
              style={({ pressed }) => [
                pickerStyles.createEntryRow,
                pressed && styles.pressed,
              ]}
            >
              <View
                style={pickerStyles.createEntryPoster}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                <Cover
                  uri={item.coverUri}
                  title={item.title}
                  type={item.type}
                />
              </View>
              <View style={pickerStyles.createEntryInfo}>
                <Text style={pickerStyles.createEntryTitle}>{item.title}</Text>
                <Text style={pickerStyles.createEntryFacts}>
                  {[item.type, item.releaseYear, item.creator]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
                {plannedDay ? (
                  <Text style={styles.lastPlan}>
                    {plannedDay === day
                      ? "Already planned for this day"
                      : `Planned for ${formatCalendarDate(plannedDay)}`}
                  </Text>
                ) : null}
              </View>
              <Icon name="chevronRight" size={20} color={palette.muted} />
            </Pressable>
          );
          if (
            searching ||
            !recent.size ||
            (index !== 0 && index !== recent.size)
          )
            return row;
          return (
            <>
              <Text accessibilityRole="header" style={styles.pickerSection}>
                {index === 0 ? "Recently planned" : "Library"}
              </Text>
              {row}
            </>
          );
        }}
      />
    </View>
  );
}
