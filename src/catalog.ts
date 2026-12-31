import {
  type BookEdition,
  type MediaEntry,
  type MediaType,
  openLibraryWorkId,
} from "./model";

export type CatalogScore = {
  source:
    | "imdb"
    | "tomatoes"
    | "popcorn"
    | "letterboxd"
    | "myanimelist"
    | "openlibrary"
    | "igdb-users"
    | "igdb-critics";
  value: number;
  count?: number;
};

export type CreatorSource =
  | "openlibrary"
  | "tenrai-manga"
  | "tenrai-studio"
  | "tenrai-director"
  | "igdb";

export type CreatorCredit = {
  source: CreatorSource;
  id: string;
  name: string;
  roles: string[];
};

export function mergeCreatorCredits(credits: CreatorCredit[]) {
  const merged = new Map<string, CreatorCredit>();
  for (const credit of credits) {
    const key = `${credit.source}:${credit.id}`;
    const previous = merged.get(key);
    merged.set(
      key,
      previous
        ? {
            ...previous,
            roles: [...new Set([...previous.roles, ...credit.roles])],
          }
        : credit,
    );
  }
  return [...merged.values()];
}

// Catalog data stays separate from user-owned status, notes, and memberships.
export type CatalogResult = {
  id: string;
  adapterId: string;
  provider: string;
  sourceUrl: string;
  imdbId?: string;
  credits?: CreatorCredit[];
  creatorWorkRoles?: string[];
  bookLookupIsbn?: string;
  bookWorkTitle?: string;
  bookEdition?: BookEdition;
  type: MediaType;
  title: string;
  coverUri: string;
  releaseYear: number | null;
  creator: string;
  summary: string;
  duration?: number | null;
  communityScores?: CatalogScore[];
};

export type CatalogSearch = {
  query: string;
  cursor?: string;
  signal?: AbortSignal;
};

export type CatalogSearchPage = {
  results: CatalogResult[];
  total?: number;
  nextCursor?: string;
};

export interface CatalogAdapter {
  readonly id: string;
  search(input: CatalogSearch): Promise<CatalogSearchPage>;
  details(result: CatalogResult, signal?: AbortSignal): Promise<CatalogResult>;
}

export function movieOrShowSourceKey({
  type,
  sourceUrl,
}: Pick<MediaEntry, "type" | "sourceUrl">) {
  if (type !== "Movie" && type !== "TV Show") return "";
  const kind = type === "Movie" ? "movie" : "show";
  const imdb =
    /^https?:\/\/(?:www\.)?imdb\.com\/title\/(tt\d+)\/?(?:[?#].*)?$/i.exec(
      sourceUrl,
    )?.[1];
  const match =
    /^https?:\/\/(?:www\.)?mdblist\.com\/(movie|show)\/([a-z0-9]+)(?:[-/?#]|$)/i.exec(
      sourceUrl,
    );
  const id = imdb ?? (match?.[1].toLowerCase() === kind ? match[2] : null);
  return id ? `mdblist-${kind}:${id.toLowerCase()}` : "";
}

export function matchesMdblistEntry(
  result: CatalogResult,
  entry: Pick<MediaEntry, "type" | "sourceUrl">,
) {
  if (
    (result.adapterId !== "mdblist-movie" &&
      result.adapterId !== "mdblist-show") ||
    result.type !== entry.type
  )
    return false;
  const key = movieOrShowSourceKey(entry);
  return (
    !!key &&
    (key === movieOrShowSourceKey(result) ||
      (result.imdbId !== undefined &&
        key === `${result.adapterId}:${result.imdbId}`))
  );
}

export function discoverySourceKey({
  type,
  sourceUrl,
}: Pick<MediaEntry, "type" | "sourceUrl">) {
  if (type === "Movie" || type === "TV Show")
    return movieOrShowSourceKey({ type, sourceUrl });
  if (type === "Book") {
    const workId = openLibraryWorkId({ type, sourceUrl });
    return workId ? `openlibrary:${workId}` : "";
  }
  if (type === "Game") {
    const slug =
      /^https?:\/\/(?:www\.)?igdb\.com\/games\/([a-z0-9-]+)(?:\/?(?:[?#].*)?)$/i.exec(
        sourceUrl,
      )?.[1];
    return slug ? `igdb:${slug.toLowerCase()}` : "";
  }
  const match =
    /^https?:\/\/(?:www\.)?myanimelist\.net\/(anime|manga)\/([1-9]\d*)(?:[/?#]|$)/i.exec(
      sourceUrl,
    );
  return match && match[1].toLowerCase() === type.toLowerCase()
    ? `tenrai:${type.toLowerCase()}:${match[2]}`
    : "";
}
