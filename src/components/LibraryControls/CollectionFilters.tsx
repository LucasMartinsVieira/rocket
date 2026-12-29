import { useState } from "react";
import {
  Keyboard,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { FINISH_FILTERS, type FinishFilter } from "../../library";
import {
  MEDIA_TYPES,
  type MediaStatus,
  type MediaType,
  STATUSES,
} from "../../model";
import { usePalette } from "../../themeContext";
import { Action, ActivitySheet, useActivityStyles } from "../ActivityControls";
import { Icon, type IconName, MEDIA_TYPE_ICONS } from "../Icon";
import { useMediaStyles } from "../shared/mediaPresentation.styles";
import { LibrarySearch } from "./LibraryControls";
import { useStyles } from "./styles";

const mediaTypeLabels: Record<MediaType, string> = {
  Anime: "Anime",
  Manga: "Manga",
  Movie: "Movies",
  "TV Show": "TV Shows",
  Book: "Books",
  Game: "Games",
};

export type SearchFilters = {
  search: string;
  setSearch: (value: string) => void;
  typeFilter: MediaType | "All";
  setTypeFilter: (value: MediaType | "All") => void;
};

export type TitleFilters = {
  statusFilter: MediaStatus | "All";
  setStatusFilter: (value: MediaStatus | "All") => void;
  finishFilter: FinishFilter;
  setFinishFilter: (value: FinishFilter) => void;
};

type Props<T extends string> = SearchFilters & {
  count: number;
  sort: T;
  setSort: (value: T) => void;
  sortOptions: readonly T[];
  onClear: () => void;
} & ({ scope: "lists" } | ({ scope: "library" } & TitleFilters));

export function CollectionFilters<T extends string>({
  count,
  sort,
  setSort,
  sortOptions,
  search,
  setSearch,
  typeFilter,
  setTypeFilter,
  onClear,
  ...filters
}: Props<T>) {
  const titles = filters.scope === "library" ? filters : null;
  const heading = titles ? "Filter library" : "Filter lists";
  const noun = titles ? "title" : "list";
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
  if (titles && titles.statusFilter !== "All") {
    active.push({
      label: titles.statusFilter,
      remove: () => titles.setStatusFilter("All"),
    });
  }
  if (titles && titles.finishFilter !== "Any") {
    active.push({
      label: `Finish date: ${titles.finishFilter}`,
      remove: () => titles.setFinishFilter("Any"),
    });
  }
  const filtered = active.length > 0;
  return (
    <>
      <LibrarySearch value={search} onChange={setSearch} scope={filters.scope}>
        <View style={styles.divider} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={heading}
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
          title={heading}
          subtitle={
            count
              ? `${count} matching ${noun}${count === 1 ? "" : "s"}`
              : `No matching ${noun}s`
          }
          closeLabel={titles ? "Close library filters" : "Close list filters"}
          onClose={() => setPanel("closed")}
          headerAction={
            filtered ? <Action label="Clear all" onPress={onClear} /> : null
          }
        >
          <View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sort by"
              accessibilityValue={{ text: sort }}
              accessibilityState={{ expanded: sorting }}
              onPress={() => setPanel(sorting ? "filters" : "sort")}
              style={({ pressed }) => [styles.sortRow, pressed && s.pressed]}
            >
              <Text style={styles.groupTitle}>Sort by</Text>
              <Text style={styles.sortValue}>{sort}</Text>
              <Icon
                name={sorting ? "chevronUp" : "chevronDown"}
                size={17}
                color={palette.violetText}
              />
            </Pressable>
            {sorting ? (
              <FilterGroup
                title="Sort by"
                value={sort}
                options={sortOptions.map((option) => ({
                  value: option,
                  label: option,
                }))}
                onChange={(option) => {
                  setSort(option);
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
          {titles ? (
            <FilterGroup
              title="Status"
              reset={{ label: "All statuses", value: "All" }}
              value={titles.statusFilter}
              onChange={titles.setStatusFilter}
              options={STATUSES.map((status) => ({
                value: status,
                label: status,
                status,
              }))}
            />
          ) : null}
          {titles ? (
            <FilterGroup
              title="Finish date"
              reset={{ label: "Any", value: "Any" }}
              value={titles.finishFilter}
              onChange={titles.setFinishFilter}
              options={FINISH_FILTERS.filter((filter) => filter !== "Any").map(
                (filter) => ({
                  value: filter,
                  label: filter,
                  icon: filter === "Recorded" ? "calendarCheck" : "calendarOff",
                }),
              )}
              hint="Includes past completions, even when a title’s status has changed."
            />
          ) : null}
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
