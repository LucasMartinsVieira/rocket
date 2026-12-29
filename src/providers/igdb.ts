import {
  type CatalogAdapter,
  type CatalogResult,
  type CatalogSearch,
  type CatalogSearchPage,
  type CreatorCredit,
  mergeCreatorCredits,
} from "../catalog";

type Credentials = { clientId: string; clientSecret: string };
type Row = Record<string, unknown>;
const row = (value: unknown): Row =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Row)
    : {};
const text = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";

export function parseIgdbCredentials(value: string): Credentials {
  try {
    const data = row(JSON.parse(value));
    if (
      /^[a-zA-Z0-9]+$/.test(text(data.clientId)) &&
      /^[a-zA-Z0-9]+$/.test(text(data.clientSecret))
    ) {
      return {
        clientId: text(data.clientId),
        clientSecret: text(data.clientSecret),
      };
    }
  } catch {
    /* Never include credentials in errors. */
  }
  throw new Error(
    "Save your personal Twitch Client ID and Client Secret in Settings → Provider Integrations first.",
  );
}

const fields =
  "fields name,slug,cover.image_id,first_release_date,involved_companies.developer,involved_companies.publisher,involved_companies.company.id,involved_companies.company.name,summary,storyline";
const scoreFields =
  "rating,rating_count,aggregated_rating,aggregated_rating_count";
const discoveryFields = `${fields},platforms.name,${scoreFields}`;
const pageSize = 10;
const popularPageSize = 24;
export type GameChart = "visits" | "want-to-play" | "upcoming";
const popularityTypes: Record<Exclude<GameChart, "upcoming">, number> = {
  visits: 1,
  "want-to-play": 2,
};

export type GameRelease = {
  timestamp: number;
  precision: "day" | "month" | "window";
  label: string;
};

const dayMs = 86_400_000;
export function gameReleaseCutoff(now = Date.now()) {
  return (Math.floor(now / dayMs) * dayMs) / 1000;
}

function readUpcomingRelease(game: Row, cutoff: number): GameRelease | null {
  const timestamp = game.first_release_date;
  if (
    typeof timestamp !== "number" ||
    !Number.isSafeInteger(timestamp) ||
    timestamp <= cutoff
  )
    return null;
  if (
    /^(canceled|cancelled|rumored|rumoured)$/i.test(
      text(row(game.game_status).status),
    )
  )
    return null;
  if (text(row(game.game_type).type).toLowerCase() === "port") return null;
  const dates = Array.isArray(game.release_dates)
    ? game.release_dates.map(row).filter((date) => date.date === timestamp)
    : [];
  const date = new Date(timestamp * 1000);
  if (!Number.isFinite(date.getTime())) return null;
  const formats = dates.map((release) =>
    text(row(release.date_format).format)
      .toUpperCase()
      .replace(/[-\s/]/g, ""),
  );
  const day = formats.some(
    (format) => format === "YYYYMMDD" || format === "YYYYMMMMDD",
  );
  if (day)
    return {
      timestamp,
      precision: "day",
      label: date.toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }),
    };
  const month = formats.some(
    (format) => format === "YYYYMM" || format === "YYYYMMMM",
  );
  if (month)
    return {
      timestamp,
      precision: "month",
      label: date.toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }),
    };
  return {
    timestamp,
    precision: "window",
    label:
      dates.map((release) => text(release.human)).find(Boolean) ||
      String(date.getUTCFullYear()),
  };
}

export class IgdbAdapter implements CatalogAdapter {
  readonly id = "igdb";
  private session: { clientId: string; token: string; expires: number } | null =
    null;
  private revision = 0;
  private queue: Promise<unknown> = Promise.resolve();
  private lastStarted = 0;
  private retryAt = 0;

  constructor(private readonly readKey: () => Promise<string | null>) {}

  clearSession() {
    this.session = null;
    this.revision += 1;
  }

