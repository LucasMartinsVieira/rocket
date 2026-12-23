import Storage from "expo-sqlite/kv-store";
import { type AppRelease, isStableVersion } from "../appUpdates";

const checkKey = "updates.lastCheck";
const dismissedKey = "updates.dismissedVersion";
const dismissedPrefix = `${dismissedKey}.`;
const MAX_DATE_TIMESTAMP = 8.64e15; // Maximum epoch milliseconds accepted by JavaScript Date.

type StoredCheck = {
  attemptedAt: number;
  lastCheckedAt: number | null;
  release: AppRelease | null;
};

function readCheck(raw: string | null): StoredCheck | null {
  if (!raw) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== "object" || !("release" in data)) return null;
    const { release } = data;
    // Earlier records used checkedAt for both failed and successful attempts.
    // Only a cached release proves that an older check succeeded.
    const legacyTime = "checkedAt" in data ? data.checkedAt : null;
    const attemptedAt = "attemptedAt" in data ? data.attemptedAt : legacyTime;
    if (typeof attemptedAt !== "number" || !Number.isSafeInteger(attemptedAt))
      return null;
    const successfulAt =
      "lastCheckedAt" in data
        ? data.lastCheckedAt
        : release
          ? legacyTime
          : null;
    const lastCheckedAt =
      typeof successfulAt === "number" &&
      Number.isSafeInteger(successfulAt) &&
      successfulAt > 0 &&
      successfulAt <= MAX_DATE_TIMESTAMP
        ? successfulAt
        : null;
    if (release === null) return { attemptedAt, lastCheckedAt, release: null };
    if (
      typeof release === "object" &&
      "version" in release &&
      isStableVersion(release.version) &&
      "notes" in release &&
      typeof release.notes === "string"
    ) {
      return {
        attemptedAt,
        lastCheckedAt,
        release: { version: release.version, notes: release.notes },
      };
    }
  } catch {
    // An unreadable cache should allow a fresh check.
  }
  return null;
}

export const updateRepository = {
  async load() {
    const [raw, legacyDismissal, keys] = await Promise.all([
      Storage.getItem(checkKey),
      Storage.getItem(dismissedKey),
      Storage.getAllKeys(),
    ]);
    const dismissed = new Set(
      keys
        .filter((key) => key.startsWith(dismissedPrefix))
        .map((key) => key.slice(dismissedPrefix.length))
        .filter(isStableVersion),
    );
    if (isStableVersion(legacyDismissal)) dismissed.add(legacyDismissal);
    return { check: readCheck(raw), dismissed };
  },

  saveCheck(check: StoredCheck) {
    return Storage.setItem(checkKey, JSON.stringify(check));
  },

  dismiss(version: string) {
    return Storage.setItem(`${dismissedPrefix}${version}`, "1");
  },
};
