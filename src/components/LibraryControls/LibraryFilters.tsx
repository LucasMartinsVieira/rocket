import { useState } from "react";
import {
  Keyboard,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import {
  FINISH_FILTERS,
  type FinishFilter,
  LIBRARY_SORTS,
  type LibrarySort,
} from "../../library";
import {
  MEDIA_TYPES,
  type MediaStatus,
  type MediaType,
  STATUSES,
} from "../../model";
import { usePalette } from "../../themeContext";
import { Action, ActivitySheet, useActivityStyles } from "../ActivityControls";
import { Icon, type IconName, MEDIA_TYPE_ICONS } from "../Icon";
import { mediaTypeLabels } from "../MediaTypeFilter";
import { useMediaStyles } from "../shared/mediaPresentation.styles";
import { LibrarySearch } from "./LibraryControls";
import { useStyles } from "./styles";

export type LibraryFilterProps = {
  librarySort: LibrarySort;
  setLibrarySort: (value: LibrarySort) => void;
  search: string;
  setSearch: (value: string) => void;
  typeFilter: MediaType | "All";
  setTypeFilter: (value: MediaType | "All") => void;
  statusFilter: MediaStatus | "All";
  setStatusFilter: (value: MediaStatus | "All") => void;
  finishFilter: FinishFilter;
  setFinishFilter: (value: FinishFilter) => void;
};

export function LibraryFilters({
  count,
  librarySort,
  setLibrarySort,
  search,
  setSearch,
  typeFilter,
  setTypeFilter,
  statusFilter,
  setStatusFilter,
  finishFilter,
  setFinishFilter,
  onClear,
}: LibraryFilterProps & { count: number; onClear: () => void }) {
  const [panel, setPanel] = useState<"closed" | "filters" | "sort">("closed");
  const open = panel !== "closed";
  const sorting = panel === "sort";
  const styles = useStyles();
  const s = useActivityStyles();
  const palette = usePalette();
  const { width, fontScale = 1 } = useWindowDimensions();
  const active = [];
  if (typeFilter !== "All") {
    active.push({
      label: mediaTypeLabels[typeFilter],
      remove: () => setTypeFilter("All"),
    });
  }
  if (statusFilter !== "All") {
    active.push({ label: statusFilter, remove: () => setStatusFilter("All") });
  }
  if (finishFilter !== "Any") {
    active.push({
      label: `Finish date: ${finishFilter}`,
      remove: () => setFinishFilter("Any"),
    });
  }
  const filtered = active.length > 0;
  return (
    <>
      <LibrarySearch value={search} onChange={setSearch}>
        <View style={styles.divider} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Filter library"
          accessibilityState={{ expanded: open }}
          accessibilityValue={{
            text: active.map(({ label }) => label).join(", ") || "No filters",
          }}
          onPress={() => {
            Keyboard.dismiss();
            setPanel("filters");
          }}
          style={({ pressed }) => [styles.filtersButton, pressed && s.pressed]}
        >
          <Icon
            name="filter"
            size={18}
            color={filtered ? palette.violetText : palette.muted}
          />
          {width / fontScale >= 320 ? (
            <Text style={[styles.filterText, filtered && styles.selectedText]}>
              Filters
            </Text>
          ) : null}
          {filtered ? <Text style={styles.badge}>{active.length}</Text> : null}
        </Pressable>
      </LibrarySearch>
      {filtered ? (
        <ScrollView
          horizontal
          style={styles.activeRail}
          contentContainerStyle={styles.activeContent}
          keyboardShouldPersistTaps="handled"
          showsHorizontalScrollIndicator={false}
        >
          {active.map(({ label, remove }) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityLabel={`Remove filter: ${label}`}
              onPress={remove}
              style={({ pressed }) => [
                styles.removeFilter,
                pressed && s.pressed,
              ]}
            >
              <View style={styles.tag}>
                <Text style={styles.value}>{label}</Text>
                <Icon name="x" size={14} color={palette.violetText} />
              </View>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {open ? (
        <ActivitySheet
          title="Filter library"
          subtitle={
            count
              ? `${count} matching ${count === 1 ? "title" : "titles"}`
              : "No matching titles"
          }
          closeLabel="Close library filters"
          onClose={() => setPanel("closed")}
          headerAction={
            filtered ? <Action label="Clear all" onPress={onClear} /> : null
          }
        >
          <View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sort by"
              accessibilityValue={{ text: librarySort }}
              accessibilityState={{ expanded: sorting }}
              onPress={() => setPanel(sorting ? "filters" : "sort")}
              style={({ pressed }) => [styles.sortRow, pressed && s.pressed]}
            >
              <Text style={styles.groupTitle}>Sort by</Text>
              <Text style={styles.sortValue}>{librarySort}</Text>
              <Icon
                name={sorting ? "chevronUp" : "chevronDown"}
                size={17}
                color={palette.violetText}
              />
            </Pressable>
            {sorting ? (
              <FilterGroup
                title="Sort by"
                value={librarySort}
                options={LIBRARY_SORTS.map((sort) => ({
                  value: sort,
                  label: sort,
                }))}
                onChange={(sort) => {
                  setLibrarySort(sort);
                  setPanel("filters");
                }}
              />
            ) : null}
          </View>
          <FilterGroup
            title="Media type"
            reset={{ label: "All media", value: "All" }}
            value={typeFilter}
            onChange={setTypeFilter}
            options={MEDIA_TYPES.map((type) => ({
              value: type,
              label: mediaTypeLabels[type],
              icon: MEDIA_TYPE_ICONS[type],
            }))}
          />
          <FilterGroup
            title="Status"
            reset={{ label: "All statuses", value: "All" }}
            value={statusFilter}
            onChange={setStatusFilter}
            options={STATUSES.map((status) => ({
              value: status,
              label: status,
              status,
            }))}
          />
          <FilterGroup
            title="Finish date"
            reset={{ label: "Any", value: "Any" }}
            value={finishFilter}
            onChange={setFinishFilter}
            options={FINISH_FILTERS.filter((filter) => filter !== "Any").map(
              (filter) => ({
                value: filter,
                label: filter,
                icon: filter === "Recorded" ? "calendarCheck" : "calendarOff",
              }),
            )}
            hint="Includes past completions, even when a title’s status has changed."
          />
        </ActivitySheet>
      ) : null}
    </>
  );
}

function FilterGroup<T extends string>({
  title,
  reset,
  value,
  onChange,
  options,
  hint,
}: {
  title: string;
  reset?: { label: string; value: T };
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string; icon?: IconName; status?: MediaStatus }[];
  hint?: string;
}) {
  const styles = useStyles();
  const s = useActivityStyles();
  const media = useMediaStyles();
  const palette = usePalette();
  const { width, fontScale = 1 } = useWindowDimensions();
  const available = Math.min(width, 640) / fontScale;
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={title}>
      {reset ? (
        <View style={styles.groupHeading}>
          <Text style={styles.groupTitle} accessibilityRole="header">
            {title}
          </Text>
          <Pressable
            accessibilityRole="radio"
            accessibilityLabel={reset.label}
            accessibilityState={{ checked: value === reset.value }}
            onPress={() => onChange(reset.value)}
            style={({ pressed }) => [styles.reset, pressed && s.pressed]}
          >
            {value === reset.value ? (
              <Icon name="check" size={16} color={palette.violetText} />
            ) : null}
            <Text
              style={[
                styles.filterText,
                value === reset.value && styles.selectedText,
              ]}
            >
              {reset.label}
            </Text>
          </Pressable>
        </View>
      ) : null}
      <View style={styles.options}>
        {options.map((option) => {
          const checked = value === option.value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ checked }}
              onPress={() =>
                onChange(checked && reset ? reset.value : option.value)
              }
              style={({ pressed }) => [
                styles.filterOption,
                available < 320 && styles.oneColumn,
                available >= 540 && options.length === 6 && styles.threeColumns,
                checked && styles.selectedOption,
                pressed && s.pressed,
              ]}
            >
              {option.status ? (
                <View
                  style={[
                    media.statusDot,
                    { backgroundColor: palette.statuses[option.status] },
                  ]}
                />
              ) : null}
              {option.icon ? (
                <Icon
                  name={option.icon}
                  size={17}
                  color={checked ? palette.violetText : palette.muted}
                />
              ) : null}
              <Text
                style={[
                  s.fill,
                  styles.filterText,
                  checked && styles.selectedText,
                ]}
              >
                {option.label}
              </Text>
              {checked ? (
                <Icon name="check" size={16} color={palette.violetText} />
              ) : null}
            </Pressable>
          );
        })}
      </View>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}
