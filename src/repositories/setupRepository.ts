import { getDatabase } from "../database";

export type SetupStep = "welcome" | "preferences" | "title";

export const setupRepository = {
  async load() {
    const db = await getDatabase();
    const pending = await db.getFirstAsync<{ step: SetupStep }>(
      "SELECT step FROM pending_setup WHERE id = 1",
    );
    return pending?.step ?? null;
  },

  async save(step: SetupStep | null) {
    const db = await getDatabase();
    if (step === null) {
      await db.runAsync("DELETE FROM pending_setup");
    } else {
      await db.runAsync("UPDATE pending_setup SET step = ? WHERE id = 1", step);
    }
  },
};
