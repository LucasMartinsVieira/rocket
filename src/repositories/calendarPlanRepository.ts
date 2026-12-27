import type { SQLiteDatabase } from "expo-sqlite";
import { getDatabase } from "../database";
import {
  type CalendarPlan,
  comparePlans,
  isCalendarDate,
  isCalendarTime,
  MAX_PLAN_LABEL_LENGTH,
  type PlanDraft,
  planRangeDays,
  planTimestamp,
} from "../model";
import { makeId } from "./makeId";

export async function readPlans(db: SQLiteDatabase): Promise<CalendarPlan[]> {
  const rows = await db.getAllAsync<
    Omit<CalendarPlan, "reminder"> & { reminder: number }
  >(
    "SELECT id, media_id AS mediaId, range_id AS rangeId, day, label, time, reminder FROM calendar_plans",
  );
  return rows
    .map((row) => ({ ...row, reminder: row.reminder === 1 }))
    .sort(comparePlans);
}

export async function insertPlan(db: SQLiteDatabase, plan: CalendarPlan) {
  await db.runAsync(
    "INSERT INTO calendar_plans (id, media_id, range_id, day, label, time, reminder) VALUES (?, ?, ?, ?, ?, ?, ?)",
    plan.id,
    plan.mediaId,
    plan.rangeId,
    plan.day,
    plan.label,
    plan.time,
    Number(plan.reminder),
  );
}

function validatedPlan(input: PlanDraft) {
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

  return { mediaId, day, label, time, reminder };
}

export const calendarPlanRepository = {
  async list() {
    return readPlans(await getDatabase());
  },

  async save(input: PlanDraft): Promise<CalendarPlan> {
    const plan: CalendarPlan = {
      ...validatedPlan(input),
      id: input.id ?? makeId(),
      rangeId: null,
    };
    const { id, mediaId, day, label, time, reminder } = plan;
    const db = await getDatabase();
    if (input.id) {
      // Moving a session to another day takes it out of the original range.
      const result = await db.getFirstAsync<{ rangeId: string | null }>(
        `UPDATE calendar_plans SET range_id = CASE WHEN day = ? THEN range_id END,
         day = ?, label = ?, time = ?, reminder = ? WHERE id = ? AND media_id = ?
         RETURNING range_id AS rangeId`,
        day,
        day,
        label,
        time,
        Number(reminder),
        id,
        mediaId,
      );
      if (!result) throw new Error("Calendar plan no longer exists.");
      plan.rangeId = result.rangeId;
    } else {
      await insertPlan(db, plan);
    }
    return plan;
  },

  async saveRange(input: PlanDraft, through: string): Promise<CalendarPlan[]> {
    const template = validatedPlan(input);
    const days = planRangeDays(template.day, through);
    if (input.id || !days.length) throw new Error("Invalid calendar range.");
    const db = await getDatabase();
    const saved: CalendarPlan[] = [];
    await db.withTransactionAsync(async () => {
      const rows = await db.getAllAsync<{ day: string }>(
        "SELECT DISTINCT day FROM calendar_plans WHERE media_id = ? AND day BETWEEN ? AND ?",
        template.mediaId,
        template.day,
        through,
      );
      const existing = new Set(rows.map((row) => row.day));
      const now = Date.now();
      const rangeId = makeId();
      for (const day of days) {
        if (existing.has(day)) continue;
        const plan = {
          ...template,
          id: makeId(),
          rangeId,
          day,
          reminder:
            template.reminder &&
            template.time !== null &&
            planTimestamp(day, template.time) > now,
        };
        await insertPlan(db, plan);
        saved.push(plan);
      }
    });
    return saved;
  },

  async remove(plans: CalendarPlan[]): Promise<void> {
    if (
      !plans.length ||
      plans.some(
        (item) =>
          item.mediaId !== plans[0].mediaId ||
          item.rangeId !== plans[0].rangeId,
      )
    ) {
      throw new Error("Invalid plan selection.");
    }
    const db = await getDatabase();
    await db.withExclusiveTransactionAsync(async (txn) => {
      // Match the reviewed rows exactly. A stale selection rolls back in full.
      for (const plan of plans) {
        const result = await txn.runAsync(
          `DELETE FROM calendar_plans WHERE id = ? AND media_id = ? AND range_id IS ?
           AND day = ? AND label = ? AND time IS ? AND reminder = ?`,
          plan.id,
          plan.mediaId,
          plan.rangeId,
          plan.day,
          plan.label,
          plan.time,
          Number(plan.reminder),
        );
        if (!result.changes) throw new Error("Calendar plan has changed.");
      }
    });
  },
};
