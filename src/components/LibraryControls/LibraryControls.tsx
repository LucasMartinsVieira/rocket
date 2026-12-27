import { useState } from "react";
import { Keyboard, Pressable, Text, TextInput, View } from "react-native";
import {
  COMPLETION_SORTS,
  type CompletionSort,
  FINISH_FILTERS,
  type FinishFilter,
} from "../../library";
import { usePalette } from "../../themeContext";
import { ActivitySheet, useActivityStyles } from "../ActivityControls";
import { Icon } from "../Icon";
import { useStyles } from "./styles";

type Control<T> = { value: T; onChange: (value: T) => void };

export function LibrarySearch({ value, onChange }: Control<string>) {
  const styles = useStyles();
  const palette = usePalette();
  return (
    <View style={styles.searchBox}>
      <Icon name="search" size={20} color={palette.faint} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder="Search titles, alternate titles, creators…"
        placeholderTextColor={palette.faint}
        style={styles.searchInput}
        returnKeyType="search"
        accessibilityLabel="Search titles, alternate titles, and creators"
      />
      {value ? (
        <Pressable
          onPress={() => onChange("")}
          style={styles.clear}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
        >
          <Icon name="x" size={18} color={palette.faint} />
        </Pressable>
      ) : null}
    </View>
  );
}

function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
  description,
  filter,
}: Control<T> & {
  label: string;
  options: readonly T[];
  description: string;
  filter?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const s = useActivityStyles();
  const styles = useStyles();
  const palette = usePalette();
  const active = filter && value !== "Any";
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value}`}
        accessibilityState={{ expanded: open }}
        onPress={() => {
          Keyboard.dismiss();
          setOpen(true);
        }}
        style={({ pressed }) => [
          styles.control,
          active && styles.active,
          pressed && s.pressed,
        ]}
      >
        <View style={styles.copy}>
          {filter ? <Text style={styles.caption}>{label}</Text> : null}
          {!filter || active ? <Text style={styles.value}>{value}</Text> : null}
        </View>
        <Icon
          name="chevronDown"
          size={16}
          color={active ? palette.violetText : palette.muted}
        />
      </Pressable>
      {open ? (
        <ActivitySheet onClose={() => setOpen(false)}>
          <Text style={s.heading} accessibilityRole="header">
            {label}
          </Text>
          <Text style={s.hint}>{description}</Text>
          {options.map((option) => (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityLabel={option}
              accessibilityState={{ checked: option === value }}
              style={({ pressed }) => [
                s.row,
                styles.option,
                pressed && s.pressed,
              ]}
              onPress={() => {
                onChange(option);
                setOpen(false);
              }}
            >
              <Text style={[s.body, s.fill]}>{option}</Text>
              {option === value ? (
                <Icon name="check" color={palette.violetText} size={20} />
              ) : null}
            </Pressable>
          ))}
        </ActivitySheet>
      ) : null}
    </>
  );
}

export function FinishDateFilter(props: Control<FinishFilter>) {
  return (
    <Choice
      {...props}
      filter
      label="Finish date"
      options={FINISH_FILTERS}
      description="Any shows all titles. The other options match at least one completion, including earlier reads, viewings and playthroughs."
    />
  );
}

export function CompletionOrder(props: Control<CompletionSort>) {
  return (
    <Choice
      {...props}
      label="Sort by"
      options={COMPLETION_SORTS}
      description="Recently added uses the date the activity was added to Rocket. It never sets a finish date."
    />
  );
}
