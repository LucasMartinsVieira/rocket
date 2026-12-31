const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const ts = require("typescript");
const { catalog } = require("./helpers/catalog-module.cjs");

function adapter(replies) {
  const calls = [];
  const exports = {};
  const code = ts.transpileModule(
    fs.readFileSync(path.join(__dirname, "../src/providers/books.ts"), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } },
  ).outputText;
  vm.runInNewContext(code, {
    exports,
    require: (name) => {
      assert.equal(name, "../catalog");
      return catalog;
    },
    URLSearchParams,
    AbortController,
    setTimeout,
    clearTimeout,
    fetch: async (url) => {
      const parsed = new URL(url);
      assert.equal(parsed.origin, "https://openlibrary.org");
      assert.equal(parsed.searchParams.has("key"), false);
      calls.push(parsed);
      assert.ok(replies.length, "Unexpected request");
      const data = replies.shift();
      return {
        ok: !data?.status,
        status: data?.status ?? 200,
        json: async () => data,
      };
    },
  });
  return { books: new exports.BooksAdapter(), calls };
}

const work = {
  key: "/works/OL123W",
  title: "Book title",
  author_name: ["Author"],
  first_publish_year: 1954,
  cover_i: 123,
};

test("Open Library search is keyless and normalizes ISBN and metadata", async () => {
  const { books, calls } = adapter([{ docs: [work], numFound: 1 }]);
  const page = await books.search({ query: "ISBN: 978-0-123-45678-9" });
  assert.equal(calls[0].pathname, "/search.json");
  assert.equal(calls[0].searchParams.get("q"), "isbn:9780123456789");
  assert.equal(page.total, 1);
  const [result] = page.results;
  assert.equal(result.id, "openlibrary:OL123W");
  assert.equal(result.adapterId, books.id);
  assert.equal(result.provider, "Open Library");
  assert.equal(result.creator, "Author");
  assert.equal(result.releaseYear, 1954);
  assert.equal(
    result.coverUri,
    "https://covers.openlibrary.org/b/id/123-M.jpg?default=false",
  );
  assert.equal("status" in result, false);
});

test("saved books resolve author IDs through the work, ignoring mismatched people", async () => {
  const { books, calls } = adapter([
    {
      key: work.key,
      authors: [
        { author: { key: "/authors/OL1A" } },
        { author: { key: "/authors/OL2A" } },
      ],
    },
    { key: "/authors/OL1A", name: "First" },
    { key: "/authors/OL3A", name: "Other" },
  ]);
  const { credits, complete } = await books.workAuthors({
    id: "openlibrary:OL123W",
    adapterId: "books",
  });
  assert.deepEqual(
    calls.map((call) => call.pathname),
    ["/works/OL123W.json", "/authors/OL1A.json", "/authors/OL2A.json"],
  );
  assert.deepEqual(
    Array.from(credits, (credit) => credit.id),
    ["OL1A"],
  );
  assert.equal(complete, false);
});

test("Open Library pagination uses the returned cursor and stops on the final page", async () => {
  const { books, calls } = adapter([
    { docs: [work], numFound: 12 },
    { docs: [{ ...work, key: "/works/OL456W" }], num_found: 12 },
  ]);
  const first = await books.search({ query: "title & author" });
  const second = await books.search({
    query: "title & author",
    cursor: first.nextCursor,
  });
  assert.equal(calls[0].searchParams.get("page"), "1");
  assert.equal(calls[1].searchParams.get("page"), "2");
  assert.equal(calls[1].searchParams.get("q"), "title & author");
  assert.equal(second.results[0].id, "openlibrary:OL456W");
  assert.equal(second.nextCursor, undefined);
});

const childrenOfDune = {
  key: "/works/OL893516W",
  author_key: ["OL79034A"],
  author_name: ["Frank Herbert"],
  first_publish_year: 1976,
  title: "Children of Dune",
  cover_i: 6976407,
  editions: { docs: [{ title: "Filhos de Duna", cover_i: 14545225 }] },
};
const standaloneEdition = {
  key: "/works/OL9156504M",
  title: "Filhos de Duna, Os",
};

