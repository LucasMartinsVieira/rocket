import {
  type CatalogAdapter,
  type CatalogResult,
  type CatalogSearch,
  type CatalogSearchPage,
  type CreatorCredit,
  mergeCreatorCredits,
} from "../catalog";

type Kind = "anime" | "manga";
type Row = Record<string, unknown>;
const row = (value: unknown): Row =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Row)
    : {};
const text = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";
const names = (value: unknown) => nameList(value).join(", ");
const nameList = (value: unknown): string[] =>
  Array.isArray(value)
    ? [...new Set(value.map((item) => text(row(item).name)).filter(Boolean))]
    : [];

export function readRelatedTitles(response: Row) {
  if (!Array.isArray(response.data))
    throw new Error("Tenrai returned invalid related titles.");

  const groups = new Map<string, Map<string, CatalogResult>>();
  for (const group of response.data.map(row)) {
    const relation = text(group.relation);
    if (!relation || !Array.isArray(group.entry)) continue;

    for (const entry of group.entry.map(row)) {
      const { mal_id: id, type: kind } = entry;
      const title = text(entry.name);
      if (
        (kind !== "anime" && kind !== "manga") ||
        !Number.isSafeInteger(id) ||
        Number(id) < 1 ||
        !title
      )
        continue;

      const key = `tenrai:${kind}:${id}`;
      let titles = groups.get(relation);
      if (!titles) {
        titles = new Map();
        groups.set(relation, titles);
      }
      if (titles.has(key)) continue;

      const images = row(entry.images);
      const coverUri =
        [images.jpg, images.webp]
          .map((image) => text(row(image).image_url))
          .find((url) => url.startsWith("https://")) ?? "";
      titles.set(key, {
        id: key,
        adapterId: `tenrai-${kind}`,
        provider: "Tenrai",
        sourceUrl: `https://myanimelist.net/${kind}/${id}`,
        type: kind === "anime" ? "Anime" : "Manga",
        title,
        coverUri,
        releaseYear: null,
        creator: "",
        summary: "",
      });
    }
  }

  return Array.from(groups, ([relation, titles]) => ({
    relation,
    titles: [...titles.values()],
  }));
}

function creditedRoles(credit: Row) {
  const positions =
    credit.positions ?? credit.position ?? credit.role ?? credit.roles;
  const values = Array.isArray(positions) ? positions : [positions];
  return [
    ...new Set(
      values.flatMap((value) => {
        const label = text(value);
        if (/^story (?:&|and) art$/i.test(label)) return ["Story", "Art"];
        if (/^story$/i.test(label)) return ["Story"];
        if (/^art$/i.test(label)) return ["Art"];
        return label ? [label] : [];
      }),
    ),
  ];
}

function creatorCredit(
  value: unknown,
  source: CreatorCredit["source"],
  roles: string[],
): CreatorCredit[] {
  const { mal_id: id, name } = row(value);
  return Number.isSafeInteger(id) && Number(id) > 0 && text(name)
    ? [{ id: String(id), name: text(name), source, roles }]
    : [];
}

export const ANIME_SEASONS = ["winter", "spring", "summer", "fall"] as const;
export type AnimeSeason = (typeof ANIME_SEASONS)[number];
export type SeasonSelection = { year: number; season: AnimeSeason };
export type AnimeSeasonYear = { year: number; seasons: AnimeSeason[] };
export type TenraiDiscoveryTitle = CatalogResult & {
  format: string;
  japaneseTitle: string;
  season: AnimeSeason | null;
  score: number | null;
  genres: string[];
  themes: string[];
};
export type TenraiDiscoveryPage = {
  results: TenraiDiscoveryTitle[];
  nextPage: number | null;
};

function isAnimeSeason(value: unknown): value is AnimeSeason {
  return ANIME_SEASONS.some((season) => season === value);
}

