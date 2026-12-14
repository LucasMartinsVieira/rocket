import type {
  CatalogResult,
  CatalogSearchPage,
  CreatorCredit,
} from "./catalog";
import { loadDiscovery } from "./discovery";
import { catalogAdapters, tenrai } from "./providers/registry";

export function loadAdditionalCredits(
  title: Pick<CatalogResult, "id" | "type" | "credits">,
  signal: AbortSignal,
) {
  if (title.type === "Anime")
    return catalogAdapters["tenrai-anime"].directors(title, signal);
  if (title.type === "Manga")
    return catalogAdapters["tenrai-manga"].mangaAuthorRoles(title, signal);
  return Promise.resolve([]);
}

export function getCreatorWorks(
  credit: CreatorCredit,
  role: string,
  page: number,
  signal: AbortSignal,
) {
  if (!Number.isSafeInteger(page * 24) || !Number.isInteger(page) || page < 1)
    throw new Error("Invalid creator works page.");
  const { source, id } = credit;
  const queryRole = source === "tenrai-manga" ? "Author" : role;
  const key = `creators/v1/${source}/${encodeURIComponent(id)}/${encodeURIComponent(queryRole)}/${page}`;
  switch (source) {
    case "openlibrary":
      return loadDiscovery(
        key,
        (data) => catalogAdapters.books.readAuthorPage(data, credit, page),
        signal,
        (signal) => catalogAdapters.books.authorPage(id, page, signal),
      );
    case "igdb":
      if (role !== "Developer" && role !== "Publisher")
        throw new Error("Invalid company role.");
      return loadDiscovery<CatalogSearchPage>(
        key,
        (data) => {
          const { results, nextPage } =
            catalogAdapters.igdb.readPopularPage(data);
          return {
            results,
            nextCursor: nextPage ? String(nextPage) : undefined,
          };
        },
        signal,
        (signal) => catalogAdapters.igdb.companyPage(id, role, page, signal),
      );
    default: {
      if (!/^[1-9]\d*$/.test(id))
        throw new Error("Invalid MyAnimeList creator ID.");
      const manga = source === "tenrai-manga";
      const adapter = catalogAdapters[manga ? "tenrai-manga" : "tenrai-anime"];
      const path =
        source === "tenrai-studio"
          ? `anime?producers=${id}&sfw=true&order_by=mal_id&sort=asc&limit=24&page=${page}`
          : `people/${id}/${manga ? "manga" : "anime"}?sfw=true`;
      return loadDiscovery(
        key,
        (data) => adapter.readCreatorPage(data, credit, page),
        signal,
        (signal) => tenrai.request(path, signal),
      );
    }
  }
}
