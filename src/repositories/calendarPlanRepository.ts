import { getDatabase } from "../database";
import {
  type CalendarPlan,
  isCalendarDate,
  MAX_PLAN_LABEL_LENGTH,
} from "../model";
import { makeId } from "./makeId";

export const calendarPlanRepository = {
  async list(): Promise<CalendarPlan[]> {
    const db = await getDatabase();
    return db.getAllAsync<CalendarPlan>(
      "SELECT id, media_id AS mediaId, day, label FROM calendar_plans ORDER BY day, id",
    );
  },

  async save(
    input: Omit<CalendarPlan, "id"> & { id?: string },
  ): Promise<CalendarPlan> {
    const { mediaId, day } = input;
    const label = input.label.trim();
    if (!isCalendarDate(day) || label.length > MAX_PLAN_LABEL_LENGTH) {
      throw new Error("Invalid calendar plan.");
    }

    const db = await getDatabase();
    const id = input.id ?? makeId();
    if (input.id) {
      const result = await db.runAsync(
        "UPDATE calendar_plans SET day = ?, label = ? WHERE id = ? AND media_id = ?",
        day,
        label,
        id,
        mediaId,
      );
      if (!result.changes) throw new Error("Calendar plan no longer exists.");
    } else {
      await db.runAsync(
        "INSERT INTO calendar_plans (id, media_id, day, label) VALUES (?, ?, ?, ?)",
        id,
        mediaId,
        day,
        label,
      );
    }
    return { id, mediaId, day, label };
  },

  async remove(id: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync("DELETE FROM calendar_plans WHERE id = ?", id);
  },
};