export function readSeasonArchive(response: Record<string, unknown>) {
  if (!Array.isArray(response.data))
    throw new Error("Tenrai returned an invalid season archive.");
  const years = new Map<number, Set<AnimeSeason>>();
  for (const item of response.data) {
    const { year, seasons } = row(item);
    if (
      typeof year !== "number" ||
      !Number.isInteger(year) ||
      year < 1000 ||
      year > 2999 ||
      !Array.isArray(seasons)
    )
      continue;
    const known = years.get(year) ?? new Set<AnimeSeason>();
    for (const season of seasons.filter(isAnimeSeason)) known.add(season);
    if (known.size) years.set(year, known);
  }
  if (response.data.length && !years.size)
    throw new Error("Tenrai returned an invalid season archive.");
  return [...years]
    .sort(([a], [b]) => b - a)
    .map(([year, seasons]) => ({
      year,
      seasons: ANIME_SEASONS.filter((season) => seasons.has(season)),
    }));
}

// Anime and Manga share one client so all requests count toward the same limits.
export class TenraiClient {
  private readonly cache = new Map<string, { data: Row; expires: number }>();
  private queue: Promise<unknown> = Promise.resolve();
  private lastStarted = 0;
  private retryAt = 0;

  async request(path: string, signal?: AbortSignal): Promise<Row> {
    const run = async () => {
      if (signal?.aborted) throw new Error("Lookup cancelled.");
      const cached = this.cache.get(path);
      if (cached && cached.expires > Date.now()) return cached.data;
      if (Date.now() < this.retryAt)
        throw new Error(
          `Tenrai request limit reached. Try again in ${Math.ceil((this.retryAt - Date.now()) / 1000)} seconds.`,
        );
      // Serialize requests and stay below both public limits: 4/s and 120/min.
      await new Promise((resolve) =>
        setTimeout(resolve, Math.max(0, this.lastStarted + 550 - Date.now())),
      );
      if (signal?.aborted) throw new Error("Lookup cancelled.");
      this.lastStarted = Date.now();
      const controller = new AbortController();
      const abort = () => controller.abort();
      signal?.addEventListener("abort", abort);
      const timer = setTimeout(abort, 15000);
      try {
        const response = await fetch(`https://api.tenrai.org/v1/${path}`, {
          signal: controller.signal,
        });
        if (response.status === 429) {
          const raw = response.headers.get("Retry-After");
          const seconds = Number(raw);
          this.retryAt =
            Date.now() +
            (raw && Number.isFinite(seconds)
              ? Math.max(1, seconds) * 1000
              : Math.max(1000, Date.parse(raw ?? "") - Date.now()) || 60000);
          throw new Error(
            "Tenrai request limit reached. Please wait before trying again.",
          );
        }
        if (response.status === 404)
          throw new Error("This title is no longer available on Tenrai.");
        if (!response.ok)
          throw new Error(
            "Tenrai is unavailable. Try again later or enter manually.",
          );
        const data: unknown = await response.json();
        if (
          !data ||
          typeof data !== "object" ||
          Array.isArray(data) ||
          !("data" in data)
        )
          throw new Error("Tenrai returned an invalid response.");
        if (this.cache.size >= 100) this.cache.clear();
        this.cache.set(path, {
          data: data as Row,
          expires: Date.now() + 300000,
        });
        return data as Row;
      } catch (error) {
        if (signal?.aborted) throw new Error("Lookup cancelled.");
        if (controller.signal.aborted)
          throw new Error("Tenrai timed out. Try again or enter manually.");
        if (error instanceof TypeError)
          throw new Error(
            "Could not reach Tenrai. Check your connection or enter manually.",
          );
        throw error;
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
      }
    };
    const pending = this.queue.then(run);
    this.queue = pending.catch(() => undefined);
    return pending;
  }
}

export class TenraiAdapter implements CatalogAdapter {
  readonly id: `tenrai-${Kind}`;

  constructor(
    private readonly kind: Kind,
    private readonly client: TenraiClient,
  ) {
    this.id = `tenrai-${kind}`;
  }

