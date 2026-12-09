import type {
  CatalogAdapter,
  CatalogResult,
  CatalogScore,
  CatalogSearch,
  CatalogSearchPage,
} from "../catalog";

type Row = Record<string, unknown>;
export type MdblistMediaKind = "movie" | "show";
const weeklyPath = "lists/official/most-watched-week/items";
const imdbPattern = /^tt\d+$/;
const mdblistPattern = /^[a-z0-9]+$/;
const row = (value: unknown): Row =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Row)
    : {};
const text = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";
const positiveInteger = (value: unknown) =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? value
    : null;
const traktId = (data: Row) => {
  const ids = row(data.ids);
  return positiveInteger(ids.trakt ?? ids.traktid);
};
const posterUri = (data: Row) => {
  const poster = text(data.poster);
  return /^https:\/\/[^/\s]+\/\S+$/i.test(poster) ? poster : "";
};
const scoreSources = ["imdb", "tomatoes", "popcorn", "letterboxd"] as const;

function readCommunityScores(ratings: unknown): CatalogScore[] {
  if (!Array.isArray(ratings)) return [];
  const records = ratings.map(row);
  return scoreSources.flatMap<CatalogScore>((source) => {
    const rating = records.find((record) => record.source === source);
    if (source === "letterboxd") {
      // MDBList's normalized score is out of 100; Letterboxd displays stars out of 5.
      const score = rating?.score;
      return typeof score === "number" && score >= 10 && score <= 100
        ? [{ source, value: score / 20 }]
        : [];
    }
    const value = rating?.value;
    const min = source === "imdb" ? 1 : 0;
    const max = source === "imdb" ? 10 : 100;
    return typeof value === "number" && value >= min && value <= max
      ? [{ source, value }]
      : [];
  });
}

export class MdblistAdapter implements CatalogAdapter {
  readonly id: "mdblist-movie" | "mdblist-show";

  constructor(
    private readonly readKey: () => Promise<string | null>,
    private readonly kind: MdblistMediaKind,
  ) {
    this.id = `mdblist-${kind}`;
  }

  weeklyPage(signal: AbortSignal, cursor?: string) {
    return this.request(
      weeklyPath,
      {
        mediatype: this.kind,
        limit: "20",
        append_to_response: "poster,description",
        ...(cursor ? { cursor } : {}),
      },
      signal,
    );
  }

  readWeeklyPage(response: Row, cursor?: string) {
    const matches = response[this.kind === "movie" ? "movies" : "shows"];
    if (!Array.isArray(matches))
      throw new Error("MDBList returned an invalid weekly chart page.");
    const next = text(response.next_cursor);
    return {
      results: this.readResults(matches),
      nextPage: next && next !== cursor ? next : null,
    };
  }

  async search({
    query,
    cursor,
    signal,
  }: CatalogSearch): Promise<CatalogSearchPage> {
    if (cursor !== undefined) throw new Error("Invalid MDBList search cursor.");
    query = query.trim();
    if (!query) return { results: [], total: 0 };
    const imdbId = query.toLowerCase();
    if (imdbPattern.test(imdbId)) {
      const data = await this.request(
        `imdb/${this.kind}/${imdbId}/`,
        {},
        signal,
        true,
      );
      const result = this.normalize(data, imdbId);
      return { results: result ? [result] : [], total: result ? 1 : 0 };
    }
    const data = await this.request(
      `search/${this.kind}`,
      { query, limit: "20" },
      signal,
    );
    if (!Array.isArray(data.search))
      throw new Error("MDBList returned an invalid search response.");
    const matches = data.search.flatMap((value) => {
      const item = row(value);
      const result = this.normalize(item);
      return result ? [{ result, trakt: traktId(item) }] : [];
    });
    const missingIds = [
      ...new Set(
        matches.flatMap(({ result, trakt }) =>
          !result.coverUri && trakt !== null ? [trakt] : [],
        ),
      ),
    ];
    const posters = await this.searchPosters(missingIds, signal);
    const results = matches.map(({ result, trakt }) => ({
      ...result,
      coverUri:
        result.coverUri || (trakt === null ? "" : (posters.get(trakt) ?? "")),
    }));
    return { results, total: positiveInteger(data.total) ?? results.length };
  }

  private async searchPosters(ids: number[], signal?: AbortSignal) {
    const posters = new Map<number, string>();
    if (!ids.length) return posters;
    try {
      const response = await this.requestJson(
        `trakt/${this.kind}/`,
        {},
        signal,
        { ids },
      );
      if (Array.isArray(response)) {
        for (const match of response) {
          const item = row(match);
          const id = traktId(item);
          const poster = posterUri(item);
          if (id !== null && poster) posters.set(id, poster);
        }
      }
    } catch (error) {
      // Artwork is optional; opening a result still uses the regular preview.
      if (signal?.aborted) throw error;
    }
    return posters;
  }