  async search({
    query,
    cursor,
    signal,
  }: CatalogSearch): Promise<CatalogSearchPage> {
    if (!query.trim() || query.length > 300)
      throw new Error("Enter a game title up to 300 characters.");
    const page = cursor === undefined ? 1 : Number(cursor);
    const offset = (page - 1) * pageSize;
    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      !Number.isSafeInteger(offset)
    )
      throw new Error("Invalid IGDB page.");
    const data = await this.request(
      `${fields}; search ${JSON.stringify(query.trim())}; limit ${pageSize + 1}; offset ${offset};`,
      signal,
    );
    return {
      results: data.slice(0, pageSize).map((item) => this.normalize(item)),
      nextCursor: data.length > pageSize ? String(page + 1) : undefined,
    };
  }

  async details(
    result: CatalogResult,
    signal?: AbortSignal,
  ): Promise<CatalogResult> {
    const match = /^igdb:([1-9]\d*)$/.exec(result.id);
    if (result.adapterId !== this.id || !match)
      throw new Error("Invalid IGDB game ID.");
    const data = await this.request(
      `${fields},${scoreFields}; where id = ${match[1]}; limit 1;`,
      signal,
    );
    if (!data.length)
      throw new Error("This game is no longer available on IGDB.");
    return this.normalize(data[0]);
  }

  async creditsForSlug(slug: string, signal: AbortSignal) {
    if (!/^[a-z0-9-]+$/.test(slug)) throw new Error("Invalid IGDB game slug.");
    const games = await this.request(
      `${fields}; where slug = ${JSON.stringify(slug)}; limit 1;`,
      signal,
    );
    if (row(games[0]).slug !== slug)
      throw new Error("Could not match this game on IGDB.");
    return this.normalize(games[0]).credits ?? [];
  }

  async companyPage(
    id: string,
    role: "Developer" | "Publisher",
    page: number,
    signal: AbortSignal,
  ): Promise<Row> {
    if (!/^[1-9]\d*$/.test(id)) throw new Error("Invalid IGDB company ID.");
    const field = role === "Developer" ? "developed" : "published";
    const revision = this.revision;
    const companies = await this.request(
      `fields ${field}; where id = ${id}; limit 1;`,
      signal,
      "companies",
    );
    if (!companies.length)
      throw new Error("This company is no longer available on IGDB.");
    const company = row(companies[0]);
    const matches = company[field];
    const ids = Array.isArray(matches)
      ? [
          ...new Set(
            matches.filter((value) => Number.isSafeInteger(value) && value > 0),
          ),
        ].sort((a, b) => a - b)
      : [];
    const selected = ids.slice(
      (page - 1) * popularPageSize,
      page * popularPageSize,
    );
    if (revision !== this.revision)
      throw new Error("IGDB credentials changed. Try again.");
    const games = selected.length
      ? await this.request(
          `${discoveryFields}; where id = (${selected.join(",")}); sort id asc; limit ${selected.length};`,
          signal,
        )
      : [];
    return {
      games,
      nextPage: ids.length > page * popularPageSize ? page + 1 : null,
    };
  }

  async popularPage(
    page: number,
    signal?: AbortSignal,
    chart: GameChart = "visits",
    releaseCutoff = gameReleaseCutoff(),
  ): Promise<Row> {
    const offset = (page - 1) * popularPageSize;
    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      !Number.isSafeInteger(offset)
    )
      throw new Error("Invalid IGDB page.");
    if (chart === "upcoming") {
      if (!Number.isSafeInteger(releaseCutoff) || releaseCutoff < 0)
        throw new Error("Invalid IGDB release date.");
      const games = await this.request(
        `${discoveryFields},game_status.status,game_type.type,release_dates.date,release_dates.human,release_dates.date_format.format; where first_release_date > ${releaseCutoff}; sort first_release_date asc; limit ${popularPageSize + 1}; offset ${offset};`,
        signal,
      );
      return {
        includesRatings: true,
        games: games.slice(0, popularPageSize),
        nextPage: games.length > popularPageSize ? page + 1 : null,
      };
    }
    const revision = this.revision;
    const rankings = await this.request(
      `fields game_id,value; where popularity_type = ${popularityTypes[chart]}; sort value desc; limit ${popularPageSize + 1}; offset ${offset};`,
      signal,
      "popularity_primitives",
    );
    const ids = [
      ...new Set(
        rankings.slice(0, popularPageSize).map((item) => {
          const id = row(item).game_id;
          if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0)
            throw new Error("IGDB returned an invalid ranked game ID.");
          return id;
        }),
      ),
    ];
    if (revision !== this.revision)
      throw new Error("IGDB credentials changed. Submit the lookup again.");
    const games = ids.length
      ? await this.request(
          `${discoveryFields}; where id = (${ids.join(",")}); limit ${ids.length};`,
          signal,
        )
      : [];
    const byId = new Map(games.map((game) => [row(game).id, game]));
    return {
      includesRatings: true,
      games: ids.flatMap((id) => (byId.has(id) ? [byId.get(id)] : [])),
      nextPage: rankings.length > popularPageSize ? page + 1 : null,
    };
  }

  readPopularPage({ games, nextPage }: Row, releaseCutoff?: number) {
    if (!Array.isArray(games))
      throw new Error("IGDB returned an invalid chart.");
    return {
      results: games.flatMap((game) => {
        const data = row(game);
        const { platforms } = data;
        const release =
          releaseCutoff === undefined
            ? null
            : readUpcomingRelease(data, releaseCutoff);
        if (releaseCutoff !== undefined && !release) return [];
        return [
          {
            ...this.normalize(game),
            release,
            platforms: Array.isArray(platforms)
              ? [
                  ...new Set(
                    platforms
                      .map((platform) => text(row(platform).name))
                      .filter(Boolean),
                  ),
                ]
              : [],
          },
        ];
      }),
      nextPage:
        typeof nextPage === "number" &&
        Number.isSafeInteger(nextPage) &&
        nextPage > 1
          ? nextPage
          : null,
    };
  }

  private async request(
    body: string,
    signal?: AbortSignal,
    endpoint: "games" | "popularity_primitives" | "companies" = "games",
  ): Promise<unknown[]> {
    const startedRevision = this.revision;
    const check = () => {
      if (signal?.aborted) throw new Error("Lookup cancelled.");
      if (startedRevision !== this.revision)
        throw new Error("IGDB credentials changed. Submit the lookup again.");
    };
    check();
    const key = await this.readKey();
    check();
    const credentials = parseIgdbCredentials(key ?? "");
    const run = async () => {
      check();
      if (Date.now() < this.retryAt)
        throw new Error(
          `IGDB request limit reached. Try again in ${Math.ceil((this.retryAt - Date.now()) / 1000)} seconds.`,
        );
      for (let attempt = 0; attempt < 2; attempt += 1) {
        if (
          !this.session ||
          this.session.clientId !== credentials.clientId ||
          this.session.expires <= Date.now()
        ) {
          const auth = await this.http(
            "https://id.twitch.tv/oauth2/token",
            {
              method: "POST",
              headers: { "Content-Type": "application/x-www-form-urlencoded" },
              body: new URLSearchParams({
                client_id: credentials.clientId,
                client_secret: credentials.clientSecret,
                grant_type: "client_credentials",
              }).toString(),
            },
            signal,
          );
          check();
          if (auth.status === 429) throw this.rateLimit(auth.retryAfter);
          if (!auth.ok)
            throw new Error(
              "Twitch could not authenticate. Check your personal Client ID and Client Secret, then try again later.",
            );
          const data = row(auth.data);
          if (
            !text(data.access_token) ||
            typeof data.expires_in !== "number" ||
            data.expires_in <= 0
          )
            throw new Error(
              "Twitch returned an invalid authentication response.",
            );
          this.session = {
            clientId: credentials.clientId,
            token: text(data.access_token),
            expires: Date.now() + Math.max(0, data.expires_in - 60) * 1000,
          };
        }
        await new Promise((resolve) =>
          setTimeout(resolve, Math.max(0, this.lastStarted + 300 - Date.now())),
        );
        check();
        this.lastStarted = Date.now();
        const response = await this.http(
          `https://api.igdb.com/v4/${endpoint}`,
          {
            method: "POST",
            headers: {
              "Client-ID": credentials.clientId,
              Authorization: `Bearer ${this.session.token}`,
              Accept: "application/json",
              "Content-Type": "text/plain",
            },
            body,
          },
          signal,
        );
        check();
        if (response.status === 401) {
          this.session = null;
          if (attempt === 0) continue;
          throw new Error(
            "IGDB rejected authentication. Update your Twitch credentials.",
          );
        }
        if (response.status === 429) {
          throw this.rateLimit(response.retryAfter);
        }
        if (response.status === 403)
          throw new Error(
            "IGDB denied access. Check your Twitch application and IGDB eligibility.",
          );
        if (!response.ok)
          throw new Error(
            "IGDB is unavailable. Try again later or enter manually.",
          );
        if (!Array.isArray(response.data))
          throw new Error("IGDB returned an invalid response.");
        return response.data;
      }
      throw new Error("IGDB authentication failed.");
    };
    const pending = this.queue.then(run);
    this.queue = pending.catch(() => undefined);
    return pending;
  }

  private rateLimit(retryAfter: string | null) {
    const seconds = Number(retryAfter);
    const dateDelay = Date.parse(retryAfter ?? "") - Date.now();
    const delay =
      retryAfter && Number.isFinite(seconds)
        ? Math.max(1, seconds) * 1000
        : Number.isFinite(dateDelay)
          ? Math.max(1000, dateDelay)
          : 60000;
    this.retryAt = Date.now() + delay;
    return new Error(
      "IGDB/Twitch request limit reached. Wait before trying again.",
    );
  }

  private async http(url: string, options: RequestInit, signal?: AbortSignal) {
    if (signal?.aborted) throw new Error("Lookup cancelled.");
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort);
    const timer = setTimeout(abort, 15000);
    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      });
      const data: unknown = await response.json().catch(() => null);
      return {
        status: response.status,
        ok: response.ok,
        retryAfter: response.headers.get("Retry-After"),
        data,
      };
    } catch {
      if (signal?.aborted) throw new Error("Lookup cancelled.");
      if (controller.signal.aborted)
        throw new Error("IGDB request timed out. Try again or enter manually.");
      throw new Error(
        "Could not reach IGDB or Twitch. Check your connection or enter manually.",
      );
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  }

  private normalize(value: unknown): CatalogResult {
    const data = row(value);
    if (
      !Number.isSafeInteger(data.id) ||
      Number(data.id) <= 0 ||
      !text(data.name)
    )
      throw new Error("IGDB returned an invalid game result.");
    const image = text(row(data.cover).image_id);
    const slug = text(data.slug);
    const year =
      typeof data.first_release_date === "number"
        ? new Date(data.first_release_date * 1000).getUTCFullYear()
        : 0;
    const credits = Array.isArray(data.involved_companies)
      ? data.involved_companies.flatMap<CreatorCredit>((item) => {
          const { company, developer, publisher } = row(item);
          const { id, name } = row(company);
          const roles = [
            ...(developer === true ? ["Developer"] : []),
            ...(publisher === true ? ["Publisher"] : []),
          ];
          return Number.isSafeInteger(id) &&
            Number(id) > 0 &&
            text(name) &&
            roles.length
            ? [{ id: String(id), name: text(name), source: "igdb", roles }]
            : [];
        })
      : [];
    const scores = [
      {
        source: "igdb-users",
        value: data.rating,
        count: data.rating_count,
      },
      {
        source: "igdb-critics",
        value: data.aggregated_rating,
        count: data.aggregated_rating_count,
      },
    ] as const;
    return {
      id: `igdb:${data.id}`,
      adapterId: this.id,
      provider: "IGDB",
      type: "Game",
      title: text(data.name),
      sourceUrl: /^[a-z0-9-]+$/.test(slug)
        ? `https://www.igdb.com/games/${slug}`
        : "https://www.igdb.com/",
      coverUri: /^[a-zA-Z0-9_-]+$/.test(image)
        ? `https://images.igdb.com/igdb/image/upload/t_cover_big/${image}.jpg`
        : "",
      releaseYear: year > 0 && year <= 9999 ? year : null,
      creator: Array.isArray(data.involved_companies)
        ? data.involved_companies
            .filter((item) => row(item).developer === true)
            .map((item) => text(row(row(item).company).name))
            .filter(Boolean)
            .join(", ")
        : "",
      ...(credits.length ? { credits: mergeCreatorCredits(credits) } : {}),
      summary: text(data.summary) || text(data.storyline),
      communityScores: scores.flatMap(({ source, value, count }) =>
        typeof value === "number" &&
        value >= 0 &&
        value <= 100 &&
        (count === undefined
          ? value > 0
          : typeof count === "number" &&
            Number.isSafeInteger(count) &&
            count > 0)
          ? [{ source, value: Math.round(value) }]
          : [],
      ),
      duration: null,
    };
  }
}
