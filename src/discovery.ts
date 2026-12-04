import { catalogAdapters, tenrai } from "./providers/registry";
import {
  ANIME_SEASONS,
  readSeasonArchive,
  type SeasonSelection,
} from "./providers/tenrai";
import {
  readDiscoveryCache,
  writeDiscoveryCache,
} from "./repositories/discoveryCache";

export type DiscoveryResponse<T> = {
  data: T;
  fetchedAt: number;
  cached: boolean;
};

async function loadDiscovery<T>(
  path: string,
  parse: (response: Record<string, unknown>) => T,
  signal: AbortSignal,
): Promise<DiscoveryResponse<T>> {
  try {
    const response = await tenrai.request(path, signal);
    if (signal.aborted) throw new Error("Discovery request cancelled.");
    const data = parse(response);
    const fetchedAt = Date.now();
    await writeDiscoveryCache(path, response, fetchedAt).catch(() => undefined);
    return { data, fetchedAt, cached: false };
  } catch (error) {
    if (signal.aborted) throw error;
    const cached = await readDiscoveryCache(path).catch(() => null);
    if (!cached) throw error;
    return {
      data: parse(cached.response),
      fetchedAt: cached.fetchedAt,
      cached: true,
    };
  }
}

export function getSeasonLineup(
  selection: SeasonSelection | null,
  page: number,
  signal: AbortSignal,
) {
  const path = selection
    ? `seasons/${selection.year}/${selection.season}`
    : "seasons/now";
  return loadTitlePage(path, "tenrai-anime", page, signal);
}

export type MangaChart = "top" | "bypopularity" | "publishing";

export function getTopManga(
  page: number,
  signal: AbortSignal,
  chart: MangaChart = "top",
) {
  return loadTitlePage("top/manga", "tenrai-manga", page, signal, chart);
}

function loadTitlePage(
  path: string,
  adapter: "tenrai-anime" | "tenrai-manga",
  page: number,
  signal: AbortSignal,
  chart?: MangaChart,
) {
  const params = new URLSearchParams({
    sfw: "true",
    page: String(page),
    limit: "24",
  });
  if (adapter === "tenrai-manga")
    params.set("type_exclude", "novel,lightnovel");
  if (chart && chart !== "top") params.set("filter", chart);
  return loadDiscovery(
    `${path}?${params}`,
    (response) => catalogAdapters[adapter].readDiscoveryPage(response, page),
    signal,
  );
}

export function getSeasonArchive(signal: AbortSignal) {
  return loadDiscovery("seasons", readSeasonArchive, signal);
}

export function currentAnimeSeason(timestamp = Date.now()): SeasonSelection {
  const japan = new Date(timestamp + 9 * 60 * 60 * 1000);
  return {
    year: japan.getUTCFullYear(),
    season: ANIME_SEASONS[Math.floor(japan.getUTCMonth() / 3)],
  };
}

export function nearbyAnimeSeasons({
  year,
  season,
}: SeasonSelection): SeasonSelection[] {
  // Keep the previous season, the current one, and the next two.
  const currentIndex = ANIME_SEASONS.indexOf(season);
  return ANIME_SEASONS.map((choice, index) => {
    if (index < currentIndex - 1) return { year: year + 1, season: choice };
    if (index > currentIndex + 2) return { year: year - 1, season: choice };
    return { year, season: choice };
  });
}
