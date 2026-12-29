import type {
  CustomList,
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

export const LIBRARY_SORTS = [
  "Recently updated",
  "Recently added",
  "Title A–Z",
  "Title Z–A",
  "Release year (newest first)",
  "Release year (oldest first)",
  "Highest rated",
  "Lowest rated",
] as const;
export type LibrarySort = (typeof LIBRARY_SORTS)[number];
export const DEFAULT_LIBRARY_SORT = LIBRARY_SORTS[0];

export const LIST_SORTS = [
  "Name A–Z",
  "Name Z–A",
  "Newest first",
  "Oldest first",
  "Most titles",
  "Fewest titles",
] as const;
export type ListSort = (typeof LIST_SORTS)[number];
export const DEFAULT_LIST_SORT = LIST_SORTS[0];

// Rocket's makeId embeds the creation time in base 36. It survives edits
// and backup restores. Imported IDs without that timestamp sort last.
function addedTime(id: string) {
  const stamp = /^([0-9a-z]{8,9})-[0-9a-z]{1,8}$/.exec(id)?.[1];
  return stamp ? Number.parseInt(stamp, 36) : null;
}

function compareNumbers(
  a: number | null,
  b: number | null,
  descending: boolean,
) {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return descending ? b - a : a - b;
}

export function sortLibrary(entries: readonly MediaEntry[], sort: LibrarySort) {
  const byTitle = (a: MediaEntry, b: MediaEntry) =>
    a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
  const ordered = entries.slice();
  switch (sort) {
    case "Recently updated":
      return ordered.sort((a, b) =>
        a.updatedAt === b.updatedAt ? 0 : a.updatedAt > b.updatedAt ? -1 : 1,
      );
    case "Recently added": {
      const times = new Map(entries.map(({ id }) => [id, addedTime(id)]));
      return ordered.sort(
        (a, b) =>
          compareNumbers(
            times.get(a.id) ?? null,
            times.get(b.id) ?? null,
            true,
          ) || byTitle(a, b),
      );
    }
    case "Title A–Z":
      return ordered.sort(byTitle);
    case "Title Z–A":
      return ordered.sort((a, b) => byTitle(b, a));
    case "Release year (newest first)":
    case "Release year (oldest first)":
      return ordered.sort(
        (a, b) =>
          compareNumbers(
            a.releaseYear,
            b.releaseYear,
            sort === "Release year (newest first)",
          ) || byTitle(a, b),
      );
    case "Highest rated":
    case "Lowest rated":
      return ordered.sort(
        (a, b) =>
          compareNumbers(a.rating, b.rating, sort === "Highest rated") ||
          byTitle(a, b),
      );
  }
}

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

export function filterLists(
  lists: readonly CustomList[],
  entries: MediaEntry[],
  order: Record<string, string[]>,
  {
    search,
    type,
    sort,
  }: { search: string; type: MediaType | "All"; sort: ListSort },
) {
  const term = search.trim().toLocaleLowerCase();
  const matchingLists = new Set<string>();
  if (term) {
    for (const entry of filterLibrary(entries, {
      search,
      type,
      completions: null,
    })) {
      for (const id of entry.listIds) matchingLists.add(id);
    }
  }
  const matches = lists.filter(
    (list) =>
      (type === "All" || list.type === type) &&
      (!term ||
        list.name.toLocaleLowerCase().includes(term) ||
        list.description.toLocaleLowerCase().includes(term) ||
        matchingLists.has(list.id)),
  );
  return matches.sort((a, b) => {
    switch (sort) {
      case "Name Z–A":
        return b.name.localeCompare(a.name);
      case "Newest first":
      case "Oldest first": {
        const direction = sort === "Newest first" ? -1 : 1;
        if (a.createdAt !== b.createdAt)
          return direction * a.createdAt.localeCompare(b.createdAt);
        break;
      }
      case "Most titles":
      case "Fewest titles": {
        const direction = sort === "Most titles" ? -1 : 1;
        const difference =
          (order[a.id]?.length ?? 0) - (order[b.id]?.length ?? 0);
        if (difference) return direction * difference;
        break;
      }
    }
    return a.name.localeCompare(b.name);
  });
}
