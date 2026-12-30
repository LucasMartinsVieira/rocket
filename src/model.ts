export const MEDIA_TYPES = [
  "Anime",
  "Manga",
  "Movie",
  "TV Show",
  "Book",
  "Game",
] as const;
export type MediaType = (typeof MEDIA_TYPES)[number];

export const STATUSES = [
  "Planned",
  "In Progress",
  "Completed",
  "Paused",
  "Dropped",
  "Revisiting",
] as const;
export type MediaStatus = (typeof STATUSES)[number];

export type BookEdition = {
  id: string;
  title: string;
  summary?: string;
  language: string;
  publisher: string;
  format: string;
  publicationYear: number | null;
  isbns: string[];
  coverUri: string;
};

export function editionEntryFields(
  current: Pick<MediaEntry, "title" | "coverUri" | "summary">,
  edition?: BookEdition,
) {
  return {
    title: edition?.title.trim() || current.title,
    coverUri: edition?.coverUri.trim() || current.coverUri,
    summary: edition?.summary?.trim() || current.summary,
  };
}

// A translated search hit can already have an edition title before the
// user explicitly chooses a copy. Keep the work title through both steps.
export function originalBookTitle(result: {
  title: string;
  bookWorkTitle?: string;
  bookEdition?: BookEdition;
}) {
  const original = (result.bookWorkTitle ?? result.title).trim();
  const displayed = result.bookEdition?.title.trim() || result.title.trim();
  return original.toLowerCase() !== displayed.toLowerCase()
    ? original
    : undefined;
}

