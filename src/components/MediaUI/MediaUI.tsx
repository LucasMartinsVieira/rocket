import { useState } from "react";
import { Image, Pressable, Text, TextInput, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import type { MediaEntry, MediaStatus, MediaType } from "../../model";
import { usePalette } from "../../themeContext";
import { Icon, type IconName, MEDIA_TYPE_ICONS } from "../Icon";
import { useFormStyles } from "../shared/form.styles";
import { useMediaStyles } from "../shared/mediaPresentation.styles";
import { useStyles } from "./styles";

export function StatusChip({
  label,
  status,
  selected,
  onPress,
}: {
  label: string;
  status: MediaStatus | null;
  selected: boolean;
  onPress: () => void;
}) {
  const palette = usePalette();
  const styles = useStyles();
  const mediaStyles = useMediaStyles();
  return (
    <Pressable
      onPress={onPress}
      style={[styles.statusChip, selected && styles.statusChipSelected]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
    >
      <View
        style={[
          mediaStyles.statusDot,
          {
            backgroundColor: status ? palette.statuses[status] : palette.faint,
          },
        ]}
      />
      <Text
        style={[
          styles.statusChipLabel,
          selected && styles.statusChipLabelSelected,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function StatusPill({ status }: { status: MediaStatus }) {
  const palette = usePalette();
  const styles = useStyles();
  const mediaStyles = useMediaStyles();
  return (
    <View
      style={[
        styles.cardStatus,
        { backgroundColor: `${palette.statuses[status]}22` },
      ]}
    >
      <View
        style={[
          mediaStyles.statusDot,
          { backgroundColor: palette.statuses[status] },
        ]}
      />
      <Text
        style={[
          styles.cardStatusText,
          {
            color:
              status === "Completed"
                ? palette.completedText
                : palette.statuses[status],
          },
        ]}
      >
        {status}
      </Text>
    </View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  compact = false,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  compact?: boolean;
}) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        compact && styles.chipCompact,
        selected && styles.chipSelected,
      ]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
    >
      <Text
        style={[
          styles.chipLabel,
          compact && styles.chipLabelCompact,
          selected && styles.chipLabelSelected,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function FormField({
  label,
  value,
  onChangeText,
  placeholder,
  multiline = false,
  keyboardType,
  autoCapitalize,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  multiline?: boolean;
  keyboardType?: "number-pad";
  autoCapitalize?: "none" | "sentences";
}) {
  const palette = usePalette();
  const formStyles = useFormStyles();
  return (
    <View style={formStyles.formField}>
      <Text style={formStyles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={palette.faint}
        style={[formStyles.input, multiline && formStyles.multiline]}
        multiline={multiline}
        textAlignVertical={multiline ? "top" : "center"}
        keyboardType={keyboardType ?? "default"}
        autoCapitalize={autoCapitalize ?? "sentences"}
        accessibilityLabel={label}
      />
    </View>
  );
}

export function Cover({
  uri,
  type,
  title = "",
  large = false,
}: {
  uri: string;
  type: MediaType;
  title?: string;
  large?: boolean;
}) {
  const palette = usePalette();
  const styles = useStyles();
  const [failed, setFailed] = useState("");
  if (uri && isUsableImageUrl(uri) && uri !== failed) {
    return (
      <Image
        source={{ uri }}
        style={[styles.cover, large && styles.coverLarge]}
        resizeMode="cover"
        onError={() => setFailed(uri)}
      />
    );
  }
  return (
    <View
      style={[
        styles.coverFallback,
        { backgroundColor: `${palette.quiet}18` },
        large && styles.coverLarge,
      ]}
    >
      <Icon
        name={MEDIA_TYPE_ICONS[type]}
        color={palette.quiet}
        size={large ? 36 : 24}
        accessible={false}
      />
      <Text style={[styles.coverType, { color: palette.quiet }]}>{type}</Text>
      {title ? (
        <Text style={styles.coverFallbackTitle} numberOfLines={2}>
          {title}
        </Text>
      ) : null}
    </View>
  );
}

export function MediaCard({
  entry,
  onPress,
  onLongPress,
  width,
}: {
  entry: MediaEntry;
  onPress: () => void;
  onLongPress?: () => void;
  width?: number;
}) {
  const styles = useStyles();
  const mediaStyles = useMediaStyles();
  const reducedMotion = useReducedMotion();
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={200}
      accessibilityHint="Touch and hold for title actions"
      accessibilityActions={
        onLongPress
          ? [{ name: "showMenu", label: "Show title actions" }]
          : undefined
      }
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === "showMenu") onLongPress?.();
      }}
      style={({ pressed }) => [
        styles.mediaCard,
        width !== undefined && { width },
        pressed && mediaStyles.entryPressed,
        pressed && !reducedMotion && mediaStyles.entryPressedMotion,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${entry.title}, ${entry.type}${entry.releaseYear ? `, ${entry.releaseYear}` : ""}, ${entry.status}`}
    >
      <View style={styles.mediaCover}>
        <Cover uri={entry.coverUri} type={entry.type} title={entry.title} />
      </View>
      <View style={styles.mediaCaption}>
        <Text style={styles.mediaTitle} numberOfLines={2}>
          {entry.title}
        </Text>
        <Text style={styles.mediaMeta} numberOfLines={1}>
          {entry.type}
          {entry.releaseYear ? `  ·  ${entry.releaseYear}` : ""}
        </Text>
        <StatusPill status={entry.status} />
      </View>
    </Pressable>
  );
}

export function MediaRow({
  entry,
  onPress,
  onLongPress,
  wide = false,
}: {
  entry: MediaEntry;
  onPress: () => void;
  onLongPress?: () => void;
  wide?: boolean;
}) {
  const styles = useStyles();
  const mediaStyles = useMediaStyles();
  const reducedMotion = useReducedMotion();
  if (wide)
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          styles.tableRow,
          pressed && mediaStyles.entryPressed,
          pressed && !reducedMotion && mediaStyles.entryPressedMotion,
        ]}
        onLongPress={onLongPress}
        delayLongPress={200}
        accessibilityHint="Touch and hold for title actions"
        accessibilityActions={
          onLongPress
            ? [{ name: "showMenu", label: "Show title actions" }]
            : undefined
        }
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === "showMenu") onLongPress?.();
        }}
        accessibilityRole="button"
        accessibilityLabel={`${entry.title}, ${entry.type}, ${entry.releaseYear ?? "year unknown"}, ${entry.status}`}
      >
        <View style={styles.tableTitleCell}>
          <View style={styles.tableCover}>
            <Cover uri={entry.coverUri} type={entry.type} title={entry.title} />
          </View>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {entry.title}
          </Text>
        </View>
        <Text style={styles.tableCell}>{entry.type}</Text>
        <Text style={styles.tableCell}>{entry.releaseYear ?? "—"}</Text>
        <Text style={styles.tableCell}>{entry.status}</Text>
      </Pressable>
    );
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.mediaRow,
        pressed && mediaStyles.entryPressed,
        pressed && !reducedMotion && mediaStyles.entryPressedMotion,
      ]}
      onLongPress={onLongPress}
      delayLongPress={200}
      accessibilityHint="Touch and hold for title actions"
      accessibilityActions={
        onLongPress
          ? [{ name: "showMenu", label: "Show title actions" }]
          : undefined
      }
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === "showMenu") onLongPress?.();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${entry.title}, ${entry.type}${entry.releaseYear ? `, ${entry.releaseYear}` : ""}, ${entry.status}`}
    >
      <View style={styles.rowCover}>
        <Cover uri={entry.coverUri} type={entry.type} title={entry.title} />
      </View>
      <View style={styles.rowDetails}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {entry.title}
        </Text>
        <Text style={styles.rowMeta}>
          {entry.type}
          {entry.releaseYear ? `  ·  ${entry.releaseYear}` : ""}
        </Text>
        <Text style={styles.rowStatus}>{entry.status}</Text>
      </View>
    </Pressable>
  );
}

export function ToggleButton({
  label,
  mark,
  active,
  onPress,
}: {
  label: string;
  mark: IconName;
  active: boolean;
  onPress: () => void;
}) {
  const palette = usePalette();
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      style={[styles.toggleButton, active && styles.toggleActive]}
      accessibilityRole="button"
      accessibilityLabel={`${label} view`}
      accessibilityState={{ selected: active }}
    >
      <Icon
        name={mark}
        size={16}
        color={active ? palette.violetText : palette.quiet}
      />
      <Text style={[styles.toggleMark, active && styles.toggleMarkActive]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function BottomTab({
  label,
  icon,
  active,
  onPress,
}: {
  label: string;
  icon: IconName;
  active: boolean;
  onPress: () => void;
}) {
  const palette = usePalette();
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      style={styles.bottomTab}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
    >
      <Icon
        name={icon}
        size={22}
        color={active ? palette.violetText : palette.faint}
      />
      <Text
        style={[styles.bottomTabLabel, active && styles.bottomTabLabelActive]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function isUsableImageUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}
