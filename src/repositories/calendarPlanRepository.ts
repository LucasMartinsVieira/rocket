import type { SQLiteDatabase } from "expo-sqlite";
import { getDatabase } from "../database";
import {
  type CalendarPlan,
  comparePlans,
  isCalendarDate,
  isCalendarTime,
  MAX_PLAN_LABEL_LENGTH,
} from "../model";
import { makeId } from "./makeId";

export async function readPlans(db: SQLiteDatabase): Promise<CalendarPlan[]> {
  const rows = await db.getAllAsync<
    Omit<CalendarPlan, "reminder"> & { reminder: number }
  >(
    "SELECT id, media_id AS mediaId, day, label, time, reminder FROM calendar_plans",
  );
  return rows
    .map((row) => ({ ...row, reminder: row.reminder === 1 }))
    .sort(comparePlans);
}

export async function insertPlan(db: SQLiteDatabase, plan: CalendarPlan) {
  await db.runAsync(
    "INSERT INTO calendar_plans (id, media_id, day, label, time, reminder) VALUES (?, ?, ?, ?, ?, ?)",
    plan.id,
    plan.mediaId,
    plan.day,
    plan.label,
    plan.time,
    Number(plan.reminder),
  );
}

export const calendarPlanRepository = {
  async list() {
    return readPlans(await getDatabase());
  },

  async save(
    input: Omit<CalendarPlan, "id"> & { id?: string },
  ): Promise<CalendarPlan> {
    const { mediaId, day, time = null, reminder = false } = input;
    const label = input.label.trim();
    if (
      !isCalendarDate(day) ||
      label.length > MAX_PLAN_LABEL_LENGTH ||
      (time !== null && !isCalendarTime(time)) ||
      typeof reminder !== "boolean" ||
      (reminder && !time)
    ) {
      throw new Error("Invalid calendar plan.");
    }

    const db = await getDatabase();
    const id = input.id ?? makeId();
    const plan = { id, mediaId, day, label, time, reminder };
    if (input.id) {
      const result = await db.runAsync(
        "UPDATE calendar_plans SET day = ?, label = ?, time = ?, reminder = ? WHERE id = ? AND media_id = ?",
        day,
        label,
        time,
        Number(reminder),
        id,
        mediaId,
      );
      if (!result.changes) throw new Error("Calendar plan no longer exists.");
    } else {
      await insertPlan(db, plan);
    }
    return plan;
  },

  async remove(id: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync("DELETE FROM calendar_plans WHERE id = ?", id);
  },
};