test("Portuguese title search keeps valid works alongside standalone editions and malformed hits", async () => {
  const { books, calls } = adapter([
    { docs: [standaloneEdition, childrenOfDune, {}], numFound: 3 },
    { key: childrenOfDune.key, description: "Synopsis" },
  ]);
  const page = await books.search({ query: "filhos de duna" });
  assert.equal(calls.length, 1);
  assert.match(calls[0].searchParams.get("fields"), /editions\.title/);
  assert.equal(page.results.length, 1);
  const [result] = page.results;
  assert.equal(result.id, "openlibrary:OL893516W");
  assert.equal(result.sourceUrl, "https://openlibrary.org/works/OL893516W");
  assert.equal(result.title, "Filhos de Duna");
  assert.equal(result.bookWorkTitle, "Children of Dune");
  assert.equal(result.creator, "Frank Herbert");
  assert.equal(result.releaseYear, 1976);
  assert.match(result.coverUri, /14545225-M\.jpg/);
  assert.equal(result.bookEdition, undefined);
  const preview = await books.details(result);
  assert.equal(calls[1].pathname, `${childrenOfDune.key}.json`);
  assert.equal(preview.title, result.title);
  assert.equal(preview.summary, "Synopsis");
});

test("when only an edition ID matches, retry without the Portuguese article and paginate that search", async () => {
  const { books, calls } = adapter([
    { docs: [standaloneEdition], numFound: 1 },
    { docs: [childrenOfDune], numFound: 11 },
    { docs: [work], numFound: 11 },
  ]);
  const query = "Os Filhos de Duna";
  const first = await books.search({ query });
  assert.equal(first.results[0].title, "Filhos de Duna");
  const second = await books.search({ query, cursor: first.nextCursor });
  assert.deepEqual(
    calls.map(({ searchParams }) => [
      searchParams.get("q"),
      searchParams.get("page"),
    ]),
    [
      [query, "1"],
      ["Filhos de Duna", "1"],
      ["Filhos de Duna", "2"],
    ],
  );
  assert.equal(second.nextCursor, undefined);
});

test("translated titles match without accents but unrelated editions never replace the work", async () => {
  const doc = {
    ...work,
    title: "The Lord of the Rings",
    editions: { docs: [{ title: "O Senhor dos Anéis" }] },
  };
  const response = { docs: [doc], numFound: 1 };
  const { books, calls } = adapter([response, response, response]);
  const translated = await books.search({ query: "O Senhor dos Aneis" });
  assert.equal(translated.results[0].title, "O Senhor dos Anéis");
  assert.match(translated.results[0].coverUri, /123-M\.jpg/);
  for (const query of ["Author", "The Lord of the Rings"]) {
    const { results } = await books.search({ query });
    assert.equal(results[0].title, doc.title);
  }
  assert.equal(calls.length, 3);
});

