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
import { formatCalendarDate, type MediaEntry } from "../../model";
import { usePalette } from "../../themeContext";
import { usePickerStyles } from "../shared/listEntryPicker.styles";
import { useStyles } from "./styles";

export function PlanTitlePicker({
  day,
  entries,
  onBack,
  onPick,
}: {
  day: string;
  entries: MediaEntry[];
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
  const matches = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (!term) return entries;
    return entries.filter((entry) =>
      [entry.title, ...entry.alternateTitles, entry.creator]
        .join(" ")
        .toLocaleLowerCase()
        .includes(term),
    );
  }, [entries, search]);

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
        renderItem={({ item }) => (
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
              <Cover uri={item.coverUri} title={item.title} type={item.type} />
            </View>
            <View style={pickerStyles.createEntryInfo}>
              <Text style={pickerStyles.createEntryTitle}>{item.title}</Text>
              <Text style={pickerStyles.createEntryFacts}>
                {[item.type, item.releaseYear, item.creator]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            </View>
            <Icon name="chevronRight" size={20} color={palette.muted} />
          </Pressable>
        )}
      />
    </View>
  );
}
