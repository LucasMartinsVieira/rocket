import Storage from "expo-sqlite/kv-store";
import { type AppearancePreference, parseAppearance } from "../appearance";

const preferenceKey = "appearance.theme";

export const appearanceRepository = {
  async load() {
    return parseAppearance(await Storage.getItem(preferenceKey));
  },

  save(preference: AppearancePreference) {
    return Storage.setItem(preferenceKey, preference);
  },
};
