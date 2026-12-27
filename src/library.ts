import type {
  MediaActivity,
  MediaEntry,
  MediaStatus,
  MediaType,
} from "./model";

export const FINISH_FILTERS = ["Any", "Recorded", "Not recorded"] as const;
export type FinishFilter = (typeof FINISH_FILTERS)[number];
export const COMPLETION_SORTS = [
  "Recently added",
  "Title A–Z",
  "Title Z–A",
] as const;
export type CompletionSort = (typeof COMPLETION_SORTS)[number];

// A title can have both dated and undated completions, even while revisiting.
// Keep the newest matching record for ordering, never as a guessed finish date.
export function completionIndex(
  activities: MediaActivity[],
  filter: FinishFilter,
) {
  if (filter === "Any") return null;
  const matches = new Map<string, string>();
  for (const activity of activities) {
    if (
      activity.state !== "Completed" ||
      !!activity.endDate !== (filter === "Recorded")
    )
      continue;
    const previous = matches.get(activity.mediaId);
    if (!previous || previous < activity.createdAt) {
      matches.set(activity.mediaId, activity.createdAt);
    }
  }
  return matches;
}

// Match “Spider-Man”, “Spider Man” and “Spiderman” without joining separate fields.
function compact(value: string) {
  return value.replace(/[\s‐‑–—-]/g, "");
}

export function filterLibrary(
  entries: MediaEntry[],
  {
    search,
    type,
    status = "All",
    completions,
    sort,
  }: {
    search: string;
    type: MediaType | "All";
    status?: MediaStatus | "All";
    completions: Map<string, string> | null;
    sort?: CompletionSort;
  },
) {
  const term = search.trim().toLocaleLowerCase();
  const compactTerm = compact(term);
  const matches = entries.filter((entry) => {
    if (type !== "All" && entry.type !== type) return false;
    if (status !== "All" && entry.status !== status) return false;
    if (completions && !completions.has(entry.id)) return false;
    if (!term) return true;
    const fields = [entry.title, ...entry.alternateTitles, entry.creator];
    return (
      fields.join(" ").toLocaleLowerCase().includes(term) ||
      (compactTerm.length > 0 &&
        fields.some((field) =>
          compact(field.toLocaleLowerCase()).includes(compactTerm),
        ))
    );
  });
  if (!sort || !completions) return matches;
  const direction = sort === "Title Z–A" ? -1 : 1;
  return matches.sort((a, b) => {
    if (sort === "Recently added") {
      const first = completions.get(a.id) ?? "";
      const second = completions.get(b.id) ?? "";
      if (first !== second) return first > second ? -1 : 1;
    }
    return (
      direction * a.title.localeCompare(b.title) || a.id.localeCompare(b.id)
    );
  });
}
