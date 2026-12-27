import { type ReactNode, useEffect, useMemo, useState } from "react";
import { BackHandler, FlatList, Pressable, Text, View } from "react-native";
import { CalendarGrid } from "../../components/CalendarGrid";
import { Icon } from "../../components/Icon";
import { Cover } from "../../components/MediaUI";
import { type PlanChanges, PlanEditor } from "../../components/PlanEditor";
import { useActionStyles } from "../../components/shared/actions.styles";
import { useLayoutStyles } from "../../components/shared/layout.styles";
import {
  type CalendarPlan,
  hasUpcomingReminder,
  type MediaEntry,
  todayCalendarDate,
} from "../../model";
import { usePalette } from "../../themeContext";
import { PlanTitlePicker } from "./PlanTitlePicker";
import { useStyles } from "./styles";

const agendaDate = new Intl.DateTimeFormat(undefined, {
  weekday: "long",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function CalendarScreen({
  initialDay,
  renderTabs,
  backLabel = "Back to library",
  notificationWarning,
  onPlanningChange,
  plans,
  entries,
  onBack,
  onOpenEntry,
  onSavePlan,
  onRemovePlans,
}: PlanChanges & {
  initialDay?: string;
  renderTabs?: (today: () => void) => ReactNode;
  backLabel?: string;
  notificationWarning?: string;
  plans: CalendarPlan[];
  entries: MediaEntry[];
  onBack?: () => void;
  onOpenEntry: (entry: MediaEntry) => void;
}) {
  const palette = usePalette();
  const layoutStyles = useLayoutStyles();
  const styles = useStyles();
  const actionStyles = useActionStyles();
  const today = todayCalendarDate();
  const [selected, setSelected] = useState(initialDay ?? today);
  const [month, setMonth] = useState(selected.slice(0, 7));
  const [pickingTitle, setPickingTitle] = useState(false);
  const [lastPlanned, setLastPlanned] = useState<string | null>(null);
  const [editing, setEditing] = useState<{
    plan?: CalendarPlan;
    entry: MediaEntry;
  } | null>(null);
  const entriesById = useMemo(
    () => new Map(entries.map((entry) => [entry.id, entry])),
    [entries],
  );
  const plansByDay = useMemo(() => {
    const days = new Map<string, { plan: CalendarPlan; entry: MediaEntry }[]>();
    for (const plan of plans) {
      const entry = entriesById.get(plan.mediaId);
      if (!entry) continue;
      const items = days.get(plan.day);
      if (items) items.push({ plan, entry });
      else days.set(plan.day, [{ plan, entry }]);
    }
    return days;
  }, [plans, entriesById]);
  const planCounts = useMemo(
    () =>
      new Map(Array.from(plansByDay, ([day, items]) => [day, items.length])),
    [plansByDay],
  );

  useEffect(() => {
    if (!onBack && !pickingTitle) return;
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        if (pickingTitle) setPickingTitle(false);
        else onBack?.();
        return true;
      },
    );
    return () => subscription.remove();
  }, [onBack, pickingTitle]);

  const select = (day: string) => {
    setSelected(day);
    setMonth(day.slice(0, 7));
  };

  return (
    <View style={layoutStyles.fill}>
      {pickingTitle ? (
        <PlanTitlePicker
          day={selected}
          entries={entries}
          plans={plans}
          lastPlanned={lastPlanned}
          onBack={() => setPickingTitle(false)}
          onPick={(entry) => setEditing({ entry })}
        />
      ) : (
        <>
          {renderTabs ? (
            renderTabs(() => select(todayCalendarDate()))
          ) : (
            <View style={styles.header}>
              <Pressable
                onPress={onBack}
                accessibilityLabel={backLabel}
                accessibilityRole="button"
                style={actionStyles.quietAction}
              >
                <Icon name="arrowLeft" size={24} color={palette.ink} />
              </Pressable>
              <Text style={styles.title} accessibilityRole="header">
                Calendar
              </Text>
              <Pressable
                onPress={() => select(todayCalendarDate())}
                accessibilityRole="button"
                style={actionStyles.quietAction}
              >
                <Text style={styles.todayText}>Today</Text>
              </Pressable>
            </View>
          )}
          <FlatList
            data={plansByDay.get(selected) ?? []}
            keyExtractor={({ plan }) => plan.id}
            contentContainerStyle={styles.body}
            ListHeaderComponent={
              <>
                <CalendarGrid
                  month={month}
                  selected={selected}
                  today={today}
                  planCounts={planCounts}
                  onMonthChange={(next) => select(`${next}-01`)}
                  onSelect={select}
                />
                {notificationWarning ? (
                  <Text style={styles.warning} accessibilityLiveRegion="polite">
                    {notificationWarning}
                  </Text>
                ) : null}
                <View style={styles.agendaHeader}>
                  <Text
                    style={styles.heading}
                    accessibilityRole="header"
                    accessibilityLiveRegion="polite"
                  >
                    {agendaDate.format(new Date(`${selected}T00:00:00.000Z`))}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setPickingTitle(true)}
                    style={({ pressed }) => [
                      styles.planButton,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Icon name="plus" size={17} color={palette.violetText} />
                    <Text style={styles.planButtonText}>Plan a title</Text>
                  </Pressable>
                </View>
              </>
            }
            ListEmptyComponent={
              <Text style={styles.empty}>No plans for this day.</Text>
            }
            renderItem={({ item }) => (
              <View style={styles.row}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityHint="Opens title details"
                  onPress={() => onOpenEntry(item.entry)}
                  style={({ pressed }) => [
                    styles.openTitle,
                    pressed && styles.pressed,
                  ]}
                >
                  <View
                    style={styles.cover}
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                  >
                    <Cover
                      uri={item.entry.coverUri}
                      type={item.entry.type}
                      title={item.entry.title}
                    />
                  </View>
                  <View style={styles.itemText}>
                    <Text style={styles.itemTitle}>{item.entry.title}</Text>
                    <View style={styles.planInfo}>
                      <Text style={styles.metadata}>
                        {item.entry.type} · {item.plan.time ?? "Anytime"}
                      </Text>
                      {hasUpcomingReminder(item.plan) ? (
                        <Icon
                          name="bell"
                          size={15}
                          color={palette.violetText}
                          accessibilityLabel="Reminder on"
                        />
                      ) : null}
                    </View>
                    {item.plan.label ? (
                      <Text style={styles.label}>{item.plan.label}</Text>
                    ) : null}
                  </View>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Edit plan for ${item.entry.title}, ${item.plan.time ?? "Anytime"}${item.plan.label ? `, ${item.plan.label}` : ""}`}
                  onPress={() => setEditing(item)}
                  style={actionStyles.quietAction}
                >
                  <Icon name="pencil" size={19} color={palette.muted} />
                </Pressable>
              </View>
            )}
          />
        </>
      )}
      {editing ? (
        <PlanEditor
          onPlanningChange={onPlanningChange}
          title={editing.entry.title}
          mediaId={editing.entry.id}
          plan={editing.plan}
          plans={plans}
          initialDay={selected}
          onSavePlan={onSavePlan}
          onRemovePlans={onRemovePlans}
          onClose={(savedDay) => {
            setEditing(null);
            if (savedDay) {
              setLastPlanned(editing.entry.id);
              setPickingTitle(false);
              select(savedDay);
            }
          }}
        />
      ) : null}
    </View>
  );
}
