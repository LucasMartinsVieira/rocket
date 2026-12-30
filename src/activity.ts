import {
  type EntryDraft,
  entryDateError,
  type MediaActivity,
  type MediaEntry,
  type MediaStatus,
  type MediaType,
  todayCalendarDate,
} from "./model";

export const DATE_PREFERENCES = [
  "Ask me",
  "Use today’s date",
  "Don’t ask",
] as const;
export type DatePreference = (typeof DATE_PREFERENCES)[number];
export type ActivityDates = Pick<MediaEntry, "startDate" | "endDate">;
export type StatusChange = ActivityDates & { status: MediaStatus };

export function activityState(status: MediaStatus) {
  if (status === "Planned") return null;
  if (status === "Completed") return "Completed";
  if (status === "Dropped") return "Abandoned";
  return "Ongoing";
}

export function initialActivity(
  entry: Pick<MediaEntry, "id" | "updatedAt"> & StatusChange,
): MediaActivity[] {
  const state = activityState(entry.status);
  if (!state) return [];
  return [
    {
      id: entry.id,
      mediaId: entry.id,
      current: true,
      state,
      startDate: entry.startDate,
      endDate: entry.endDate,
      createdAt: entry.updatedAt,
    },
  ];
}

export function activityWords(type: MediaType) {
  if (type === "Book" || type === "Manga")
    return { action: "reading", noun: "read", past: "Read", repeat: "rereads" };
  if (type === "Game")
    return {
      action: "playing",
      noun: "playthrough",
      past: "Completed",
      repeat: "replays",
    };
  return {
    action: "watching",
    noun: "viewing",
    past: "Watched",
    repeat: "rewatches",
  };
}

export function datesForStatus(
  previous: StatusChange,
  status: MediaStatus,
): ActivityDates {
  if (
    (status === "Planned" && previous.status !== "Planned") ||
    (previous.status === "Dropped" && status === "Revisiting")
  ) {
    return { startDate: null, endDate: null };
  }
  if (
    previous.status === "Dropped" &&
    (status === "In Progress" || status === "Paused")
  ) {
    return { startDate: previous.startDate, endDate: null };
  }
  if (previous.status === "Completed" && status !== "Completed") {
    return {
      startDate: status === "In Progress" ? previous.startDate : null,
      endDate: null,
    };
  }
  return { startDate: previous.startDate, endDate: previous.endDate };
}

export type DatePrompt = {
  entry: EntryDraft;
  kind: "correct" | "start" | "finish";
  resolve: (result: StatusChange | null) => void;
};

// The editor, detail view and long-press sheet all prepare the change before
// writing anything. Cancelling a question leaves the saved title untouched.
export async function prepareActivity(
  previous: MediaStatus | undefined,
  entry: EntryDraft,
  preference: DatePreference,
  ask: (prompt: DatePrompt) => void,
  {
    canReopen,
    editedDates,
  }: { canReopen: boolean; editedDates?: Partial<ActivityDates> },
): Promise<StatusChange | null> {
  const prompt = (kind: DatePrompt["kind"]) =>
    new Promise<StatusChange | null>((resolve) =>
      ask({ entry, kind, resolve }),
    );
  if (previous === entry.status) return entry;
  if (canReopen && entry.status === "In Progress") {
    const choice = await prompt("correct");
    if (!choice || choice.status === "In Progress") return choice;
    entry = { ...entry, ...choice, ...editedDates };
  }
  const starting =
    entry.status === "In Progress" || entry.status === "Revisiting";
  const kind =
    starting &&
    !entry.startDate &&
    previous !== "Paused" &&
    previous !== "In Progress" &&
    previous !== "Revisiting"
      ? "start"
      : entry.status === "Completed" && !entry.endDate
        ? "finish"
        : null;
  if (!kind || preference === "Don’t ask") return entry;
  // The draft activity editor lets users explicitly confirm unknown dates.
  if (
    !entry.id &&
    editedDates?.[kind === "start" ? "startDate" : "endDate"] === null
  )
    return entry;
  if (preference === "Ask me") return prompt(kind);
  const result = {
    ...entry,
    [kind === "start" ? "startDate" : "endDate"]: todayCalendarDate(),
  };
  return entryDateError(result.startDate, result.endDate) ? entry : result;
}

export function recentFirst(a: MediaActivity, b: MediaActivity) {
  return (
    Number(b.state === "Ongoing") - Number(a.state === "Ongoing") ||
    (b.endDate ?? b.startDate ?? b.createdAt.slice(0, 10)).localeCompare(
      a.endDate ?? a.startDate ?? a.createdAt.slice(0, 10),
    ) ||
    b.createdAt.localeCompare(a.createdAt) ||
    b.id.localeCompare(a.id)
  );
}
