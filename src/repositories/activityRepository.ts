import type { SQLiteDatabase } from "expo-sqlite";
import { activityState, type StatusChange } from "../activity";
import { getDatabase } from "../database";
import { entryDateError, type MediaActivity } from "../model";
import { makeId } from "./makeId";

const columns = `SELECT id, media_id AS mediaId, state, start_date AS startDate,
  end_date AS endDate, current, created_at AS createdAt FROM media_activities`;
type Row = Omit<MediaActivity, "current"> & { current: number };

export async function readActivities(
  db: SQLiteDatabase,
  mediaId?: string,
): Promise<MediaActivity[]> {
  const rows = await db.getAllAsync<Row>(
    `${columns}${mediaId === undefined ? "" : " WHERE media_id = ?"} ORDER BY created_at DESC, id`,
    ...(mediaId === undefined ? [] : [mediaId]),
  );
  return rows.map((row) => ({ ...row, current: !!row.current }));
}

export async function insertActivity(db: SQLiteDatabase, a: MediaActivity) {
  await db.runAsync(
    `INSERT INTO media_activities
    (id, media_id, state, start_date, end_date, current, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`,
    a.id,
    a.mediaId,
    a.state,
    a.startDate,
    a.endDate,
    Number(a.current),
    a.createdAt,
  );
}

// Called inside the entry write transaction. Only a confirmed correction can
// reopen a completion; every revisit gets its own identity.
export async function recordChange(
  db: SQLiteDatabase,
  mediaId: string,
  change: StatusChange,
  reopen: boolean,
) {
  const current = await db.getFirstAsync<Row>(
    `${columns} WHERE media_id=? AND current=1`,
    mediaId,
  );
  const state = activityState(change.status);
  if (
    current &&
    (!state ||
      (current.state === "Completed" && state !== "Completed" && !reopen) ||
      (current.state === "Abandoned" && change.status === "Revisiting"))
  ) {
    await db.runAsync(
      `UPDATE media_activities SET current=0,
      state=CASE WHEN state='Ongoing' THEN 'Abandoned' ELSE state END WHERE id=?`,
      current.id,
    );
  } else if (current && state) {
    await db.runAsync(
      "UPDATE media_activities SET state=?, start_date=?, end_date=? WHERE id=?",
      state,
      change.startDate,
      change.endDate,
      current.id,
    );
    return;
  }
  if (state)
    await insertActivity(db, {
      id: makeId(),
      mediaId,
      state,
      current: true,
      createdAt: new Date().toISOString(),
      startDate: change.startDate,
      endDate: change.endDate,
    });
}

export type ActivityEdit = Pick<
  MediaActivity,
  "mediaId" | "startDate" | "endDate"
> & { id?: string };

async function editActivity(edit: ActivityEdit, remove = false) {
  const db = await getDatabase();
  const error = entryDateError(edit.startDate, edit.endDate);
  if (error) throw new Error(error);
  const updatedAt = new Date().toISOString();
  let activity: MediaActivity = {
    ...edit,
    id: edit.id ?? makeId(),
    current: false,
    state: "Completed",
    createdAt: updatedAt,
  };
  await db.withTransactionAsync(async () => {
    if (!edit.id) {
      if (remove) throw new Error("Choose an activity to remove.");
      await insertActivity(db, activity);
      return;
    }
    const row = await db.getFirstAsync<Row>(
      `${columns} WHERE id=? AND media_id=?`,
      edit.id,
      edit.mediaId,
    );
    if (!row) throw new Error("Activity no longer exists.");
    activity = {
      ...row,
      current: !!row.current,
      startDate: edit.startDate,
      endDate: edit.endDate,
    };
    if (remove)
      await db.runAsync("DELETE FROM media_activities WHERE id=?", edit.id);
    else
      await db.runAsync(
        "UPDATE media_activities SET start_date=?, end_date=? WHERE id=?",
        edit.startDate,
        edit.endDate,
        edit.id,
      );
    // The existing title form mirrors only the current record.
    if (row.current)
      await db.runAsync(
        "UPDATE media_entries SET start_date=?, end_date=?, updated_at=? WHERE id=?",
        remove ? null : edit.startDate,
        remove ? null : edit.endDate,
        updatedAt,
        edit.mediaId,
      );
  });
  return { activity, updatedAt };
}

export const activityRepository = {
  list: async () => readActivities(await getDatabase()),
  save: editActivity,
};
