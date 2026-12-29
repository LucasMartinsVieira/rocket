import Storage from "expo-sqlite/kv-store";
import { LIBRARY_SORTS, LIST_SORTS } from "../library";

function sortPreference<T extends string>(
  sortKey: string,
  options: readonly [T, ...T[]],
) {
  let pending = Promise.resolve();

  return {
    async loadSort() {
      const saved = await Storage.getItem(sortKey);
      return options.find((sort) => sort === saved) ?? options[0];
    },
    saveSort(sort: T) {
      // Preserve the final selection even if several changes arrive during a write.
      const write = pending.then(() => Storage.setItem(sortKey, sort));
      pending = write.catch(() => undefined);
      return write;
    },
  };
}

export const libraryPreferences = sortPreference("library.sort", LIBRARY_SORTS);
export const listPreferences = sortPreference("lists.sort", LIST_SORTS);
