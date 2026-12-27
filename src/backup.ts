import { activityState, initialActivity } from "./activity";
import { validGoal } from "./goals";
import {
  ACTIVITY_STATES,
  type BookEdition,
  type CalendarPlan,
  type CustomList,
  comparePlans,
  entryDateError,
  GOAL_PERIODS,
  type Goal,
  isCalendarDate,
  isCalendarTime,
  type JournalEntry,
  LIST_ACCENTS,
  LIST_ICONS,
  MAX_PLAN_LABEL_LENGTH,
  MEDIA_TYPES,
  type MediaActivity,
  type MediaEntry,
  openLibraryWorkId,
  STATUSES,
} from "./model";

export const BACKUP_VERSION = 6;
export const MAX_BACKUP_BYTES = 16 * 1024 * 1024;

export type LibraryBackup = {
  format: "rocket-backup";
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  entries: Omit<MediaEntry, "listIds">[];
  lists: (CustomList & { entryIds: string[] })[];
  journals: JournalEntry[];
  plans: CalendarPlan[];
  activities: MediaActivity[];
  goals: Goal[];
};

export class BackupFileError extends Error {
  constructor(public readonly kind: "invalid" | "version" | "size") {
    super(
      kind === "version"
        ? "This backup uses a version Rocket cannot restore."
        : kind === "size"
          ? "Choose a Rocket backup no larger than 16 MB."
          : "Choose a valid Rocket JSON backup. This file is incomplete or contains invalid library data.",
    );
  }
}

function invalid(): never {
  throw new BackupFileError("invalid");
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid();
  return value as Record<string, unknown>;
}
function array(value: unknown): unknown[] {
  if (!Array.isArray(value)) invalid();
  return value;
}
function text(value: unknown, required = false): string {
  if (typeof value !== "string" || (required && !value.trim())) invalid();
  return value;
}
function id(value: unknown): string {
  const key = text(value, true);
  if (key.length > 128 || key.includes("\0")) invalid();
  return key;
}
function date(value: unknown): string {
  const stamp = text(value);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(stamp)) invalid();
  const parsed = new Date(stamp);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString() !== stamp)
    invalid();
  return stamp;
}
function integer(value: unknown, max: number): number | null {
  if (value === null) return null;
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 1 ||
    value > max
  )
    invalid();
  return value;
}
function choice<T extends string>(value: unknown, choices: readonly T[]): T {
  const match = choices.find((option) => option === value);
  if (match === undefined) invalid();
  return match;
}
function unique(keys: Iterable<string>) {
  const seen = new Set<string>();
  for (const key of keys) {
    if (seen.has(key)) invalid();
    seen.add(key);
  }
}
const icons = LIST_ICONS.map((icon) => icon.name);

function bookEdition(value: unknown): BookEdition {
  const edition = object(value);
  const editionId = text(edition.id);
  const coverUri = text(edition.coverUri);
  const isbns = array(edition.isbns).map((isbn) => text(isbn));
  if (
    !/^OL\d+M$/.test(editionId) ||
    (coverUri &&
      !/^https:\/\/covers\.openlibrary\.org\/b\/id\/\d+-M\.jpg\?default=false$/.test(
        coverUri,
      )) ||
    isbns.some((isbn) => !/^(?:\d{9}[\dX]|\d{13})$/.test(isbn))
  )
    invalid();
  return {
    id: editionId,
    title: text(edition.title),
    ...(edition.summary !== undefined
      ? { summary: text(edition.summary) }
      : {}),
    language: text(edition.language),
    publisher: text(edition.publisher),
    format: text(edition.format),
    publicationYear: integer(edition.publicationYear, 9999),
    isbns,
    coverUri,
  };
}