  async search({
    query,
    cursor,
    signal,
  }: CatalogSearch): Promise<CatalogSearchPage> {
    if (!query.trim() || query.length > 300)
      throw new Error("Enter a title up to 300 characters for Tenrai lookup.");
    const page = cursor === undefined ? 1 : Number(cursor);
    if (!Number.isSafeInteger(page) || page < 1)
      throw new Error("Invalid Tenrai page.");
    const params = new URLSearchParams({
      q: query.trim(),
      page: String(page),
      limit: "10",
      sfw: "true",
    });
    const data = await this.client.request(`${this.kind}?${params}`, signal);
    if (!Array.isArray(data.data))
      throw new Error("Tenrai returned an invalid search response.");
    const results = data.data.map((item) => this.normalize(item));
    const pagination = row(data.pagination);
    const count = Number(row(pagination.items).total ?? NaN);
    return {
      results,
      total: Number.isSafeInteger(count) && count >= 0 ? count : undefined,
      nextCursor:
        pagination.has_next_page === true &&
        results.length &&
        page < Number.MAX_SAFE_INTEGER
          ? String(page + 1)
          : undefined,
    };
  }

  async details(
    result: Pick<
      CatalogResult,
      "id" | "adapterId" | "credits" | "creatorWorkRoles"
    >,
    signal?: AbortSignal,
  ): Promise<CatalogResult> {
    const match = /^tenrai:(anime|manga):([1-9]\d*)$/.exec(result.id);
    if (result.adapterId !== this.id || !match || match[1] !== this.kind)
      throw new Error("Invalid Tenrai title ID.");
    const data = await this.client.request(
      `${this.kind}/${match[2]}?sfw=true`,
      signal,
    );
    const details = this.normalize(data.data);
    if (details.id !== result.id)
      throw new Error("Tenrai returned a different title.");
    return {
      ...details,
      creatorWorkRoles: result.creatorWorkRoles,
      credits: mergeCreatorCredits([
        ...(details.credits ?? []),
        ...(result.credits ?? []),
      ]).map((credit) => ({
        ...credit,
        roles:
          credit.roles.length > 1
            ? credit.roles.filter((role) => role !== "Author")
            : credit.roles,
      })),
    };
  }

  async mangaAuthorRoles(
    result: Pick<CatalogResult, "id" | "credits">,
    signal: AbortSignal,
  ) {
    const id = /^tenrai:manga:([1-9]\d*)$/.exec(result.id)?.[1];
    const authors = result.credits?.filter(
      (credit) =>
        credit.source === "tenrai-manga" && credit.roles.includes("Author"),
    );
    if (!id || !authors?.length) return [];
    const matches = await Promise.allSettled(
      (["Story", "Art"] as const).map(async (role) => {
        const credits: CreatorCredit[] = [];
        let page = 1;
        while (!signal.aborted) {
          const response = await this.client.request(
            `people?manga=${id}&author_role=${role.toLowerCase()}&sfw=true&limit=24&page=${page}`,
            signal,
          );
          if (!Array.isArray(response.data)) break;
          for (const value of response.data) {
            const author = authors.find(
              (candidate) => candidate.id === String(row(value).mal_id),
            );
            if (author) credits.push({ ...author, roles: [role] });
          }
          if (
            row(response.pagination).has_next_page !== true ||
            !response.data.length ||
            credits.length === authors.length
          )
            break;
          page += 1;
        }
        return credits;
      }),
    );
    return mergeCreatorCredits(
      matches.flatMap((match) =>
        match.status === "fulfilled" ? match.value : [],
      ),
    );
  }

  async directors(result: Pick<CatalogResult, "id">, signal: AbortSignal) {
    const id = /^tenrai:anime:([1-9]\d*)$/.exec(result.id)?.[1];
    if (!id) return [];
    const response = await this.client.request(`anime/${id}/staff`, signal);
    if (!Array.isArray(response.data))
      throw new Error("Tenrai returned invalid staff credits.");
    return mergeCreatorCredits(
      response.data.flatMap((value) => {
        const staff = row(value);
        return creditedRoles(staff).some(
          (role) => role.toLowerCase() === "director",
        )
          ? creatorCredit(staff.person, "tenrai-director", ["Director"])
          : [];
      }),
    );
  }