test("Trending books preserve Open Library order and cache each page with its original retrieval time", async () => {
  const chart = Array.from({ length: 25 }, (_, index) => ({
    ...work,
    key: `/works/OL${200 - index}W`,
  }));
  const { books, calls } = adapter([
    { docs: chart.slice(0, 24), numFound: chart.length },
    { docs: chart.slice(24), num_found: chart.length },
    { status: 503 },
    { status: 503 },
    { status: 503 },
    { docs: [{ ...work, key: chart[0].key }], numFound: 1 },
  ]);
  const cache = new Map();
  const exports = {};
  const code = ts.transpileModule(
    fs.readFileSync(path.join(__dirname, "../src/discovery.ts"), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } },
  ).outputText;
  vm.runInNewContext(code, {
    exports,
    require: (name) =>
      ({
        "./providers/igdb": {},
        "./providers/tenrai": {},
        "./providers/registry": { catalogAdapters: { books } },
        "./repositories/discoveryCache": {
          readDiscoveryCache: async (key) => cache.get(key),
          writeDiscoveryCache: async (key, response, fetchedAt) =>
            cache.set(key, { response, fetchedAt }),
        },
      })[name],
  });
  const { getTrendingBooks } = exports;
  const signal = new AbortController().signal;
  const first = await getTrendingBooks(1, signal);
  const second = await getTrendingBooks(first.data.nextPage, signal);
  assert.equal(calls[0].pathname, "/search.json");
  assert.equal(calls[0].searchParams.get("q"), "trending_z_score:{0 TO *]");
  assert.equal(calls[0].searchParams.get("sort"), "trending");
  assert.equal(calls[1].searchParams.get("page"), "2");
  assert.equal(second.data.nextPage, null);
  assert.deepEqual(
    [...first.data.results, ...second.data.results].map((result) => result.id),
    chart.map((row) => row.key.replace("/works/", "openlibrary:")),
  );

  for (const [page, fresh] of [
    [1, first],
    [2, second],
  ]) {
    const cached = await getTrendingBooks(page, signal);
    assert.equal(cached.cached, true);
    assert.equal(cached.fetchedAt, fresh.fetchedAt);
    assert.deepEqual(cached.data, fresh.data);
  }
  await assert.rejects(
    getTrendingBooks(3, signal),
    /Open Library is unavailable/,
  );

  const {
    results: [isbnResult],
  } = await books.search({ query: "9780140328721" });
  assert.equal(isbnResult.id, first.data.results[0].id);
  assert.equal(isbnResult.sourceUrl, first.data.results[0].sourceUrl);
});

test("no matches returns an empty page, without a fallback request", async () => {
  const { books, calls } = adapter([{ docs: [], numFound: 0 }]);
  const page = await books.search({ query: "no matches" });
  assert.equal(page.results.length, 0);
  assert.equal(page.total, 0);
  assert.equal(page.nextCursor, undefined);
  assert.equal(calls.length, 1);
});

test("previews enrich Open Library results and preserve existing search metadata", async () => {
  const { books, calls } = adapter([
    {
      docs: [
        {
          ...work,
          cover_i: null,
          first_publish_year: null,
          ratings_average: 4.123,
          ratings_count: 42,
        },
        { ...work, key: "/works/OL456W", ratings_average: 0, ratings_count: 0 },
      ],
      numFound: 2,
    },
    { description: { value: "Synopsis" }, covers: [456] },
  ]);
  const page = await books.search({ query: "book" });
  assert.match(
    calls[0].searchParams.get("fields"),
    /ratings_average,ratings_count/,
  );
  assert.equal(page.results[0].coverUri, "");
  assert.equal(page.results[0].releaseYear, null);
  assert.equal(page.results[1].communityScores, undefined);
  const result = await books.details(page.results[0]);
  assert.equal(calls[1].pathname, "/works/OL123W.json");
  assert.equal(result.creator, "Author");
  assert.equal(result.summary, "Synopsis");
  const [score] = result.communityScores;
  assert.equal(score.source, "openlibrary");
  assert.equal(score.value, 4.123);
  assert.equal(score.count, 42);
  assert.equal(calls.length, 2);
  assert.equal(
    result.coverUri,
    "https://covers.openlibrary.org/b/id/456-M.jpg?default=false",
  );
  assert.equal(result.sourceUrl, "https://openlibrary.org/works/OL123W");
});

test("Open Library failures and malformed book data do not trigger a fallback", async () => {
  for (const [reply, message] of [
    [{ status: 429 }, /Open Library request limit/],
    [{ status: 503 }, /Open Library is unavailable.*enter manually/],
    [{ docs: "invalid" }, /invalid search response/],
    [{ docs: [{}] }, /invalid book/],
  ]) {
    const { books, calls } = adapter([reply]);
    await assert.rejects(books.search({ query: "book" }), message);
    assert.equal(calls.length, 1);
  }
});

