import Storage from "expo-sqlite/kv-store";
import { DATE_PREFERENCES, type DatePreference } from "../activity";
import { GOAL_PERIODS, type GoalPeriod } from "../model";

const datesKey = "activity.datePreference";
const periodKey = "activity.goalPeriod";

export const activityPreferences = {
  async load() {
    const [dates, period] = await Promise.all([
      Storage.getItem(datesKey),
      Storage.getItem(periodKey),
    ]);
    return {
      dates: DATE_PREFERENCES.find((value) => value === dates) ?? "Ask me",
      period: GOAL_PERIODS.find((value) => value === period) ?? "Quarter",
    } as const;
  },
  saveDates: (value: DatePreference) => Storage.setItem(datesKey, value),
  savePeriod: (value: GoalPeriod) => Storage.setItem(periodKey, value),
};
