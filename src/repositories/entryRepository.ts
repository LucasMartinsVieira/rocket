import {
  type ActivityDates,
  datesForStatus,
  type StatusChange,
} from "../activity";
import { getDatabase } from "../database";
import {
  type EntryDraft,
  entryDateError,
  type MediaActivity,
  type MediaEntry,
  type MediaStatus,
} from "../model";
import {
  insertActivity,
  readActivities,
  recordChange,
} from "./activityRepository";
import { type EntryRow, toEntry } from "./entryRow";
import { makeId } from "./makeId";
import {
  appendMembership,
  assertListType,
  removeMembership,
} from "./memberships";

async function getEntries(): Promise<MediaEntry[]> {
  const db = await getDatabase();
  const [rows, links] = await Promise.all([
    db.getAllAsync<EntryRow>(
      "SELECT * FROM media_entries ORDER BY updated_at DESC",
    ),
    db.getAllAsync<{ media_id: string; list_id: string }>(
      "SELECT media_id, list_id FROM entry_lists",
    ),
  ]);
  const listMap = new Map<string, string[]>();
  for (const link of links) {
    listMap.set(link.media_id, [
      ...(listMap.get(link.media_id) ?? []),
      link.list_id,
    ]);
  }
  return rows.map((row) => toEntry(row, listMap.get(row.id) ?? []));
}

const currentDates =
  "SELECT status, start_date AS startDate, end_date AS endDate FROM media_entries WHERE id=?";

async function saveEntry(draft: EntryDraft, reopen = false): Promise<string> {
  const dateError = entryDateError(draft.startDate, draft.endDate);
  if (dateError) throw new Error(dateError);
  const past = draft.pastCompletions ?? [];
  for (const { startDate, endDate } of past) {
    const error = entryDateError(startDate, endDate);
    if (error) throw new Error(error);
  }
  if (
    draft.rating !== null &&
    (!Number.isInteger(draft.rating) || draft.rating < 1 || draft.rating > 5)
  )
    throw new Error("Rating must be 1–5 stars or unset.");
  if (
    draft.duration !== null &&
    (!Number.isSafeInteger(draft.duration) || draft.duration <= 0)
  )
    throw new Error("Duration must be a positive whole number or unset.");
  const db = await getDatabase();
  const id = draft.id ?? makeId();
  const updatedAt = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    const previous = await db.getFirstAsync<StatusChange>(currentDates, id);
    if (previous && past.length)
      throw new Error(
        "Past completions can only be imported with a new title.",
      );
    for (const listId of draft.listIds) {
      await assertListType(db, listId, draft.type);
    }
    const existingLinks = await db.getAllAsync<{ list_id: string }>(
      "SELECT list_id FROM entry_lists WHERE media_id = ?",
      id,
    );
    const existingListIds = new Set(existingLinks.map((link) => link.list_id));
    const requestedListIds = new Set(draft.listIds);
    // Remove deselected memberships before changing type; keep retained order intact.
    for (const listId of existingListIds) {
      if (!requestedListIds.has(listId)) {
        await removeMembership(db, id, listId);
      }
    }
    await db.runAsync(
      `INSERT INTO media_entries
       (id, type, title, alternate_titles, cover_uri, summary, creator, creator_role, release_year, status, note, updated_at, rating, duration, source_url, start_date, end_date, book_edition)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET type=excluded.type, title=excluded.title,
       alternate_titles=excluded.alternate_titles, cover_uri=excluded.cover_uri, summary=excluded.summary,
       creator=excluded.creator, creator_role=excluded.creator_role, release_year=excluded.release_year,
       status=excluded.status, note=excluded.note, updated_at=excluded.updated_at, rating=excluded.rating, duration=excluded.duration, source_url=excluded.source_url,
       start_date=excluded.start_date, end_date=excluded.end_date, book_edition=excluded.book_edition`,
      id,
      draft.type,
      draft.title.trim(),
      JSON.stringify(draft.alternateTitles),
      draft.coverUri.trim(),
      draft.summary.trim(),
      draft.creator.trim(),
      draft.creatorRole.trim(),
      draft.releaseYear,
      draft.status,
      draft.note.trim(),
      updatedAt,
      draft.rating,
      draft.type === "Game" ? null : draft.duration,
      draft.sourceUrl,
      draft.startDate,
      draft.endDate,
      draft.type === "Book" && draft.bookEdition
        ? JSON.stringify(draft.bookEdition)
        : null,
    );
    for (const { startDate, endDate } of past) {
      await insertActivity(db, {
        id: makeId(),
        mediaId: id,
        state: "Completed",
        current: false,
        startDate,
        endDate,
        createdAt: updatedAt,
      });
    }
    if (
      previous?.status !== draft.status ||
      previous.startDate !== draft.startDate ||
      previous.endDate !== draft.endDate
    ) {
      await recordChange(db, id, draft, reopen);
    }
    for (const listId of draft.listIds) {
      if (!existingListIds.has(listId)) {
        await appendMembership(db, id, listId);
      }
    }
  });
  return id;
}

async function setEntryNote(id: string, value: string) {
  const db = await getDatabase();
  const note = value.trim();
  const updatedAt = new Date().toISOString();
  const result = await db.runAsync(
    "UPDATE media_entries SET note = ?, updated_at = ? WHERE id = ?",
    note,
    updatedAt,
    id,
  );
  if (!result.changes) throw new Error("Title no longer exists.");
  return { note, updatedAt };
}

async function setEntryRating(id: string, rating: number | null) {
  if (
    rating !== null &&
    (!Number.isInteger(rating) || rating < 1 || rating > 5)
  )
    throw new Error("Invalid rating.");
  const db = await getDatabase();
  await db.runAsync(
    "UPDATE media_entries SET rating = ?, updated_at = ? WHERE id = ?",
    rating,
    new Date().toISOString(),
    id,
  );
}

async function setEntryStatus(
  id: string,
  status: MediaStatus,
  dates?: ActivityDates,
  reopen = false,
) {
  const db = await getDatabase();
  let result:
    | { change: StatusChange; updatedAt: string; activities: MediaActivity[] }
    | undefined;
  await db.withTransactionAsync(async () => {
    const previous = await db.getFirstAsync<StatusChange>(currentDates, id);
    if (!previous || previous.status === status) return;
    const { startDate, endDate } = dates ?? datesForStatus(previous, status);
    const error = entryDateError(startDate, endDate);
    if (error) throw new Error(error);
    const updatedAt = new Date().toISOString();
    await db.runAsync(
      "UPDATE media_entries SET status=?, start_date=?, end_date=?, updated_at=? WHERE id=?",
      status,
      startDate,
      endDate,
      updatedAt,
      id,
    );
    const change = { status, startDate, endDate };
    await recordChange(db, id, change, reopen);
    result = { change, updatedAt, activities: await readActivities(db, id) };
  });
  return result;
}

async function removeEntry(id: string) {
  const db = await getDatabase();
  await db.runAsync("DELETE FROM media_entries WHERE id = ?", id);
}

export const entryRepository = {
  list: getEntries,
  save: saveEntry,
  setNote: setEntryNote,
  setRating: setEntryRating,
  setStatus: setEntryStatus,
  remove: removeEntry,
};