test("cancelled lookups and invalid cursors or IDs never send a request", async () => {
  const { books, calls } = adapter([]);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    books.search({ query: "book", signal: controller.signal }),
    /cancelled/,
  );
  await assert.rejects(
    books.search({ query: "book", cursor: "not-a-page" }),
    /Invalid book search page/,
  );
  await assert.rejects(
    books.details({ adapterId: "books", id: "invalid-book-id" }),
    /Invalid book provider ID/,
  );
  assert.equal(calls.length, 0);
});

test("ISBN lookup pins an edition outside the first page and keeps work identity", async () => {
  const isbn = "9780140328721";
  const { books, calls } = adapter([
    { docs: [work], numFound: 1 },
    {
      size: 2,
      entries: [{ key: "/books/OL100M", title: "Other edition" }],
    },
    {
      key: "/books/OL101M",
      works: [{ key: work.key }],
      title: "Translated title",
      languages: [{ key: "/languages/fra" }],
      publishers: ["Publisher"],
      physical_format: "Paperback",
      publish_date: "c1988",
      isbn_13: [isbn],
      covers: [-1, 999],
    },
    { size: 2, entries: [{ key: "/books/OL101M" }] },
  ]);
  const {
    results: [result],
  } = await books.search({ query: isbn });
  const page = await books.editions("OL123W", 0, result.bookLookupIsbn);
  assert.equal(result.id, "openlibrary:OL123W");
  assert.equal(result.releaseYear, 1954);
  assert.equal(page.isbnMatchId, "OL101M");
  const [edition] = page.editions;
  assert.equal(edition.title, "Translated title");
  assert.equal(edition.language, "French");
  assert.equal(edition.publisher, "Publisher");
  assert.equal(edition.format, "Paperback");
  assert.equal(edition.publicationYear, 1988);
  assert.equal(edition.isbns[0], isbn);
  assert.match(edition.coverUri, /999-M\.jpg/);
  assert.equal(calls[1].pathname, "/works/OL123W/editions.json");
  assert.equal(calls[2].pathname, `/isbn/${isbn}.json`);
  const last = await books.editions("OL123W", page.nextOffset, isbn);
  assert.equal(calls[3].searchParams.get("offset"), "1");
  assert.equal(last.nextOffset, undefined);
});

test("manual ISBN lookup normalizes ISBN-10 and requires the current work", async () => {
  const row = { key: "/books/OL101M", works: [{ key: work.key }] };
  const { books, calls } = adapter([
    row,
    { ...row, works: [{ key: "/works/OL999W" }] },
    { status: 404 },
    { status: 503 },
  ]);
  await assert.rejects(books.editionByIsbn("OL123W", "123"), /Invalid/);
  await assert.rejects(books.editionByIsbn("bad", "080442957X"), /Invalid/);
  assert.equal(calls.length, 0);
  const result = await books.editionByIsbn("OL123W", " ISBN: 0-8044-2957-x ");
  assert.equal(calls[0].pathname, "/isbn/080442957X.json");
  assert.equal(result.id, "OL101M");
  assert.equal(result.isbns[0], "080442957X");
  assert.equal(await books.editionByIsbn("OL123W", "080442957X"), undefined);
  assert.equal(await books.editionByIsbn("OL123W", "080442957X"), undefined);
  await assert.rejects(
    books.editionByIsbn("OL123W", "080442957X"),
    /unavailable/,
  );
});

test("a failed, unrelated, or missing ISBN edition leaves the work editions available", async () => {
  const isbn = "9780140328721";
  for (const reply of [
    { status: 503 },
    { key: "/books/OL101M", works: [{ key: "/works/OL999W" }] },
  ]) {
    const { books } = adapter([
      { entries: [{ key: "/books/OL100M", title: "Other edition" }] },
      reply,
    ]);
    const page = await books.editions("OL123W", 0, isbn);
    assert.equal(page.isbnMatchId, undefined);
    assert.equal(page.editions[0].id, "OL100M");
  }
});