export function validateBackup(value: unknown): LibraryBackup {
  const root = object(value);
  const { version } = root;
  if (
    root.format !== "rocket-backup" ||
    typeof version !== "number" ||
    !Number.isSafeInteger(version)
  )
    invalid();
  if (version < 1 || version > BACKUP_VERSION)
    throw new BackupFileError("version");
  const hasEntryDates = version >= 2;
  const exportedAt = date(root.exportedAt);

  const entries = array(root.entries).map((value) => {
    const entry = object(value);
    const type = choice(entry.type, MEDIA_TYPES);
    const duration = integer(entry.duration, Number.MAX_SAFE_INTEGER);
    if (type === "Game" && duration !== null) invalid();
    const startDate =
      !hasEntryDates || entry.startDate === null ? null : text(entry.startDate);
    const endDate =
      !hasEntryDates || entry.endDate === null ? null : text(entry.endDate);
    if (entryDateError(startDate, endDate)) invalid();
    const sourceUrl = text(entry.sourceUrl);
    const edition =
      version >= 3 && entry.bookEdition !== undefined
        ? bookEdition(entry.bookEdition)
        : undefined;
    if (edition && !openLibraryWorkId({ type, sourceUrl })) invalid();
    return {
      ...(edition ? { bookEdition: edition } : {}),
      id: id(entry.id),
      type,
      duration,
      title: text(entry.title, true),
      alternateTitles: array(entry.alternateTitles).map((title) => text(title)),
      coverUri: text(entry.coverUri),
      summary: text(entry.summary),
      creator: text(entry.creator),
      creatorRole: text(entry.creatorRole),
      releaseYear: integer(entry.releaseYear, 9999),
      startDate,
      endDate,
      rating: integer(entry.rating, 5),
      sourceUrl,
      status: choice(entry.status, STATUSES),
      note: text(entry.note),
      updatedAt: date(entry.updatedAt),
    };
  });
  unique(entries.map((entry) => entry.id));
  const entryTypes = new Map(entries.map((entry) => [entry.id, entry.type]));

  const lists = array(root.lists).map((value) => {
    const list = object(value);
    const type = choice(list.type, MEDIA_TYPES);
    const entryIds = array(list.entryIds).map(id);
    unique(entryIds);
    if (entryIds.some((entryId) => entryTypes.get(entryId) !== type)) invalid();
    const name = text(list.name, true);
    if (name.includes("\0")) invalid();
    return {
      id: id(list.id),
      name,
      type,
      entryIds,
      createdAt: date(list.createdAt),
      description: text(list.description),
      accent: choice(list.accent, LIST_ACCENTS),
      icon: choice(list.icon, icons),
    };
  });
  unique(lists.map((list) => list.id));
  // Match SQLite's built-in NOCASE collation (ASCII only).
  unique(
    lists.map((list) =>
      list.name.replace(/[A-Z]/g, (letter) => letter.toLowerCase()),
    ),
  );

  const journals = array(root.journals).map((value) => {
    const journal = object(value);
    const mediaId = id(journal.mediaId);
    if (!entryTypes.has(mediaId)) invalid();
    return {
      id: id(journal.id),
      mediaId,
      body: text(journal.body, true),
      createdAt: date(journal.createdAt),
    };
  });
  unique(journals.map((journal) => journal.id));
  const plans = (version >= 4 ? array(root.plans) : []).map((value) => {
    const plan = object(value);
    const mediaId = id(plan.mediaId);
    const rangeId =
      version >= 6 && plan.rangeId != null ? id(plan.rangeId) : null;
    const day = text(plan.day);
    const label = text(plan.label);
    const time = version >= 5 ? plan.time : null;
    const reminder = version >= 5 ? plan.reminder : false;
    if (
      !entryTypes.has(mediaId) ||
      !isCalendarDate(day) ||
      (time !== null && !isCalendarTime(time)) ||
      typeof reminder !== "boolean" ||
      (reminder && !time) ||
      label.length > MAX_PLAN_LABEL_LENGTH
    )
      invalid();
    return { id: id(plan.id), mediaId, rangeId, day, label, time, reminder };
  });
  unique(plans.map((plan) => plan.id));
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const activities =
    version < 6
      ? entries.flatMap(initialActivity)
      : array(root.activities).map((value) => {
          const row = object(value);
          const mediaId = id(row.mediaId);
          const entry = byId.get(mediaId);
          const state = choice(row.state, ACTIVITY_STATES);
          const startDate = row.startDate === null ? null : text(row.startDate);
          const endDate = row.endDate === null ? null : text(row.endDate);
          const current = row.current;
          if (
            !entry ||
            typeof current !== "boolean" ||
            entryDateError(startDate, endDate) ||
            (!current && state === "Ongoing") ||
            (current &&
              (state !== activityState(entry.status) ||
                startDate !== entry.startDate ||
                endDate !== entry.endDate))
          )
            invalid();
          return {
            id: id(row.id),
            mediaId,
            state,
            current,
            startDate,
            endDate,
            createdAt: date(row.createdAt),
          };
        });
  unique(activities.map((a) => a.id));
  const currentIds = activities.filter((a) => a.current).map((a) => a.mediaId);
  unique(currentIds);
  const current = new Set(currentIds);
  for (const entry of entries) {
    if (
      entry.status !== "Planned" &&
      (entry.startDate || entry.endDate) &&
      !current.has(entry.id)
    )
      invalid();
  }
  const goals = (version < 6 ? [] : array(root.goals)).map((value) => {
    const row = object(value);
    const includeRepeats = row.includeRepeats;
    const target = integer(row.target, Number.MAX_SAFE_INTEGER);
    if (typeof includeRepeats !== "boolean" || target === null) invalid();
    const goal = {
      id: id(row.id),
      mediaType: choice(row.mediaType, MEDIA_TYPES),
      startDate: text(row.startDate),
      endDate: text(row.endDate),
      target,
      includeRepeats,
      period: choice(row.period, GOAL_PERIODS),
    };
    if (!validGoal(goal)) invalid();
    return goal;
  });
  unique(goals.map((g) => g.id));
  return {
    format: "rocket-backup",
    version: BACKUP_VERSION,
    exportedAt,
    entries,
    lists,
    journals,
    plans: plans.sort(comparePlans),
    activities,
    goals,
  };
}

export function parseBackup(json: string): LibraryBackup {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    invalid();
  }
  return validateBackup(value);
}

export function snapshotCounts(backup: LibraryBackup) {
  return {
    titles: backup.entries.length,
    lists: backup.lists.length,
    journals: backup.journals.length,
    plans: backup.plans.length,
    activities: backup.activities.length,
    goals: backup.goals.length,
    ratings: backup.entries.filter((entry) => entry.rating !== null).length,
  };
}

export function restoredLibrary(backup: LibraryBackup) {
  const memberships = new Map<string, string[]>();
  for (const list of backup.lists) {
    for (const id of list.entryIds) {
      const ids = memberships.get(id);
      if (ids) ids.push(list.id);
      else memberships.set(id, [list.id]);
    }
  }
  return {
    entries: backup.entries
      .map((entry) => ({ ...entry, listIds: memberships.get(entry.id) ?? [] }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    lists: backup.lists
      .map(({ entryIds, ...list }) => list)
      .sort((a, b) => a.name.localeCompare(b.name)),
    order: Object.fromEntries(
      backup.lists.map((list) => [list.id, list.entryIds]),
    ),
  };
}
