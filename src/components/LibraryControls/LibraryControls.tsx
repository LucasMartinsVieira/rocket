import { type ReactNode, useState } from "react";
import { Keyboard, Pressable, Text, TextInput, View } from "react-native";
import { COMPLETION_SORTS, type CompletionSort } from "../../library";
import { usePalette } from "../../themeContext";
import { ActivitySheet, useActivityStyles } from "../ActivityControls";
import { Icon } from "../Icon";
import { useStyles } from "./styles";

type Control<T> = { value: T; onChange: (value: T) => void };

export function LibrarySearch({
  value,
  onChange,
  children,
}: Control<string> & { children?: ReactNode }) {
  const styles = useStyles();
  const palette = usePalette();
  return (
    <View style={styles.searchBox}>
      <Icon name="search" size={20} color={palette.faint} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={
          children
            ? "Search library"
            : "Search titles, alternate titles, creators…"
        }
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
      {children}
    </View>
  );
}

export function CompletionOrder({ value, onChange }: Control<CompletionSort>) {
  const [open, setOpen] = useState(false);
  const s = useActivityStyles();
  const styles = useStyles();
  const palette = usePalette();
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Sort by: ${value}`}
        accessibilityState={{ expanded: open }}
        onPress={() => {
          Keyboard.dismiss();
          setOpen(true);
        }}
        style={({ pressed }) => [styles.control, pressed && s.pressed]}
      >
        <Text style={styles.value}>{value}</Text>
        <Icon name="chevronDown" size={16} color={palette.violetText} />
      </Pressable>
      {open ? (
        <ActivitySheet onClose={() => setOpen(false)}>
          <Text style={s.heading} accessibilityRole="header">
            Sort by
          </Text>
          <Text style={s.hint}>
            Recently added uses the date the activity was added to Rocket. It
            never sets a finish date.
          </Text>
          {COMPLETION_SORTS.map((option) => (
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