export function openLibraryWorkId({
  type,
  sourceUrl,
}: Pick<MediaEntry, "type" | "sourceUrl">) {
  return type === "Book"
    ? /^https?:\/\/(?:www\.)?openlibrary\.org\/works\/(OL\d+W)(?:[/?#]|$)/i
        .exec(sourceUrl)?.[1]
        .toUpperCase()
    : undefined;
}

export type MediaEntry = {
  id: string;
  type: MediaType;
  title: string;
  alternateTitles: string[];
  coverUri: string;
  summary: string;
  creator: string;
  creatorRole: string;
  releaseYear: number | null;
  startDate: string | null;
  endDate: string | null;
  rating: number | null;
  duration: number | null;
  sourceUrl: string;
  bookEdition?: BookEdition;
  status: MediaStatus;
  note: string;
  listIds: string[];
  updatedAt: string;
};

export type EntryDraft = Omit<MediaEntry, "id" | "updatedAt"> & {
  id?: string;
  // New titles only. The current activity is already represented by status and dates.
  pastCompletions?: Pick<MediaActivity, "startDate" | "endDate">[];
};

export const ACTIVITY_STATES = ["Ongoing", "Completed", "Abandoned"] as const;
export type MediaActivity = {
  id: string;
  mediaId: string;
  state: (typeof ACTIVITY_STATES)[number];
  startDate: string | null;
  endDate: string | null;
  current: boolean;
  createdAt: string;
};

export const GOAL_PERIODS = ["Month", "Quarter", "Year", "Custom"] as const;
export type GoalPeriod = (typeof GOAL_PERIODS)[number];
export type Goal = {
  id: string;
  mediaType: MediaType;
  target: number;
  period: GoalPeriod;
  startDate: string;
  endDate: string;
  includeRepeats: boolean;
};

export type CalendarPlan = {
  id: string;
  mediaId: string;
  rangeId: string | null;
  day: string;
  label: string;
  time: string | null;
  reminder: boolean;
};

export type PlanDraft = Omit<CalendarPlan, "id" | "rangeId"> & { id?: string };

export const MAX_PLAN_DAYS = 366;
export const MAX_PLAN_LABEL_LENGTH = 120;

// Step through calendar dates in UTC so a daylight-saving transition never
// skips or repeats a day. Times and reminders still use local wall-clock time.
export function planRangeDays(start: string, end: string) {
  if (!isCalendarDate(start) || !isCalendarDate(end) || end <= start) return [];
  const first = Date.parse(start);
  const count = (Date.parse(end) - first) / 86_400_000 + 1;
  if (count > MAX_PLAN_DAYS) return [];
  return Array.from({ length: count }, (_, index) =>
    new Date(first + index * 86_400_000).toISOString().slice(0, 10),
  );
}

export function isCalendarTime(value: unknown): value is string {
  return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

// Use local wall-clock time, including the UTC offset on the planned day.
export function planTimestamp(day: string, time: string) {
  const [year, month, date] = day.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const local = new Date(0);
  local.setFullYear(year, month - 1, date);
  local.setHours(hour, minute, 0, 0);
  return local.getTime();
}

export function hasUpcomingReminder(plan: CalendarPlan) {
  return (
    plan.reminder &&
    plan.time !== null &&
    planTimestamp(plan.day, plan.time) > Date.now()
  );
}

export function comparePlans(a: CalendarPlan, b: CalendarPlan) {
  return (
    a.day.localeCompare(b.day) ||
    (a.time ?? "24:00").localeCompare(b.time ?? "24:00") ||
    a.id.localeCompare(b.id)
  );
}

// Only plans created together share a range ID. For older calendars, offer
// adjacent matches for manual selection, stopping at gaps or ambiguous days.
export function planRemovalOptions(plan: CalendarPlan, plans: CalendarPlan[]) {
  const related = plans.filter(
    (item) => item.mediaId === plan.mediaId && item.rangeId === plan.rangeId,
  );
  if (!related.some((item) => item.id === plan.id)) return [plan];
  if (plan.rangeId) return related.sort(comparePlans);

  const matches = new Map<number, CalendarPlan | null>();
  for (const item of related) {
    if (item.time !== plan.time || item.label !== plan.label) continue;
    const date = Date.parse(item.day);
    matches.set(date, matches.has(date) ? null : item);
  }
  const start = Date.parse(plan.day);
  const options = [plan];
  for (const step of [-86_400_000, 86_400_000]) {
    for (let date = start + step; ; date += step) {
      const match = matches.get(date);
      if (!match) break;
      options.push(match);
    }
  }
  return options.sort(comparePlans);
}

// Title details receive plans in agenda order. Keep the next dates visible
// even when the title has months of past plans.
export function planPreview(plans: CalendarPlan[], today: string) {
  if (plans.length <= 3) return plans;
  const next = plans.findIndex((plan) => plan.day >= today);
  return next < 0 ? plans.slice(-3) : plans.slice(next, next + 3);
}

export function todayCalendarDate(now = new Date()): string {
  const year = String(now.getFullYear()).padStart(4, "0");
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000"))
    return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

export function entryDateError(
  start: string | null,
  end: string | null,
): string | null {
  if (start !== null && !isCalendarDate(start))
    return "Start date must be a valid date in YYYY-MM-DD format.";
  if (end !== null && !isCalendarDate(end))
    return "End date must be a valid date in YYYY-MM-DD format.";
  if (start !== null && end !== null && end < start)
    return "End date must be on or after the start date.";
  return null;
}

export function formatCalendarDate(value: string): string {
  return new Date(`${value}T00:00:00.000Z`).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export const LIST_ACCENTS = [
  "Dusk",
  "Sunset",
  "Silver",
  "Amber",
  "Alert",
] as const;
export type ListAccent = (typeof LIST_ACCENTS)[number];
export const LIST_ICONS = [
  { name: "list", label: "List" },
  { name: "book", label: "Book" },
  { name: "bookImage", label: "Manga" },
  { name: "clapperboard", label: "Movie" },
  { name: "gamepad", label: "Game" },
  { name: "library", label: "Library" },
  { name: "star", label: "Star" },
  { name: "heart", label: "Heart" },
  { name: "bookmark", label: "Bookmark" },
  { name: "clock", label: "Clock" },
  { name: "trophy", label: "Trophy" },
  { name: "flame", label: "Flame" },
  { name: "moon", label: "Moon" },
  { name: "music", label: "Music" },
  { name: "globe", label: "Globe" },
  { name: "sparkles", label: "Sparkles" },
] as const;
export type ListIcon = (typeof LIST_ICONS)[number]["name"];
export const DURATION_LABEL: Record<MediaType, string | null> = {
  Book: "Pages",
  Manga: "Chapters",
  Movie: "Runtime (minutes)",
  "TV Show": "Seasons",
  Anime: "Episodes",
  Game: null,
};
export function formatDuration(
  type: MediaType,
  value: number | null,
): string | null {
  if (!value || type === "Game") return null;
  if (type === "TV Show")
    return `${value} ${value === 1 ? "season" : "seasons"}`;
  const unit =
    type === "Movie"
      ? "min"
      : type === "Book"
        ? value === 1
          ? "page"
          : "pages"
        : type === "Manga"
          ? value === 1
            ? "chapter"
            : "chapters"
          : value === 1
            ? "episode"
            : "episodes";
  return `${value} ${unit}`;
}
export type CustomList = {
  id: string;
  name: string;
  type: MediaType;
  createdAt: string;
  description: string;
  accent: ListAccent;
  icon: ListIcon;
};
export type JournalEntry = {
  id: string;
  mediaId: string;
  body: string;
  createdAt: string;
};

export const CREATOR_ROLE: Record<MediaType, string> = {
  Anime: "Studio or creator",
  Manga: "Author",
  Movie: "Director",
  "TV Show": "Creator or writer",
  Book: "Author",
  Game: "Developer",
};

export function emptyDraft(): EntryDraft {
  return {
    type: "Anime",
    title: "",
    alternateTitles: [],
    coverUri: "",
    summary: "",
    creator: "",
    creatorRole: CREATOR_ROLE.Anime,
    releaseYear: null,
    startDate: null,
    endDate: null,
    rating: null,
    duration: null,
    sourceUrl: "",
    status: "Planned",
    note: "",
    listIds: [],
  };
}

export function changeDraftType(
  draft: EntryDraft,
  type: MediaType,
  lists: CustomList[],
): EntryDraft {
  const compatibleIds = new Set(
    lists.filter((list) => list.type === type).map((list) => list.id),
  );
  return {
    ...draft,
    type,
    creatorRole: CREATOR_ROLE[type],
    duration: draft.type === type ? draft.duration : null,
    bookEdition: type === "Book" ? draft.bookEdition : undefined,
    listIds: draft.listIds.filter((id) => compatibleIds.has(id)),
  };
}
