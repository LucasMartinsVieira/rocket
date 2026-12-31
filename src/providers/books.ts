import {
  type CatalogAdapter,
  type CatalogResult,
  type CatalogSearch,
  type CatalogSearchPage,
  type CreatorCredit,
  mergeCreatorCredits,
} from "../catalog";
import type { BookEdition } from "../model";

type Row = Record<string, unknown>;
const object = (value: unknown): Row =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Row)
    : {};
const text = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";
const description = (value: unknown) =>
  text(value) || text(object(value).value);
const names = (value: unknown) =>
  Array.isArray(value) ? value.map(text).filter(Boolean).join(", ") : "";
const year = (value: unknown) => {
  const n = Number(String(value ?? "").match(/(?:^|[^\d])(\d{4})(?!\d)/)?.[1]);
  return n > 0 && n <= 9999 ? n : null;
};

const cover = (id: unknown) =>
  typeof id === "number" && Number.isSafeInteger(id) && id > 0
    ? `https://covers.openlibrary.org/b/id/${id}-M.jpg?default=false`
    : "";

export function normalizeIsbn(value: string) {
  const compact = value
    .trim()
    .replace(/^isbn\s*:?\s*/i, "")
    .replace(/[\s-]/g, "");
  return /^(?:\d{9}[\dXx]|\d{13})$/.test(compact)
    ? compact.toUpperCase()
    : undefined;
}

export type BookLanguage = { code: string; name: string };