  readCreatorPage(
    response: Row,
    credit: CreatorCredit,
    page: number,
  ): CatalogSearchPage {
    if (!Array.isArray(response.data))
      throw new Error("Tenrai returned invalid creator works.");
    const results = new Map<string, CatalogResult>();
    for (const value of response.data) {
      const entry = row(value);
      const studio = credit.source === "tenrai-studio";
      const roles = studio ? ["Studio"] : creditedRoles(entry);
      if (
        studio &&
        (!Array.isArray(entry.studios) ||
          !entry.studios.some((item) => String(row(item).mal_id) === credit.id))
      )
        continue;
      if (
        credit.source === "tenrai-director" &&
        !roles.some((role) => role.toLowerCase() === "director")
      )
        continue;
      const result = this.normalize(studio ? entry : entry[this.kind]);
      const verifiedRoles =
        credit.source === "tenrai-director" ? ["Director"] : roles;
      const creatorWorkRoles = [
        ...new Set([
          ...(results.get(result.id)?.creatorWorkRoles ?? []),
          ...verifiedRoles,
        ]),
      ];
      results.set(result.id, {
        ...result,
        credits: mergeCreatorCredits([
          {
            ...credit,
            roles: creatorWorkRoles.length ? creatorWorkRoles : ["Author"],
          },
          ...(result.credits ?? []),
        ]),
        creatorWorkRoles,
      });
    }
    return {
      results: [...results.values()],
      nextCursor:
        credit.source === "tenrai-studio" &&
        row(response.pagination).has_next_page === true
          ? String(page + 1)
          : undefined,
    };
  }

  readDiscoveryPage(response: Row, page: number): TenraiDiscoveryPage {
    if (!Array.isArray(response.data))
      throw new Error("Tenrai returned an invalid Discovery page.");
    const results = response.data.map((item): TenraiDiscoveryTitle => {
      const title = row(item);
      const { season } = title;
      const result = this.normalize(title);
      return {
        ...result,
        format: text(title.type),
        japaneseTitle: text(title.title_japanese),
        season: this.kind === "anime" && isAnimeSeason(season) ? season : null,
        score: result.communityScores?.[0]?.value ?? null,
        genres: nameList(title.genres),
        themes: nameList(title.themes),
      };
    });
    return {
      results,
      nextPage:
        row(response.pagination).has_next_page === true &&
        results.length > 0 &&
        page < 20000
          ? page + 1
          : null,
    };
  }

  private normalize(value: unknown): CatalogResult {
    const kind = this.kind;
    const data = row(value);
    const id = data.mal_id;
    const title =
      text(data.title) || text(data.title_english) || text(data.title_japanese);
    if (!Number.isSafeInteger(id) || Number(id) <= 0 || !title)
      throw new Error("Tenrai returned an invalid title.");
    const images = row(row(data.images).jpg);
    const image = text(images.large_image_url) || text(images.image_url);
    const date = row(kind === "anime" ? data.aired : data.published);
    const year =
      Number(data.year) || Number(text(date.from).match(/^\d{4}/)?.[0]);
    const credited = kind === "anime" ? data.studios : data.authors;
    const credits = Array.isArray(credited)
      ? mergeCreatorCredits(
          credited.flatMap((value) => {
            if (kind === "anime")
              return creatorCredit(value, "tenrai-studio", ["Studio"]);
            const roles = creditedRoles(row(value));
            return creatorCredit(
              value,
              "tenrai-manga",
              roles.length ? roles : ["Author"],
            );
          }),
        )
      : [];
    const { score } = data;
    return {
      id: `tenrai:${kind}:${id}`,
      adapterId: this.id,
      provider: "Tenrai",
      sourceUrl: `https://myanimelist.net/${kind}/${id}`,
      type: kind === "anime" ? "Anime" : "Manga",
      title,
      coverUri: image.startsWith("https://") ? image : "",
      releaseYear: year > 0 && year <= 9999 ? year : null,
      creator: names(kind === "anime" ? data.studios : data.authors),
      ...(credits.length ? { credits } : {}),
      summary: text(data.synopsis),
      ...(typeof score === "number" && score > 0 && score <= 10
        ? { communityScores: [{ source: "myanimelist", value: score }] }
        : {}),
      duration:
        Number.isSafeInteger(
          kind === "anime" ? data.episodes : data.chapters,
        ) && Number(kind === "anime" ? data.episodes : data.chapters) > 0
          ? Number(kind === "anime" ? data.episodes : data.chapters)
          : null,
    };
  }
}
