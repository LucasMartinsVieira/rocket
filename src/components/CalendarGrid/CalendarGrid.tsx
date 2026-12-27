import { Pressable, Text, View } from "react-native";
import { formatCalendarDate } from "../../model";
import { usePalette } from "../../themeContext";
import { Icon } from "../Icon";
import { useActionStyles } from "../shared/actions.styles";
import { useStyles } from "./styles";

const dayMs = 86_400_000;
const weekdayFormat = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  timeZone: "UTC",
});
const monthFormat = new Intl.DateTimeFormat(undefined, {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const weekdays = Array.from({ length: 7 }, (_, index) => {
  const date = new Date(Date.UTC(2024, 0, 7 + index));
  return { key: date.toISOString(), label: weekdayFormat.format(date) };
});

export function CalendarGrid({
  month,
  selected,
  through,
  disabled = false,
  today,
  planCounts,
  onMonthChange,
  onSelect,
}: {
  month: string;
  selected: string;
  through?: string;
  disabled?: boolean;
  today: string;
  planCounts?: ReadonlyMap<string, number>;
  onMonthChange: (month: string) => void;
  onSelect: (day: string) => void;
}) {
  const palette = usePalette();
  const styles = useStyles();
  const actionStyles = useActionStyles();
  const first = new Date(`${month}-01T00:00:00.000Z`);
  const next = new Date(first);
  next.setUTCMonth(first.getUTCMonth() + 1);
  const cells = first.getUTCDay() + (next.getTime() - first.getTime()) / dayMs;
  const start = first.getTime() - first.getUTCDay() * dayMs;
  const weekStarts = Array.from(
    { length: Math.ceil(cells / 7) },
    (_, index) => start + index * 7 * dayMs,
  );
  const move = (offset: number) => {
    const target = new Date(first);
    target.setUTCMonth(target.getUTCMonth() + offset);
    onMonthChange(target.toISOString().slice(0, 7));
  };

  return (
    <View style={styles.grid}>
      <View style={styles.monthBar}>
        <Text
          style={styles.month}
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
        >
          {monthFormat.format(first)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          accessibilityState={{ disabled: disabled || month === "0001-01" }}
          disabled={disabled || month === "0001-01"}
          onPress={() => move(-1)}
          style={actionStyles.quietAction}
        >
          <Icon name="chevronLeft" size={22} color={palette.muted} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next month"
          accessibilityState={{ disabled: disabled || month === "9999-12" }}
          disabled={disabled || month === "9999-12"}
          onPress={() => move(1)}
          style={actionStyles.quietAction}
        >
          <Icon name="chevronRight" size={22} color={palette.muted} />
        </Pressable>
      </View>
      <View
        style={styles.week}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        {weekdays.map(({ key, label }) => (
          <Text key={key} style={styles.weekday} numberOfLines={1}>
            {label}
          </Text>
        ))}
      </View>
      {weekStarts.map((weekStart) => (
        <View key={weekStart} style={styles.week}>
          {Array.from({ length: 7 }, (_, index) => {
            const date = new Date(weekStart + index * dayMs);
            if (date < first || date >= next) {
              return (
                <Text
                  key={date.toISOString()}
                  style={[styles.weekday, styles.outside]}
                  accessible={false}
                >
                  {date.getUTCDate()}
                </Text>
              );
            }
            const day = date.toISOString().slice(0, 10);
            const count = planCounts?.get(day) ?? 0;
            const active = day === selected || day === through;
            const inRange = !!through && day >= selected && day <= through;
            const isToday = day === today;
            return (
              <Pressable
                key={day}
                style={styles.day}
                disabled={disabled}
                onPress={() => onSelect(day)}
                accessibilityRole="button"
                accessibilityState={{ selected: active || inRange, disabled }}
                accessibilityLabel={[
                  formatCalendarDate(day),
                  isToday && "Today",
                  inRange &&
                    (day === selected
                      ? "First day"
                      : day === through
                        ? "Last day"
                        : "In range"),
                  count > 0 && `${count} ${count === 1 ? "plan" : "plans"}`,
                ]
                  .filter(Boolean)
                  .join(", ")}
              >
                {({ pressed }) => (
                  <>
                    {inRange ? (
                      <View
                        style={[
                          styles.range,
                          day === selected && styles.rangeStart,
                          day === through && styles.rangeEnd,
                        ]}
                      />
                    ) : null}
                    <View
                      style={[
                        styles.dayMark,
                        isToday && styles.today,
                        active && styles.selected,
                        pressed && !active && styles.pressed,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayNumber,
                          inRange && styles.rangeNumber,
                          active && styles.selectedDayNumber,
                        ]}
                      >
                        {date.getUTCDate()}
                      </Text>
                      {count > 0 ? (
                        <View
                          style={[styles.dot, active && styles.selectedDot]}
                        />
                      ) : null}
                    </View>
                  </>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}
