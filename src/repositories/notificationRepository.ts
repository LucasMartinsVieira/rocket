import Storage from "expo-sqlite/kv-store";
import { isCalendarTime } from "../model";

export type DailySummary = { enabled: boolean; time: string };
const key = "calendar.dailySummary";

export const notificationRepository = {
  async load(): Promise<DailySummary> {
    const value = await Storage.getItem(key);
    if (value === null) return { enabled: false, time: "09:00" };
    const summary = JSON.parse(value);
    if (
      typeof summary?.enabled !== "boolean" ||
      !isCalendarTime(summary.time)
    ) {
      throw new Error("Invalid daily summary settings.");
    }
    return { enabled: summary.enabled, time: summary.time };
  },
  save(summary: DailySummary) {
    return Storage.setItem(key, JSON.stringify(summary));
  },
};