test("indexed languages can find Portuguese editions beyond the first work page", async () => {
  const { books, calls } = adapter([
    { docs: [{ key: work.key, language: ["eng", "por", "und", "por"] }] },
    {
      numFound: 22,
      docs: [
        {
          key: "OL101M",
          title: "Título",
          language: ["por"],
          publisher: ["Editora"],
          format: "Paperback",
          publish_year: 2014,
          isbn: ["9780140328721"],
          cover_i: 999,
        },
      ],
    },
  ]);
  const languages = await books.editionLanguages("OL123W");
  assert.equal(calls[0].searchParams.get("q"), 'key:"/works/OL123W"');
  assert.equal(languages.length, 2);
  const portuguese = languages.find(
    (language) => language.name === "Portuguese",
  );
  assert.equal(portuguese.code, "por");
  const page = await books.editionsInLanguage("OL123W", [portuguese.code], 20);
  assert.equal(calls[1].pathname, "/search/editions.json");
  assert.equal(calls[1].searchParams.get("work_key"), "OL123W");
  assert.equal(calls[1].searchParams.get("offset"), "20");
  assert.equal(calls[1].searchParams.get("language"), "por");
  assert.equal(page.nextOffset, 21);
  const [edition] = page.editions;
  assert.equal(edition.id, "OL101M");
  assert.equal(edition.language, "Portuguese");
  assert.equal(edition.publisher, "Editora");
  assert.equal(edition.format, "Paperback");
  assert.equal(edition.publicationYear, 2014);
  assert.match(edition.coverUri, /999-M\.jpg/);
});

test("edition details read the edition description and preserve available indexed fields", async () => {
  const { books, calls } = adapter([
    {
      docs: [
        {
          key: "/books/OL101M",
          title: "Título",
          language: ["por"],
          cover_i: 999,
        },
      ],
      numFound: 1,
    },
    {
      key: "/books/OL101M",
      description: { type: "/type/text", value: " Resumo da edição. " },
    },
  ]);
  const indexed = await books.editionsInLanguage("OL123W", ["por"], 0);
  const details = await books.editionDetails(indexed.editions[0]);
  assert.equal(calls[1].pathname, "/books/OL101M.json");
  assert.equal(details.summary, "Resumo da edição.");
  assert.equal(details.title, "Título");
  assert.match(details.coverUri, /999-M\.jpg/);
});

test("Open Library uses distinct author IDs for identical names and paginates works", async () => {
  const workData = {
    key: "/works/OL123W",
    title: "Book title",
    covers: [-1, 123],
  };
  const { books, calls } = adapter([
    {
      docs: [
        {
          ...work,
          author_name: ["Same name", "Same name"],
          author_key: ["OL1A", "OL2A"],
        },
      ],
    },
    {
      entries: Array.from({ length: 24 }, (_, index) => ({
        ...workData,
        key: `/works/OL${index + 1}W`,
      })),
      size: 25,
    },
    { entries: [workData], size: 25 },
  ]);
  const {
    results: [result],
  } = await books.search({ query: "Book title" });
  assert.equal(result.credits.length, 2);
  assert.equal(result.credits[0].name, result.credits[1].name);
  assert.equal(result.credits[1].id, "OL2A");
  const author = result.credits[1];
  const signal = new AbortController().signal;
  const first = books.readAuthorPage(
    await books.authorPage(author.id, 1, signal),
    author,
    1,
  );
  const second = books.readAuthorPage(
    await books.authorPage(author.id, Number(first.nextCursor), signal),
    author,
    2,
  );
  assert.equal(calls[1].pathname, "/authors/OL2A/works.json");
  assert.equal(calls[2].searchParams.get("offset"), "24");
  assert.equal(second.results[0].id, "openlibrary:OL123W");
  assert.match(second.results[0].coverUri, /\/123-M.jpg/);
  assert.equal(second.nextCursor, undefined);
});