  async details(result: CatalogResult, signal?: AbortSignal) {
    const prefix = `${this.id}:`;
    const id = result.id.slice(prefix.length);
    if (
      result.adapterId !== this.id ||
      !result.id.startsWith(prefix) ||
      !mdblistPattern.test(id)
    )
      throw new Error("Invalid MDBList title ID.");
    const provider = imdbPattern.test(id) ? "imdb" : "mdblist";
    const response = await this.request(
      `${provider}/${this.kind}/${id}/`,
      {},
      signal,
    );
    const details = this.normalize(response, result.imdbId);
    if (!details || (result.imdbId && details.imdbId !== result.imdbId))
      throw new Error("MDBList returned invalid title details.");
    return {
      ...details,
      id: result.id,
      communityScores: readCommunityScores(response.ratings),
      coverUri: details.coverUri || result.coverUri,
      summary: details.summary || result.summary,
      releaseYear: details.releaseYear ?? result.releaseYear,
    };
  }

  private readResults(matches: unknown[]) {
    return matches.flatMap((match) => {
      const result = this.normalize(row(match));
      return result ? [result] : [];
    });
  }

  private normalize(data: Row, knownImdbId?: string): CatalogResult | null {
    const title = text(data.title);
    const kind = text(data.mediatype) || text(data.type);
    if (
      !title ||
      (kind && kind !== this.kind) ||
      data.adult === true ||
      data.adult === 1
    )
      return null;
    const ids = row(data.ids);
    const imdb = text(ids.imdb) || text(ids.imdbid) || text(data.imdb_id);
    const imdbId = imdbPattern.test(imdb) ? imdb : knownImdbId;
    const code = text(ids.mdblist);
    const id = imdbId ?? (mdblistPattern.test(code) ? code : "");
    if (!id) return null;
    const movie = this.kind === "movie";
    return {
      id: `${this.id}:${id}`,
      adapterId: this.id,
      provider: "MDBList",
      sourceUrl: `https://mdblist.com/${this.kind}/${id}`,
      imdbId,
      type: movie ? "Movie" : "TV Show",
      title,
      coverUri: posterUri(data),
      releaseYear: positiveInteger(data.year ?? data.release_year),
      creator: text(movie ? data.director : data.creator),
      summary: text(data.description),
      duration: positiveInteger(movie ? data.runtime : data.number_of_seasons),
    };
  }

  private async request(
    path: string,
    params: Record<string, string>,
    signal?: AbortSignal,
    missingIsEmpty = false,
  ): Promise<Row> {
    const data = await this.requestJson(
      path,
      params,
      signal,
      undefined,
      missingIsEmpty,
    );
    if (row(data) !== data)
      throw new Error("MDBList returned an invalid response.");
    return data as Row;
  }

  private async requestJson(
    path: string,
    params: Record<string, string>,
    signal?: AbortSignal,
    batch?: { ids: number[] },
    missingIsEmpty = false,
  ): Promise<unknown> {
    if (signal?.aborted) throw new Error("Lookup cancelled.");
    const key = (await this.readKey())?.trim();
    if (signal?.aborted) throw new Error("Lookup cancelled.");
    if (!key)
      throw new Error(
        "Save your MDBList API key in Settings → Provider Integrations first.",
      );
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort, { once: true });
    const timeout = setTimeout(abort, batch ? 4000 : 15000);
    try {
      const query = new URLSearchParams({ ...params, apikey: key });
      const response = await fetch(`https://api.mdblist.com/${path}?${query}`, {
        headers: batch
          ? { Accept: "application/json", "Content-Type": "application/json" }
          : { Accept: "application/json" },
        method: batch ? "POST" : "GET",
        body: batch ? JSON.stringify(batch) : undefined,
        signal: controller.signal,
      });
      if (signal?.aborted) throw new Error("Lookup cancelled.");
      if (response.status === 401 || response.status === 403)
        throw new Error(
          "MDBList denied access. Check your API key in Provider Integrations.",
        );
      if (response.status === 429)
        throw new Error("MDBList request limit reached. Try again later.");
      if (response.status === 404 && missingIsEmpty) return {};
      if (response.status === 404)
        throw new Error("This title is no longer available on MDBList.");
      if (!response.ok)
        throw new Error("MDBList is unavailable. Try again later.");
      const data: unknown = await response.json();
      if (signal?.aborted) throw new Error("Lookup cancelled.");
      return data;
    } catch (error) {
      if (signal?.aborted) throw new Error("Lookup cancelled.");
      if (controller.signal.aborted)
        throw new Error("MDBList timed out. Try again later.");
      if (error instanceof SyntaxError)
        throw new Error("MDBList returned an invalid response.");
      if (error instanceof TypeError)
        throw new Error(
          "Could not reach MDBList. Check your connection and try again.",
        );
      throw error;
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener("abort", abort);
    }
  }
}
