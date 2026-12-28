import Storage from "expo-sqlite/kv-store";
import {
  DEFAULT_LIBRARY_SORT,
  LIBRARY_SORTS,
  type LibrarySort,
} from "../library";

const sortKey = "library.sort";
let pending = Promise.resolve();

export const libraryPreferences = {
  async loadSort() {
    const saved = await Storage.getItem(sortKey);
    return LIBRARY_SORTS.find((sort) => sort === saved) ?? DEFAULT_LIBRARY_SORT;
  },
  saveSort(sort: LibrarySort) {
    // Preserve the final selection even if several changes arrive during a write.
    const write = pending.then(() => Storage.setItem(sortKey, sort));
    pending = write.catch(() => undefined);
    return write;
  },
};
