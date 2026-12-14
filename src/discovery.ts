import { type GameChart, gameReleaseCutoff } from "./providers/igdb";
import type { MdblistMediaKind } from "./providers/mdblist";
import { catalogAdapters, tenrai } from "./providers/registry";
import {
  ANIME_SEASONS,
  readSeasonArchive,
  type SeasonSelection,
} from "./providers/tenrai";
import {
  readDiscoveryCache,
  weeklyChartMaxAge,
  writeDiscoveryCache,
} from "./repositories/discoveryCache";

export type DiscoveryResponse<T> = {
  data: T;
  fetchedAt: number;
  cached: boolean;
};

export async function loadDiscovery<T>(
  path: string,
  parse: (response: Record<string, unknown>) => T,
  signal: AbortSignal,
  request = (signal: AbortSignal) => tenrai.request(path, signal),
  {
    freshFor = 0,
    expiresAfter = Infinity,
    canReuse = () => true,
  }: {
    freshFor?: number;
    expiresAfter?: number;
    canReuse?: (response: Record<string, unknown>) => boolean;
  } = {},
): Promise<DiscoveryResponse<T>> {
  const expired = (fetchedAt: number) => Date.now() - fetchedAt >= expiresAfter;
  const readCached = async () => {
    const cached = await readDiscoveryCache(path).catch(() => null);
    if (!cached || expired(cached.fetchedAt)) return null;
    try {
      return {
        data: parse(cached.response),
        fetchedAt: cached.fetchedAt,
        reusable: canReuse(cached.response),
      };
    } catch {
      return null;
    }
  };
  const fresh = freshFor > 0 ? await readCached() : null;
  if (signal.aborted) throw new Error("Discovery request cancelled.");
  if (fresh?.reusable && Date.now() - fresh.fetchedAt < freshFor)
    return { data: fresh.data, fetchedAt: fresh.fetchedAt, cached: false };
  try {
    const response = await request(signal);
    if (signal.aborted) throw new Error("Discovery request cancelled.");
    const data = parse(response);
    const fetchedAt = Date.now();
    await writeDiscoveryCache(path, response, fetchedAt).catch(() => undefined);
    return { data, fetchedAt, cached: false };
  } catch (error) {
    if (signal.aborted) throw error;
    const cached = fresh ?? (await readCached());
    if (signal.aborted || !cached || expired(cached.fetchedAt)) throw error;
    return { data: cached.data, fetchedAt: cached.fetchedAt, cached: true };
  }
}

export function getMostWatched(
  kind: MdblistMediaKind,
  signal: AbortSignal,
  cursor?: string,
) {
  const mdblist = catalogAdapters[`mdblist-${kind}`];
  return loadDiscovery(
    `mdblist/most-watched-week/${kind}/${cursor ? `cursor/${encodeURIComponent(cursor)}` : "first"}`,
    (response) => mdblist.readWeeklyPage(response, cursor),
    signal,
    (requestSignal) => mdblist.weeklyPage(requestSignal, cursor),
    { freshFor: 30 * 60 * 1000, expiresAfter: weeklyChartMaxAge },
  );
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

export function getPopularGames(
  page: number,
  signal: AbortSignal,
  chart: GameChart = "visits",
) {
  const igdb = catalogAdapters.igdb;
  const releaseCutoff = chart === "upcoming" ? gameReleaseCutoff() : undefined;
  return loadDiscovery(
    `igdb/${chart}/${page}`,
    (response) => igdb.readPopularPage(response, releaseCutoff),
    signal,
    (requestSignal) =>
      igdb.popularPage(page, requestSignal, chart, releaseCutoff),
    {
      freshFor: 30 * 60 * 1000,
      canReuse: (response) => response.includesRatings === true,
    },
  );
}

export function getTrendingBooks(page: number, signal: AbortSignal) {
  const { books } = catalogAdapters;
  return loadDiscovery(
    `openlibrary/trending/${page}`,
    (response) => books.readTrendingPage(response, page),
    signal,
    (requestSignal) => books.trendingPage(page, requestSignal),
  );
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
