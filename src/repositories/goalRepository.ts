import type { SQLiteDatabase } from "expo-sqlite";
import { getDatabase } from "../database";
import { validGoal } from "../goals";
import type { Goal } from "../model";
import { makeId } from "./makeId";

export type GoalDraft = Omit<Goal, "id"> & { id?: string };

export async function readGoals(db: SQLiteDatabase): Promise<Goal[]> {
  const rows = await db.getAllAsync<
    Omit<Goal, "includeRepeats"> & { includeRepeats: number }
  >(`
    SELECT id, media_type AS mediaType, target, period, start_date AS startDate,
      end_date AS endDate, include_repeats AS includeRepeats FROM goals ORDER BY rowid`);
  return rows.map((row) => ({ ...row, includeRepeats: !!row.includeRepeats }));
}

export async function insertGoal(db: SQLiteDatabase, goal: Goal) {
  if (!validGoal(goal)) throw new Error("Invalid goal.");
  await db.runAsync(
    `INSERT INTO goals
    (id, media_type, target, period, start_date, end_date, include_repeats)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET media_type=excluded.media_type, target=excluded.target,
    period=excluded.period, start_date=excluded.start_date, end_date=excluded.end_date,
    include_repeats=excluded.include_repeats`,
    goal.id,
    goal.mediaType,
    goal.target,
    goal.period,
    goal.startDate,
    goal.endDate,
    Number(goal.includeRepeats),
  );
}

export const goalRepository = {
  list: async () => readGoals(await getDatabase()),
  async save(draft: GoalDraft) {
    const goal = { ...draft, id: draft.id ?? makeId() };
    await insertGoal(await getDatabase(), goal);
    return goal;
  },
  async remove(id: string) {
    const db = await getDatabase();
    await db.runAsync("DELETE FROM goals WHERE id=?", id);
  },
};
