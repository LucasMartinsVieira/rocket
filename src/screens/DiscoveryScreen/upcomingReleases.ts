import { type GameRelease, gameReleaseCutoff } from "../../providers/igdb";

export function groupUpcomingReleases<
  T extends { release?: GameRelease | null },
>(titles: T[], cutoff = gameReleaseCutoff()) {
  const today = new Date(cutoff * 1000);
  const currentMonth = today.getUTCFullYear() * 12 + today.getUTCMonth();
  const groups = new Map<number, { title: string; entries: T[] }>();
  for (const title of titles) {
    const release = title.release;
    if (!release || release.timestamp <= cutoff) continue;
    const date = new Date(release.timestamp * 1000);
    const month = date.getUTCFullYear() * 12 + date.getUTCMonth();
    const soon =
      release.precision === "day" && release.timestamp - cutoff <= 7 * 86400;
    let key = month;
    let label = date.toLocaleDateString(undefined, {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
    if (release.precision === "window") {
      key = Number.MAX_SAFE_INTEGER;
      label = "Release windows";
    } else if (soon) {
      key = 0;
      label = "Next 7 days";
    } else if (month === currentMonth) {
      key = 1;
      label = "Later this month";
    }
    const group = groups.get(key) ?? { title: label, entries: [] };
    group.entries.push(title);
    groups.set(key, group);
  }
  return Array.from(groups)
    .sort(([left], [right]) => left - right)
    .map(([, group]) => group);
}
