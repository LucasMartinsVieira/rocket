import type { CatalogAdapter, CatalogResult, CatalogSearch } from "../catalog";

type Row = Record<string, unknown>;
type Kind = "movie" | "tv";
const row = (value: unknown): Row =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Row)
    : {};
const rows = (value: unknown) => (Array.isArray(value) ? value.map(row) : []);
const text = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";
const positiveInteger = (value: unknown) =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? value
    : null;

export class TmdbAdapter implements CatalogAdapter {
  readonly id: "tmdb-movie" | "tmdb-tv";

  constructor(
    private readonly readToken: () => Promise<string | null>,
    private readonly kind: Kind,
  ) {
    this.id = kind === "movie" ? "tmdb-movie" : "tmdb-tv";
  }

  trendingMoviesPage(page: number, signal: AbortSignal) {
    if (
      this.kind !== "movie" ||
      !Number.isInteger(page) ||
      page < 1 ||
      page > 500
    )
      throw new Error("Invalid TMDB movies page.");
    return this.request(`trending/movie/week?page=${page}`, signal);
  }

  readTrendingMoviesPage(response: Row, page: number) {
    if (!Array.isArray(response.results) || response.page !== page)
      throw new Error("TMDB returned an invalid trending movies page.");
    const lastPage = positiveInteger(response.total_pages);
    return {
      results: this.readResults(response.results),
      nextPage: lastPage && page < Math.min(lastPage, 500) ? page + 1 : null,
    };
  }

  async search({ query, cursor, signal }: CatalogSearch) {
    const page = cursor === undefined ? 1 : Number(cursor);
    if (!Number.isInteger(page) || page < 1 || page > 500)
      throw new Error("Invalid TMDB page.");
    query = query.trim();
    if (!query) return { results: [], total: 0 };
    const imdbId = /^tt\d+$/i.test(query) ? query.toLowerCase() : null;
    const response = imdbId
      ? await this.request(`find/${imdbId}?external_source=imdb_id`, signal)
      : await this.request(
          `search/${this.kind}?${new URLSearchParams({
            query,
            page: String(page),
            include_adult: "false",
          })}`,
          signal,
        );
    const matches = imdbId
      ? response[this.kind === "movie" ? "movie_results" : "tv_results"]
      : response.results;
    if (!Array.isArray(matches))
      throw new Error("TMDB returned an invalid search response.");
    const results = this.readResults(matches, imdbId);
    const lastPage = positiveInteger(response.total_pages);
    return {
      results,
      total: imdbId
        ? results.length
        : (positiveInteger(response.total_results) ?? 0),
      nextCursor:
        !imdbId && lastPage && page < Math.min(lastPage, 500)
          ? String(page + 1)
          : undefined,
    };
  }

  private readResults(matches: unknown[], imdbId?: string | null) {
    return rows(matches).flatMap((match) => {
      if (match.adult === true) return [];
      const result = this.normalize(match, imdbId);
      return result ? [result] : [];
    });
  }

  async details(result: CatalogResult, signal?: AbortSignal) {
    const prefix = `${this.id}:`;
    const id = result.id.slice(prefix.length);
    if (
      result.adapterId !== this.id ||
      !result.id.startsWith(prefix) ||
      !/^[1-9]\d*$/.test(id)
    )
      throw new Error("Invalid TMDB title ID.");
    const append = this.kind === "movie" ? "credits" : "external_ids";
    const response = await this.request(
      `${this.kind}/${id}?append_to_response=${append}`,
      signal,
    );
    const details = this.normalize(response, result.imdbId);
    if (!details || details.id !== result.id)
      throw new Error("TMDB returned invalid title details.");
    return details;
  }

  private normalize(
    data: Row,
    knownImdbId?: string | null,
  ): CatalogResult | null {
    const movie = this.kind === "movie";
    const id = positiveInteger(data.id);
    const title = text(movie ? data.title : data.name);
    if (!id || !title) return null;
    const date = text(movie ? data.release_date : data.first_air_date);
    const poster = text(data.poster_path);
    const directors = rows(row(data.credits).crew).filter(
      (person) => person.job === "Director",
    );
    const creators = movie ? directors : rows(data.created_by);
    const imdbId = text(movie ? data.imdb_id : row(data.external_ids).imdb_id);
    return {
      id: `${this.id}:${id}`,
      adapterId: this.id,
      provider: "TMDB",
      sourceUrl: `https://www.themoviedb.org/${this.kind}/${id}`,
      imdbId: /^tt\d+$/.test(imdbId) ? imdbId : (knownImdbId ?? undefined),
      type: movie ? "Movie" : "TV Show",
      title,
      coverUri: /^\/[\w.-]+\.(?:jpg|png|webp)$/i.test(poster)
        ? `https://image.tmdb.org/t/p/w500${poster}`
        : "",
      releaseYear: positiveInteger(Number(/^\d{4}(?=-|$)/.exec(date)?.[0])),
      creator: [
        ...new Set(creators.map((person) => text(person.name)).filter(Boolean)),
      ].join(", "),
      summary: text(data.overview),
      duration: positiveInteger(movie ? data.runtime : data.number_of_seasons),
    };
  }

  private async request(path: string, signal?: AbortSignal): Promise<Row> {
    if (signal?.aborted) throw new Error("Lookup cancelled.");
    const token = (await this.readToken())?.trim();
    if (signal?.aborted) throw new Error("Lookup cancelled.");
    if (!token)
      throw new Error(
        "Save your TMDB API Read Access Token in Settings → Provider Integrations first.",
      );
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort, { once: true });
    const timeout = setTimeout(abort, 15000);
    try {
      const response = await fetch(`https://api.themoviedb.org/3/${path}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
        signal: controller.signal,
      });
      if (signal?.aborted) throw new Error("Lookup cancelled.");
      if (response.status === 401 || response.status === 403)
        throw new Error(
          "TMDB rejected your token. Update it in Provider Integrations.",
        );
      if (response.status === 429)
        throw new Error("TMDB request limit reached. Try again later.");
      if (response.status === 404 && path.startsWith("find/"))
        return { movie_results: [], tv_results: [] };
      if (response.status === 404)
        throw new Error("This title is no longer available on TMDB.");
      if (!response.ok)
        throw new Error(
          "TMDB is unavailable. Try again later or enter manually.",
        );
      const data = await response.json();
      if (signal?.aborted) throw new Error("Lookup cancelled.");
      if (row(data) !== data)
        throw new Error("TMDB returned an invalid response.");
      return data;
    } catch (error) {
      if (signal?.aborted) throw new Error("Lookup cancelled.");
      if (controller.signal.aborted)
        throw new Error("TMDB timed out. Try again or enter manually.");
      if (error instanceof SyntaxError)
        throw new Error("TMDB returned an invalid response.");
      if (error instanceof TypeError)
        throw new Error(
          "Could not reach TMDB. Check your connection or enter manually.",
        );
      throw error;
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener("abort", abort);
    }
  }
}