function languageName(code: string) {
  if (code === "por" || code === "pt") return "Portuguese";
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

function bookEdition(row: Row): BookEdition | undefined {
  const id = /^\/books\/(OL\d+M)$/.exec(text(row.key))?.[1];
  if (!id) return undefined;
  const languages = Array.isArray(row.languages)
    ? row.languages.flatMap((language) => {
        const code = /^\/(?:languages|l)\/([a-z]{2,3})$/.exec(
          text(object(language).key),
        )?.[1];
        return code ? [languageName(code)] : [];
      })
    : [];
  const isbns = [row.isbn_13, row.isbn_10].flatMap((values) =>
    Array.isArray(values)
      ? values.flatMap((value) => {
          const normalized = normalizeIsbn(text(value));
          return normalized ? [normalized] : [];
        })
      : [],
  );
  const summary = description(row.description);
  const title = text(row.title);
  return {
    id,
    title: title ? [title, text(row.subtitle)].filter(Boolean).join(": ") : "",
    ...(summary ? { summary } : {}),
    language: languages.join(", "),
    publisher: names(row.publishers),
    format: text(row.physical_format),
    publicationYear: year(row.publish_date),
    isbns: [...new Set(isbns)],
    coverUri: Array.isArray(row.covers)
      ? (row.covers.map(cover).find(Boolean) ?? "")
      : "",
  };
}

const editionPageSize = 20;
export type BookEditionPage = {
  editions: BookEdition[];
  isbnMatchId?: string;
  nextOffset?: number;
};

const pageSize = 10;
const trendingPageSize = 24;
const workFields =
  "key,title,author_key,author_name,first_publish_year,cover_i";
const searchFields = `${workFields},ratings_average,ratings_count`;

function titleKey(value: string) {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

export class BooksAdapter implements CatalogAdapter {
  readonly id = "books";

  async search({
    query,
    cursor,
    signal,
  }: CatalogSearch): Promise<CatalogSearchPage> {
    const shortened = cursor?.startsWith("short:") ?? false;
    const page = Number(cursor?.replace(/^short:/, "") ?? 1);
    if (
      !Number.isSafeInteger(page) ||
      !Number.isSafeInteger(page * pageSize) ||
      page < 1
    )
      throw new Error("Invalid book search page.");
    const lookupIsbn = normalizeIsbn(query);
    const title = query.trim();
    const withoutArticle = title.replace(/^(?:o|a|os|as)\s+/i, "");
    const fetchPage = async (term: string) => {
      const params = new URLSearchParams({
        q: lookupIsbn ? `isbn:${lookupIsbn}` : term,
        page: String(page),
        limit: String(pageSize),
        fields: lookupIsbn
          ? searchFields
          : `${searchFields},editions,editions.title,editions.cover_i`,
      });
      const data = await this.request(
        `https://openlibrary.org/search.json?${params}`,
        signal,
      );
      return this.readSearchResults(data, lookupIsbn ? undefined : term);
    };
    let { results, total } = await fetchPage(
      shortened ? withoutArticle : title,
    );
    // Some Portuguese editions are indexed without the leading article.
    // Keep any continuation on the same query that produced the first page.
    const retry =
      !cursor && !lookupIsbn && !results.length && withoutArticle !== title;
    if (retry) ({ results, total } = await fetchPage(withoutArticle));
    return {
      results: lookupIsbn
        ? results.map((result) => ({ ...result, bookLookupIsbn: lookupIsbn }))
        : results,
      total,
      nextCursor:
        results.length && total !== undefined && page * pageSize < total
          ? `${shortened || retry ? "short:" : ""}${page + 1}`
          : undefined,
    };
  }

  trendingPage(page: number, signal: AbortSignal): Promise<Row> {
    if (
      !Number.isSafeInteger(page * trendingPageSize) ||
      !Number.isInteger(page) ||
      page < 1
    )
      throw new Error("Invalid trending books page.");
    const params = new URLSearchParams({
      q: "trending_z_score:{0 TO *]",
      sort: "trending",
      page: String(page),
      limit: String(trendingPageSize),
      fields: workFields,
    });
    return this.request(
      `https://openlibrary.org/search.json?${params}`,
      signal,
    );
  }

  readTrendingPage(data: Row, page: number) {
    const { results, total } = this.readSearchResults(data);
    return {
      results,
      nextPage:
        results.length && total !== undefined && page * trendingPageSize < total
          ? page + 1
          : null,
    };
  }

  private readSearchResults(data: Row, query?: string) {
    if (!Array.isArray(data.docs))
      throw new Error("Open Library returned an invalid search response.");
    const parsed = Number(data.numFound ?? data.num_found ?? NaN);
    const title = query && titleKey(query);
    const results: CatalogResult[] = [];
    let malformed = false;
    for (const doc of data.docs) {
      const row = object(doc);
      // Open Library can mix standalone edition IDs into /works/ results.
      // They have no work identity for preview, duplicate checks or import.
      if (/^(?:\/(?:works|books)\/)?OL\d+M$/.test(text(row.key))) continue;
      const work = this.openLibraryResult(row);
      if (!work) {
        malformed = true;
        continue;
      }
      const editions = object(row.editions).docs;
      const edition = Array.isArray(editions) ? object(editions[0]) : {};
      const translated = text(edition.title);
      // The top edition may only be loosely related to an author or keyword
      // search. Use its title and artwork only for an exact translated title.
      if (
        title &&
        title !== titleKey(work.title) &&
        title === titleKey(translated)
      ) {
        work.bookWorkTitle = work.title;
        work.title = translated;
        work.coverUri = cover(edition.cover_i) || work.coverUri;
      }
      results.push(work);
    }
    if (malformed && !results.length)
      throw new Error("Open Library returned an invalid book.");
    return {
      results,
      total: Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : undefined,
    };
  }

  authorPage(id: string, page: number, signal: AbortSignal) {
    if (!/^OL\d+A$/.test(id))
      throw new Error("Invalid Open Library author ID.");
    return this.request(
      `https://openlibrary.org/authors/${id}/works.json?limit=24&offset=${(page - 1) * 24}`,
      signal,
    );
  }

  readAuthorPage(
    data: Row,
    author: CreatorCredit,
    page: number,
  ): CatalogSearchPage {
    if (!Array.isArray(data.entries))
      throw new Error("Open Library returned an invalid author works page.");
    const results = data.entries.flatMap((entry) => {
      const work = object(entry);
      const result = this.openLibraryResult({
        ...work,
        first_publish_year: work.first_publish_date,
        cover_i: Array.isArray(work.covers)
          ? work.covers.find((id) => cover(id))
          : undefined,
      });
      if (!result) return [];
      return [
        {
          ...result,
          creator: author.name,
          credits: [author],
          summary: description(work.description),
        },
      ];
    });
    const offset = (page - 1) * 24 + data.entries.length;
    return {
      results,
      nextCursor:
        data.entries.length &&
        (typeof data.size === "number"
          ? offset < data.size
          : Boolean(object(data.links).next))
          ? String(page + 1)
          : undefined,
    };
  }

  async details(
    result: CatalogResult,
    signal?: AbortSignal,
  ): Promise<CatalogResult> {
    const { data, credits, complete } = await this.workAuthors(result, signal);
    return {
      ...result,
      credits: credits.length ? credits : result.credits,
      creator:
        credits.length && (complete || !result.creator)
          ? credits.map(({ name }) => name).join(", ")
          : result.creator,
      releaseYear: result.releaseYear ?? year(data.first_publish_date),
      summary: description(data.description) || result.summary,
      coverUri:
        result.coverUri ||
        cover(Array.isArray(data.covers) ? data.covers[0] : null),
    };
  }

  async workAuthors(
    result: Pick<CatalogResult, "id" | "adapterId" | "credits">,
    signal?: AbortSignal,
  ) {
    const match = /^openlibrary:(OL\d+W)$/.exec(result.id);
    if (result.adapterId !== this.id || !match)
      throw new Error("Invalid book provider ID.");
    const data = await this.request(
      `https://openlibrary.org/works/${match[1]}.json`,
      signal,
    );
    if (data.key && data.key !== `/works/${match[1]}`)
      throw new Error("Open Library returned a different work.");
    const known = new Map(result.credits?.map((credit) => [credit.id, credit]));
    const keys = Array.isArray(data.authors)
      ? [
          ...new Set(
            data.authors.flatMap((value) => {
              const key = text(
                object(object(value).author).key || object(value).key,
              );
              const id = /^\/authors\/(OL\d+A)$/.exec(key)?.[1];
              return id ? [id] : [];
            }),
          ),
        ]
      : [];
    const authors = await Promise.all(
      keys.map(async (id) => {
        const existing = known.get(id);
        if (existing) return existing;
        const author = await this.request(
          `https://openlibrary.org/authors/${id}.json`,
          signal,
        ).catch(() => null);
        const name =
          author?.key && author.key !== `/authors/${id}`
            ? ""
            : text(author?.name);
        return name
          ? { id, name, source: "openlibrary" as const, roles: ["Author"] }
          : undefined;
      }),
    );
    const credits = authors.filter((credit) => credit !== undefined);
    return { data, credits, complete: credits.length === keys.length };
  }

  async editionDetails(
    edition: BookEdition,
    signal?: AbortSignal,
  ): Promise<BookEdition> {
    if (!/^OL\d+M$/.test(edition.id))
      throw new Error("Invalid Open Library edition ID.");
    const row = await this.request(
      `https://openlibrary.org/books/${edition.id}.json`,
      signal,
    );
    const details = bookEdition(row);
    if (!details || details.id !== edition.id)
      throw new Error("Open Library returned a different edition.");
    return {
      id: edition.id,
      title: details.title || edition.title,
      summary: details.summary || edition.summary,
      coverUri: details.coverUri || edition.coverUri,
      language: details.language || edition.language,
      format: details.format || edition.format,
      publisher: details.publisher || edition.publisher,
      publicationYear: details.publicationYear ?? edition.publicationYear,
      isbns: [...new Set([...details.isbns, ...edition.isbns])],
    };
  }

  async editionLanguages(
    workId: string,
    signal?: AbortSignal,
  ): Promise<BookLanguage[]> {
    if (!/^OL\d+W$/.test(workId))
      throw new Error("Invalid Open Library work ID.");
    const params = new URLSearchParams({
      q: `key:"/works/${workId}"`,
      fields: "key,language",
      limit: "1",
    });
    const data = await this.request(
      `https://openlibrary.org/search.json?${params}`,
      signal,
    );
    const doc = Array.isArray(data.docs) ? object(data.docs[0]) : {};
    if (doc.key !== `/works/${workId}` && doc.key !== workId) return [];
    if (!Array.isArray(doc.language)) return [];
    return [...new Set(doc.language.map(text))].flatMap((code) =>
      /^[a-z]{3}$/.test(code) && code !== "und"
        ? [{ code, name: languageName(code) }]
        : [],
    );
  }

  async editionsInLanguage(
    workId: string,
    languages: string[],
    offset: number,
    signal?: AbortSignal,
  ): Promise<BookEditionPage> {
    if (!/^OL\d+W$/.test(workId) || !Number.isSafeInteger(offset) || offset < 0)
      throw new Error("Invalid Open Library edition page.");
    if (!languages.length || languages.some((code) => !/^[a-z]{3}$/.test(code)))
      throw new Error("Invalid Open Library edition language.");
    const params = new URLSearchParams({
      work_key: workId,
      limit: String(editionPageSize),
      offset: String(offset),
      fields:
        "key,title,subtitle,language,publisher,format,publish_year,publish_date,isbn,cover_i",
      sort: "key asc",
    });
    for (const code of languages) params.append("language", code);
    const data = await this.request(
      `https://openlibrary.org/search/editions.json?${params}`,
      signal,
    );
    if (!Array.isArray(data.docs))
      throw new Error("Open Library returned invalid edition search results.");
    const editions = data.docs.flatMap((doc) => {
      const row = object(doc);
      const edition = bookEdition({
        key: text(row.key).replace(/^OL/, "/books/OL"),
        title: row.title,
        subtitle: row.subtitle,
        languages: Array.isArray(row.language)
          ? row.language.map((code) => ({ key: `/languages/${text(code)}` }))
          : [{ key: `/languages/${text(row.language)}` }],
        publishers: Array.isArray(row.publisher)
          ? row.publisher
          : [row.publisher],
        physical_format: Array.isArray(row.format)
          ? names(row.format)
          : row.format,
        publish_date: row.publish_year ?? row.publish_date,
        isbn_13: row.isbn,
        covers: [row.cover_i],
      });
      return edition ? [edition] : [];
    });
    const nextOffset = offset + data.docs.length;
    return {
      editions,
      nextOffset:
        data.docs.length && Number(data.numFound ?? data.num_found) > nextOffset
          ? nextOffset
          : undefined,
    };
  }

  async editionByIsbn(
    workId: string,
    value: string,
    signal?: AbortSignal,
  ): Promise<BookEdition | undefined> {
    const isbn = normalizeIsbn(value);
    if (!isbn || !/^OL\d+W$/.test(workId))
      throw new Error("Invalid edition lookup.");
    const row = await this.request(
      `https://openlibrary.org/isbn/${isbn}.json`,
      signal,
      { allowMissing: true },
    );
    if (
      !Array.isArray(row.works) ||
      !row.works.some((work) => object(work).key === `/works/${workId}`)
    )
      return undefined;
    const edition = bookEdition(row);
    if (edition && !edition.isbns.includes(isbn)) edition.isbns.push(isbn);
    return edition;
  }

  async editions(
    workId: string,
    offset: number,
    lookupIsbn?: string,
    signal?: AbortSignal,
  ): Promise<BookEditionPage> {
    if (!/^OL\d+W$/.test(workId) || !Number.isSafeInteger(offset) || offset < 0)
      throw new Error("Invalid Open Library edition page.");

    const data = await this.request(
      `https://openlibrary.org/works/${workId}/editions.json?limit=${editionPageSize}&offset=${offset}`,
      signal,
    );
    if (!Array.isArray(data.entries))
      throw new Error("Open Library returned an invalid edition list.");
    const editions = data.entries.flatMap((entry) => {
      const edition = bookEdition(object(entry));
      return edition ? [edition] : [];
    });
    const requestedIsbn = lookupIsbn && normalizeIsbn(lookupIsbn);
    let exact = requestedIsbn
      ? editions.find((edition) => edition.isbns.includes(requestedIsbn))
      : undefined;
    if (!offset && requestedIsbn && !exact) {
      // The ISBN may belong to an edition on a later page.
      exact = await this.editionByIsbn(workId, requestedIsbn, signal).catch(
        () => undefined,
      );
      if (signal?.aborted) throw new Error("Lookup cancelled.");
    }
    return {
      editions: exact
        ? [exact, ...editions.filter((edition) => edition.id !== exact?.id)]
        : editions,
      isbnMatchId: exact?.id,
      nextOffset:
        data.entries.length &&
        (typeof data.size === "number"
          ? offset + data.entries.length < data.size
          : Boolean(object(data.links).next))
          ? offset + data.entries.length
          : undefined,
    };
  }

  private openLibraryResult(row: Row): CatalogResult | undefined {
    const id = text(row.key).replace(/^\/works\//, "");
    if (!/^OL\d+W$/.test(id) || !text(row.title)) return undefined;
    const authorNames = Array.isArray(row.author_name) ? row.author_name : [];
    const credits: CreatorCredit[] =
      Array.isArray(row.author_key) &&
      row.author_key.length === authorNames.length
        ? row.author_key.flatMap((key, index) => {
            const id = text(key).replace(/^\/authors\//, "");
            const name = text(authorNames[index]);
            return /^OL\d+A$/.test(id) && name
              ? [{ source: "openlibrary", id, name, roles: ["Author"] }]
              : [];
          })
        : [];
    const { ratings_average: average, ratings_count: count } = row;
    return {
      id: `openlibrary:${id}`,
      adapterId: this.id,
      provider: "Open Library",
      sourceUrl: `https://openlibrary.org/works/${id}`,
      type: "Book",
      title: text(row.title),
      creator: names(row.author_name),
      ...(credits.length ? { credits: mergeCreatorCredits(credits) } : {}),
      releaseYear: year(row.first_publish_year),
      coverUri: cover(row.cover_i),
      summary: "",
      ...(typeof average === "number" &&
      average >= 1 &&
      average <= 5 &&
      typeof count === "number" &&
      Number.isSafeInteger(count) &&
      count > 0
        ? {
            communityScores: [{ source: "openlibrary", value: average, count }],
          }
        : {}),
    };
  }

  private async request(
    url: string,
    signal?: AbortSignal,
    { allowMissing = false } = {},
  ): Promise<Row> {
    if (signal?.aborted) throw new Error("Lookup cancelled.");
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort);
    const timeout = setTimeout(abort, 15000);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (allowMissing && response.status === 404) return {};
      if (response.status === 429)
        throw new Error("Open Library request limit reached. Try again later.");
      if (!response.ok)
        throw new Error(
          "Open Library is unavailable. Try again or enter manually.",
        );
      const data: unknown = await response.json();
      if (!data || typeof data !== "object" || Array.isArray(data))
        throw new Error("Open Library returned an invalid response.");
      return data as Row;
    } catch (error) {
      if (signal?.aborted) throw new Error("Lookup cancelled.");
      if (controller.signal.aborted)
        throw new Error("Open Library timed out. Try again or enter manually.");
      if (error instanceof TypeError)
        throw new Error(
          "Could not reach Open Library. Check your connection or enter manually.",
        );
      throw error;
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener("abort", abort);
    }
  }
}
