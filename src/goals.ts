import { recentFirst } from "./activity";
import {
  GOAL_PERIODS,
  type Goal,
  type GoalPeriod,
  isCalendarDate,
  MEDIA_TYPES,
  type MediaActivity,
  type MediaEntry,
  type MediaType,
} from "./model";

const months = { Month: 1, Quarter: 3, Year: 12 };
export const mediaLabels: Record<MediaType, string> = {
  Anime: "Anime",
  Manga: "Manga",
  Movie: "Movies",
  "TV Show": "TV shows",
  Book: "Books",
  Game: "Games",
};

export function periodRange(
  period: Exclude<GoalPeriod, "Custom">,
  day: string,
  offset = 0,
) {
  const date = new Date(`${day.slice(0, 7)}-01T00:00:00Z`);
  const step = months[period];
  date.setUTCMonth((Math.floor(date.getUTCMonth() / step) + offset) * step);
  const startDate = date.toISOString().slice(0, 10);
  date.setUTCMonth(date.getUTCMonth() + step, 0);
  return { startDate, endDate: date.toISOString().slice(0, 10) };
}

export function daysBetween(start: string, end: string) {
  return (Date.parse(end) - Date.parse(start)) / 86_400_000;
}

export function goalPercent(count: number, target: number) {
  return count >= target
    ? 100
    : Math.min(99, Math.round((100 * count) / target));
}

export function goalTimeLeft(today: string, endDate: string) {
  const days = daysBetween(today, endDate);
  if (days < 0) return "Period ended";
  if (!days) return "Ends today";
  return `${days} ${days === 1 ? "day" : "days"} left`;
}

export function validGoal(goal: Omit<Goal, "id">) {
  if (
    !MEDIA_TYPES.includes(goal.mediaType) ||
    !GOAL_PERIODS.includes(goal.period) ||
    !Number.isSafeInteger(goal.target) ||
    goal.target < 1 ||
    typeof goal.includeRepeats !== "boolean" ||
    !isCalendarDate(goal.startDate) ||
    !isCalendarDate(goal.endDate) ||
    goal.endDate < goal.startDate
  )
    return false;
  if (goal.period === "Custom") return true;
  const range = periodRange(goal.period, goal.startDate);
  return range.startDate === goal.startDate && range.endDate === goal.endDate;
}

export function goalTitle(type: MediaType, count: number) {
  const verb =
    type === "Game"
      ? "Finish"
      : type === "Book" || type === "Manga"
        ? "Read"
        : "Watch";
  const unit = type === "TV Show" ? "TV show" : type.toLowerCase();
  const plural = type === "Anime" || type === "Manga" ? "" : "s";
  return `${verb} ${count} ${unit}${count === 1 ? "" : plural}`;
}

export function periodLabel(period: GoalPeriod, day: string) {
  const year = day.slice(0, 4);
  if (period === "Year") return year;
  if (period === "Quarter")
    return `Q${Math.ceil(Number(day.slice(5, 7)) / 3)} ${year}`;
  if (period === "Month")
    return new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, {
      year: "numeric",
      month: "long",
      timeZone: "UTC",
    });
  return "Custom";
}

export type Completion = { entry: MediaEntry; activity: MediaActivity };
export function completions(
  entries: MediaEntry[],
  activities: MediaActivity[],
) {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  return activities
    .filter((a) => a.state === "Completed")
    .sort(recentFirst)
    .flatMap((activity) => {
      const entry = byId.get(activity.mediaId);
      return entry ? [{ entry, activity }] : [];
    });
}

export function goalProgress(
  goal: Goal,
  records: Completion[],
  today: string,
  itemLimit = Infinity,
) {
  const seen = goal.includeRepeats ? null : new Set<string>();
  const items: Completion[] = [];
  let count = 0;
  for (const item of records) {
    const { entry, activity } = item;
    const day = activity.endDate;
    if (
      entry.type !== goal.mediaType ||
      !day ||
      day < goal.startDate ||
      day > goal.endDate ||
      day > today ||
      seen?.has(entry.id)
    )
      continue;
    seen?.add(entry.id);
    count++;
    if (items.length < itemLimit) items.push(item);
  }
  return { goal, items, count, achieved: count >= goal.target };
}

export function groupGoals(
  goals: Goal[],
  records: Completion[],
  today: string,
) {
  const byType = new Map<MediaType, Completion[]>();
  for (const item of records) {
    const day = item.activity.endDate;
    if (!day || day > today) continue;
    const matches = byType.get(item.entry.type);
    if (matches) matches.push(item);
    else byType.set(item.entry.type, [item]);
  }
  const progress = goals.map((goal) =>
    goalProgress(goal, byType.get(goal.mediaType) ?? [], today, 0),
  );
  const active = progress
    .filter(({ goal }) => goal.startDate <= today && goal.endDate >= today)
    .sort(
      (a, b) =>
        Number(a.achieved) - Number(b.achieved) ||
        a.goal.endDate.localeCompare(b.goal.endDate),
    );
  const upcoming = progress
    .filter(({ goal }) => goal.startDate > today)
    .sort((a, b) => a.goal.startDate.localeCompare(b.goal.startDate));
  const history = new Map<string, typeof progress>();
  for (const item of progress
    .filter(({ goal }) => goal.endDate < today)
    .sort((a, b) => b.goal.endDate.localeCompare(a.goal.endDate))) {
    const year = item.goal.endDate.slice(0, 4);
    const group = history.get(year) ?? [];
    group.push(item);
    history.set(year, group);
  }
  return { active, upcoming, history };
}
