import { useMemo, useState } from "react";
import {
  Pressable,
  SectionList,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import {
  Action,
  ActivitySheet,
  useActivityStyles,
} from "../../components/ActivityControls";
import { Icon, MEDIA_TYPE_ICONS } from "../../components/Icon";
import {
  daysBetween,
  goalPercent,
  goalTimeLeft,
  goalTitle,
  type groupGoals,
  mediaLabels,
  periodLabel,
} from "../../goals";
import {
  formatCalendarDate,
  GOAL_PERIODS,
  type GoalPeriod,
  type MediaType,
} from "../../model";
import { usePalette } from "../../themeContext";
import { useEditorStyles } from "./editor.styles";
import { GoalMediaOptions } from "./GoalMediaOptions";
import { useStyles } from "./styles";

const periodNames = {
  Month: "Monthly",
  Quarter: "Quarterly",
  Year: "Yearly",
  Custom: "Custom",
} as const satisfies Record<GoalPeriod, string>;
type Filters = { media: MediaType | "All"; period: GoalPeriod | "All" };
const all: Filters = { media: "All", period: "All" };
type Groups = ReturnType<typeof groupGoals>;
type Summary = Groups["active"][number];

function matchesFilters({ goal }: Summary, filters: Filters) {
  return (
    (filters.media === "All" || goal.mediaType === filters.media) &&
    (filters.period === "All" || goal.period === filters.period)
  );
}

function matchSummary(count: number) {
  if (!count) return "No matching goals";
  return count === 1 ? "1 matching goal" : `${count} matching goals`;
}

function goalStatus({ goal, achieved }: Summary, today: string) {
  if (achieved) return "Achieved";
  if (goal.endDate < today) return "Not achieved";
  if (goal.startDate <= today) return goalTimeLeft(today, goal.endDate);
  const days = daysBetween(today, goal.startDate);
  return days === 1 ? "Starts tomorrow" : `Starts in ${days} days`;
}

export function GoalRow({
  item,
  today,
  onSelect,
}: {
  item: Summary;
  today: string;
  onSelect: (id: string) => void;
}) {
  const styles = useStyles();
  const palette = usePalette();
  const s = useActivityStyles();
  const { goal, achieved, count } = item;
  const { target, mediaType, startDate, endDate, period } = goal;
  const title = goalTitle(mediaType, target);
  const dates =
    period === "Custom"
      ? `${formatCalendarDate(startDate)} – ${formatCalendarDate(endDate)}`
      : periodLabel(period, startDate);
  const status = goalStatus(item, today);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${dates}, ${count} of ${target}, ${status}`}
      accessibilityHint="Open goal details"
      onPress={() => onSelect(goal.id)}
      style={({ pressed }) => [styles.goalRow, pressed && s.pressed]}
    >
      <View style={[s.row, s.wrap]}>
        <Icon
          name={MEDIA_TYPE_ICONS[mediaType]}
          size={18}
          color={palette.muted}
        />
        <Text style={styles.rowTitle}>{mediaLabels[mediaType]}</Text>
        <Text style={styles.rowCount}>
          {count}
          <Text style={styles.rowTarget}> / {target}</Text>
        </Text>
      </View>
      <View style={[styles.track, styles.rowTrack]}>
        <View
          style={[
            styles.progress,
            achieved && styles.reached,
            { width: `${goalPercent(count, target)}%` },
          ]}
        />
      </View>
      <View style={styles.goalDates}>
        <Text style={styles.rowCaption}>{dates}</Text>
        <Text style={[styles.rowCaption, achieved && styles.achieved]}>
          {status}
        </Text>
      </View>
    </Pressable>
  );
}

export function GoalOverview({
  groups,
  today,
  past,
  onPastChange,
  onSelect,
  onCreate,
}: {
  groups: Groups;
  today: string;
  past: boolean;
  onPastChange: (past: boolean) => void;
  onSelect: (id: string) => void;
  onCreate: () => void;
}) {
  const s = useActivityStyles();
  const styles = useStyles();
  const editor = useEditorStyles();
  const palette = usePalette();
  const [filters, setFilters] = useState(all);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const { media, period } = filters;
  const { width, fontScale = 1 } = useWindowDimensions();
  const scaledWidth = width / fontScale;
  const compact = scaledWidth < 400;
  const combined = media !== "All" && period !== "All";
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const filterLabel = [
    media !== "All" && mediaLabels[media],
    period !== "All" && periodNames[period],
  ]
    .filter(Boolean)
    .join(" · ");
  const { sections, activeCount } = useMemo(() => {
    const matches = (item: Summary) => matchesFilters(item, filters);
    const active = groups.active.filter(matches);
    const sections: {
      key: string;
      count: number;
      open: boolean;
      data: Summary[];
    }[] = [];
    function add(key: string, items: Summary[], initiallyOpen: boolean) {
      if (!items.length) return;
      const open = expanded[key] ?? initiallyOpen;
      sections.push({
        key,
        count: items.length,
        open,
        data: open ? items : [],
      });
    }
    if (past) {
      for (const [year, items] of groups.history) {
        add(year, items.filter(matches), !sections.length);
      }
    } else {
      add(
        "In progress",
        active.filter((item) => !item.achieved),
        true,
      );
      add(
        "Achieved",
        active.filter((item) => item.achieved),
        false,
      );
      add("Upcoming", groups.upcoming.filter(matches), false);
    }
    return { sections, activeCount: active.length };
  }, [groups, past, filters, expanded]);

  function groupHeader(
    title: string,
    label: string,
    checked: boolean,
    onPress: () => void,
  ) {
    return (
      <View style={[s.row, s.wrap, styles.filterHeading]}>
        <Text style={editor.label} accessibilityRole="header">
          {title}
        </Text>
        <Pressable
          accessibilityLabel={label}
          accessibilityRole="radio"
          accessibilityState={{ checked }}
          onPress={onPress}
          style={({ pressed }) => [styles.allOption, pressed && s.pressed]}
        >
          {checked ? (
            <Icon name="check" size={16} color={palette.violetText} />
          ) : null}
          <Text
            style={[styles.filterText, checked && styles.filterSelectedText]}
          >
            {label}
          </Text>
        </Pressable>
      </View>
    );
  }

  return (
    <>
      <View style={[styles.overviewBar, compact && styles.compactGap]}>
        <View style={styles.goalTabs}>
          {(["Active", "History"] as const).map((tab) => {
            const history = tab === "History";
            return (
              <Pressable
                key={tab}
                accessibilityRole="tab"
                accessibilityLabel={history ? tab : `Active (${activeCount})`}
                accessibilityState={{ selected: past === history }}
                onPress={() => onPastChange(history)}
                style={({ pressed }) => [
                  styles.goalTab,
                  compact && styles.compactTab,
                  past === history && styles.selectedGoalTab,
                  pressed && s.pressed,
                ]}
              >
                <Text
                  style={[
                    styles.goalTabText,
                    past === history && styles.selectedGoalTabText,
                  ]}
                >
                  {tab}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={[styles.goalActions, compact && styles.compactActions]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Filter goals"
            accessibilityValue={{
              text: filterLabel || "All media and periods",
            }}
            accessibilityState={{ expanded: filtersOpen }}
            onPress={() => setFiltersOpen(true)}
            style={({ pressed }) => [styles.filterButton, pressed && s.pressed]}
          >
            {!combined || scaledWidth >= 360 ? (
              <Icon
                name="settingsAlt"
                size={17}
                color={filterLabel ? palette.violetText : palette.muted}
              />
            ) : null}
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
              style={[
                styles.filterText,
                combined && compact && styles.compactLabel,
                !!filterLabel && styles.filterSelectedText,
              ]}
            >
              {filterLabel || "Filters"}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="New goal"
            style={({ pressed }) => [styles.newGoal, pressed && s.pressed]}
            onPress={onCreate}
          >
            <Icon name="plus" size={22} color={palette.onAccent} />
          </Pressable>
        </View>
      </View>
      <SectionList
        key={`${past}-${media}-${period}`}
        style={s.fill}
        sections={sections}
        stickySectionHeadersEnabled
        keyExtractor={(item) => item.goal.id}
        contentContainerStyle={styles.body}
        renderSectionHeader={({ section: { key, count, open } }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${key}, ${count} ${count === 1 ? "goal" : "goals"}`}
            accessibilityState={{ expanded: open }}
            onPress={() =>
              setExpanded((current) => ({ ...current, [key]: !open }))
            }
            style={({ pressed }) => [
              styles.goalSection,
              pressed && styles.sectionPressed,
            ]}
          >
            <Text style={[styles.sectionTitle, s.fill]}>{key}</Text>
            <Text style={styles.rowCaption}>{count}</Text>
            <Icon
              name={open ? "chevronUp" : "chevronDown"}
              size={18}
              color={palette.muted}
            />
          </Pressable>
        )}
        renderItem={({ item }) => (
          <GoalRow item={item} today={today} onSelect={onSelect} />
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            {filterLabel ? (
              <>
                <Text style={s.hint}>No goals match these filters.</Text>
                <Action label="Clear filters" onPress={() => setFilters(all)} />
              </>
            ) : past ? (
              <Text style={s.hint}>
                Goals appear here when their period ends.
              </Text>
            ) : (
              <>
                <Icon name="trophy" size={34} color={palette.violetText} />
                <Text style={s.heading}>No active goals</Text>
                <Text style={[s.hint, styles.center]}>
                  Choose a target and a period. Rocket counts the titles you
                  finish, including ones you’ve already logged.
                </Text>
                <Action primary label="Create goal" onPress={onCreate} />
              </>
            )}
          </View>
        }
      />
      {filtersOpen ? (
        <ActivitySheet
          title="Filter goals"
          subtitle={matchSummary(
            sections.reduce((sum, section) => sum + section.count, 0),
          )}
          closeLabel="Close goal filters"
          onClose={() => setFiltersOpen(false)}
          headerAction={
            filterLabel ? (
              <Action label="Clear all" onPress={() => setFilters(all)} />
            ) : null
          }
        >
          <View
            style={styles.filterGroup}
            accessibilityRole="radiogroup"
            accessibilityLabel="Media type"
          >
            {groupHeader("Media type", "All media", media === "All", () =>
              setFilters((current) => ({ ...current, media: "All" })),
            )}
            <GoalMediaOptions
              value={media}
              onChange={(type) =>
                setFilters((current) => ({
                  ...current,
                  media: current.media === type ? "All" : type,
                }))
              }
            />
          </View>
          <View
            style={styles.filterGroup}
            accessibilityRole="radiogroup"
            accessibilityLabel="Period"
          >
            {groupHeader("Period", "All periods", period === "All", () =>
              setFilters((current) => ({ ...current, period: "All" })),
            )}
            <View style={editor.mediaGrid}>
              {GOAL_PERIODS.map((value) => {
                const checked = period === value;
                return (
                  <Pressable
                    key={value}
                    accessibilityRole="radio"
                    accessibilityLabel={periodNames[value]}
                    accessibilityState={{ checked }}
                    onPress={() =>
                      setFilters((current) => ({
                        ...current,
                        period: current.period === value ? "All" : value,
                      }))
                    }
                    style={({ pressed }) => [
                      styles.periodOption,
                      scaledWidth < 300 && styles.fullPeriod,
                      checked && editor.selectedMedia,
                      pressed && s.pressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterText,
                        checked && styles.filterSelectedText,
                      ]}
                    >
                      {periodNames[value]}
                    </Text>
                    {checked ? (
                      <View style={styles.periodCheck}>
                        <Icon
                          name="check"
                          size={13}
                          strokeWidth={3}
                          color={palette.onViolet}
                        />
                      </View>
                    ) : (
                      <View style={styles.periodRing} />
                    )}
                  </Pressable>
                );
              })}
            </View>
          </View>
        </ActivitySheet>
      ) : null}
    </>
  );
}
