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
    fs.readFileSync(path.join(__dirname, "../src/providers/tenrai.ts"), "utf8"),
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
    fetch: async (url, options) => {
      calls.push({ url: new URL(url), options, time: Date.now() });
      const data = replies.shift();
      return {
        ok: !data?.status,
        status: data?.status ?? 200,
        headers: { get: () => "60" },
        json: async () => data,
      };
    },
  });
  const client = new exports.TenraiClient();
  return {
    anime: new exports.TenraiAdapter("anime", client),
    manga: new exports.TenraiAdapter("manga", client),
    calls,
    client,
    exports,
  };
}
const anime = {
  mal_id: 1,
  title: "Anime title",
  year: 1998,
  studios: [{ name: "Studio" }],
  images: { jpg: { large_image_url: "https://example.com/cover.jpg" } },
  synopsis: "Summary",
  episodes: 26,
};
const manga = {
  mal_id: 1,
  title: "Manga title",
  authors: [{ name: "Author" }],
  published: { from: "1994-12-05" },
};
const page = (entry, next = false) => ({
  data: [entry],
  pagination: { has_next_page: next, items: { total: next ? 25 : 1 } },
});

function loadDiscovery(api) {
  const storage = new Map();
  const discovery = {};
  const dependencies = {
    "./providers/registry": {
      tenrai: api.client,
      catalogAdapters: { "tenrai-anime": api.anime, "tenrai-manga": api.manga },
    },
    "./providers/tenrai": api.exports,
    "./repositories/discoveryCache": {
      readDiscoveryCache: async (path) => storage.get(path),
      writeDiscoveryCache: async (path, response, fetchedAt) =>
        storage.set(path, { response, fetchedAt }),
    },
  };
  vm.runInNewContext(
    ts.transpileModule(
      fs.readFileSync(path.join(__dirname, "../src/discovery.ts"), "utf8"),
      { compilerOptions: { module: ts.ModuleKind.CommonJS } },
    ).outputText,
    {
      exports: discovery,
      URLSearchParams,
      require: (name) => dependencies[name],
    },
  );
  return {
    discovery,
    clearMemoryCache: () => {
      dependencies["./providers/registry"].tenrai =
        new api.exports.TenraiClient();
    },
  };
}

test("Discovery loads seasonal pages and the archive and falls back to the matching cached page", async () => {
  const seasonal = {
    ...anime,
    type: "TV",
    season: "fall",
    score: 8.72,
    genres: [{ name: "Fantasy" }, { name: "Fantasy" }],
    themes: [{ name: "School" }],
  };
  const api = adapter([
    page(seasonal, true),
    page({ ...seasonal, mal_id: 2, score: null }),
    {
      data: [
        { year: 1998, seasons: ["fall", "summer"] },
        { year: 2026, seasons: ["fall"] },
      ],
    },
    { status: 503 },
  ]);
  const { discovery, clearMemoryCache } = loadDiscovery(api);
  const signal = new AbortController().signal;
  for (const [season, expected] of [
    ["winter", ["winter 2026", "spring 2026", "summer 2026", "fall 2025"]],
    ["spring", ["winter 2026", "spring 2026", "summer 2026", "fall 2026"]],
    ["summer", ["winter 2027", "spring 2026", "summer 2026", "fall 2026"]],
    ["fall", ["winter 2027", "spring 2027", "summer 2026", "fall 2026"]],
  ]) {
    assert.deepEqual(
      Array.from(
        discovery.nearbyAnimeSeasons({ year: 2026, season }),
        (choice) => `${choice.season} ${choice.year}`,
      ),
      expected,
    );
  }
  const first = await discovery.getSeasonLineup(null, 1, signal);
  assert.equal(first.cached, false);
  assert.equal(first.data.nextPage, 2);
  assert.equal(api.calls[0].url.pathname, "/v1/seasons/now");
  assert.equal(api.calls[0].url.searchParams.get("sfw"), "true");
  const [title] = first.data.results;
  assert.equal(title.score, 8.72);
  assert.equal(title.sourceUrl, "https://myanimelist.net/anime/1");
  assert.deepEqual(Array.from(title.genres), ["Fantasy"]);
  assert.deepEqual(Array.from(title.themes), ["School"]);
  assert.equal("rating" in title, false);

  const selection = { year: 1998, season: "fall" };
  const second = await discovery.getSeasonLineup(
    selection,
    first.data.nextPage,
    signal,
  );
  assert.equal(api.calls[1].url.pathname, "/v1/seasons/1998/fall");
  assert.equal(api.calls[1].url.searchParams.get("page"), "2");
  assert.equal(second.data.results[0].score, null);
  assert.equal(second.data.nextPage, null);

  const archive = await discovery.getSeasonArchive(signal);
  assert.equal(api.calls[2].url.pathname, "/v1/seasons");
  assert.deepEqual(
    Array.from(archive.data, (item) => item.year),
    [2026, 1998],
  );
  assert.deepEqual(Array.from(archive.data[1].seasons), ["summer", "fall"]);
  assert.equal(
    discovery.currentAnimeSeason(Date.parse("2026-12-31T15:00:00Z")).season,
    "winter",
  );

  // A cold client has no in-memory response but can still read the saved page.
  clearMemoryCache();
  const offline = await discovery.getSeasonLineup(null, 1, signal);
  assert.equal(offline.cached, true);
  assert.equal(offline.fetchedAt, first.fetchedAt);
  assert.equal(offline.data.results[0].id, title.id);
  await assert.rejects(
    discovery.getSeasonLineup({ year: 2001, season: "fall" }, 1, signal),
  );
});

test("Top manga preserves the provider's ranking, pages, and caches separately from seasonal anime", async () => {
  const api = adapter([
    {
      ...page(manga, true),
      data: [
        { ...manga, mal_id: 42, score: 9.24, chapters: 120 },
        { ...manga, score: 8.94, chapters: null },
      ],
    },
    page({ ...manga, mal_id: 8 }),
    { status: 503 },
    { status: 503 },
  ]);
  const { discovery, clearMemoryCache } = loadDiscovery(api);
  const signal = new AbortController().signal;

  const first = await discovery.getTopManga(1, signal);
  const query = api.calls[0].url;
  assert.equal(query.pathname, "/v1/top/manga");
  assert.equal(query.searchParams.get("sfw"), "true");
  assert.equal(query.searchParams.get("page"), "1");
  assert.equal(query.searchParams.get("limit"), "24");
  assert.equal(query.searchParams.get("type_exclude"), "novel,lightnovel");
  assert.equal(query.searchParams.has("filter"), false);
  assert.deepEqual(
    Array.from(first.data.results, (item) => item.id),
    ["tenrai:manga:42", "tenrai:manga:1"],
  );
  const [top, second] = first.data.results;
  assert.equal(top.type, "Manga");
  assert.equal(top.score, 9.24);
  assert.equal("rating" in top, false);
  assert.equal(top.creator, "Author");
  assert.equal(top.duration, 120);
  assert.equal(top.season, null);
  assert.equal(second.duration, null);
  assert.equal(first.data.nextPage, 2);

  const next = await discovery.getTopManga(first.data.nextPage, signal);
  assert.equal(api.calls[1].url.searchParams.get("page"), "2");
  assert.equal(next.data.nextPage, null);

  clearMemoryCache();
  const offline = await discovery.getTopManga(1, signal);
  assert.equal(offline.cached, true);
  assert.equal(offline.data.results[0].id, top.id);
  await assert.rejects(discovery.getSeasonLineup(null, 1, signal));
});

test("manga chart filters keep their pagination and cached results separate", async () => {
  const api = adapter([
    page({ ...manga, mal_id: 11 }, true),
    page({ ...manga, mal_id: 22 }),
    page({ ...manga, mal_id: 33 }),
    { status: 503 },
    { status: 503 },
  ]);
  const { discovery, clearMemoryCache } = loadDiscovery(api);
  const signal = new AbortController().signal;
  const popular = await discovery.getTopManga(1, signal, "bypopularity");
  const publishing = await discovery.getTopManga(1, signal, "publishing");
  const next = await discovery.getTopManga(
    popular.data.nextPage,
    signal,
    "bypopularity",
  );
  assert.deepEqual(
    api.calls.map(({ url }) => [
      url.pathname,
      url.searchParams.get("filter"),
      url.searchParams.get("page"),
    ]),
    [
      ["/v1/top/manga", "bypopularity", "1"],
      ["/v1/top/manga", "publishing", "1"],
      ["/v1/top/manga", "bypopularity", "2"],
    ],
  );
  assert.equal(next.data.results[0].id, "tenrai:manga:33");
  clearMemoryCache();
  for (const [chart, firstPage] of [
    ["bypopularity", popular],
    ["publishing", publishing],
  ]) {
    const cached = await discovery.getTopManga(1, signal, chart);
    assert.equal(cached.cached, true);
    assert.equal(cached.data.results[0].id, firstPage.data.results[0].id);
  }
});

test("anime search normalizes studios, image, year without status or progress", async () => {
  const api = adapter([page(anime)]);
  const result = await api.anime.search({ query: "title & alternate" });
  assert.equal(api.calls[0].url.origin, "https://api.tenrai.org");
  assert.equal(api.calls[0].url.searchParams.get("q"), "title & alternate");
  assert.equal(api.calls[0].url.searchParams.get("sfw"), "true");
  assert.equal(api.calls[0].options.headers, undefined);
  assert.equal(result.results[0].creator, "Studio");
  assert.equal(result.results[0].releaseYear, 1998);
  assert.equal(result.results[0].duration, 26);
  assert.equal(result.results[0].type, "Anime");
  assert.equal(result.results[0].adapterId, "tenrai-anime");
  assert.equal("status" in result.results[0], false);
  assert.equal("episodes" in result.results[0], false);
});
test("manga maps author and publication year and has distinct ID", async () => {
  const api = adapter([page(manga)]);
  const result = await api.manga.search({ query: "title" });
  assert.equal(result.results[0].id, "tenrai:manga:1");
  assert.equal(result.results[0].adapterId, "tenrai-manga");
  assert.equal(result.results[0].creator, "Author");
  assert.equal(result.results[0].releaseYear, 1994);
  assert.equal(result.results[0].coverUri, "");
});
test("pagination respects has_next_page", async () => {
  const api = adapter([
    { data: [anime], pagination: { has_next_page: true } },
    {
      ...page({ ...anime, mal_id: 2 }),
      pagination: { has_next_page: false, items: { total: 25 } },
    },
  ]);
  const first = await api.anime.search({ query: "title" });
  assert.equal(first.total, undefined);
  assert.equal(first.nextCursor, "2");
  const second = await api.anime.search({
    query: "title",
    cursor: first.nextCursor,
  });
  assert.equal(second.results.length, 1);
  assert.equal(second.total, 25);
  assert.equal(second.nextCursor, undefined);
  assert.equal(api.calls[1].url.searchParams.get("page"), "2");
});
test("preview fetches correct kind and ID; repeated requests use cache", async () => {
  const api = adapter([{ data: { ...manga, score: 8.7 } }]);
  const result = await api.manga.details({
    id: "tenrai:manga:1",
    adapterId: "tenrai-manga",
  });
  assert.equal(result.sourceUrl, "https://myanimelist.net/manga/1");
  assert.equal(result.communityScores[0].source, "myanimelist");
  assert.equal(result.communityScores[0].value, 8.7);
  await api.manga.details(result);
  assert.equal(api.calls.length, 1);
  assert.equal(api.calls[0].url.pathname, "/v1/manga/1");
  assert.equal(api.calls[0].url.searchParams.get("sfw"), "true");
});
test("concurrent requests are paced and serialized", async () => {
  const api = adapter([page(anime), page(manga)]);
  await Promise.all([
    api.anime.search({ query: "title" }),
    api.manga.search({ query: "title" }),
  ]);
  assert.ok(api.calls[1].time - api.calls[0].time >= 500);
});
test("rate limit honors Retry-After without another request", async () => {
  const api = adapter([{ status: 429 }]);
  await assert.rejects(api.anime.search({ query: "title" }), /limit/);
  await assert.rejects(api.manga.search({ query: "other" }), /seconds/);
  assert.equal(api.calls.length, 1);
});
test("cancelled request sends no traffic", async () => {
  const api = adapter([]);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    api.anime.search({ query: "title", signal: controller.signal }),
    /cancelled/,
  );
  assert.equal(api.calls.length, 0);
});
test("malformed and missing titles are rejected", async () => {
  const api = adapter([{ data: [{}] }]);
  await assert.rejects(api.anime.search({ query: "title" }), /invalid/);
  await assert.rejects(
    api.manga.details({ id: "invalid", adapterId: "tenrai-manga" }),
    /Invalid Tenrai/,
  );
});

test("wrong routes, kinds, and cursors are rejected before fetching", async () => {
  const api = adapter([]);
  for (const result of [
    { id: "tenrai:manga:1", adapterId: "tenrai-manga" },
    { id: "tenrai:manga:1", adapterId: "tenrai-anime" },
  ]) {
    await assert.rejects(api.anime.details(result), /Invalid Tenrai/);
  }
  await assert.rejects(
    api.manga.search({ query: "title", cursor: "0" }),
    /Invalid Tenrai/,
  );
  assert.equal(api.calls.length, 0);
});

test("Tenrai combines manga roles by work and verifies studio and director credits", async () => {
  const api = adapter([
    {
      data: [
        {
          person: { mal_id: 2, name: "Same" },
          positions: ["Episode Director"],
        },
        {
          person: { mal_id: 3, name: "Same" },
          positions: ["Director", "Storyboard"],
        },
      ],
    },
  ]);
  const [director] = await api.anime.directors(
    { id: "tenrai:anime:1" },
    new AbortController().signal,
  );
  assert.equal(api.calls[0].url.pathname, "/v1/anime/1/staff");
  assert.equal(director.id, "3");
  assert.equal(
    api.anime
      .readCreatorPage(
        {
          data: [
            { anime, position: "Episode Director" },
            { anime: { ...anime, mal_id: 4 }, position: "Director" },
          ],
        },
        director,
        1,
      )
      .results.map(({ id }) => id)
      .join(","),
    "tenrai:anime:4",
  );

  const studio = {
    id: "5",
    source: "tenrai-studio",
    name: "Studio",
    roles: ["Studio"],
  };
  const studios = api.anime.readCreatorPage(
    {
      data: [
        { ...anime, producers: [{ mal_id: 5 }] },
        { ...anime, mal_id: 2, studios: [{ mal_id: 5, name: "Studio" }] },
      ],
      pagination: { has_next_page: true },
    },
    studio,
    1,
  );
  assert.equal(studios.results.map(({ id }) => id).join(","), "tenrai:anime:2");
  assert.equal(studios.nextCursor, "2");

  const author = {
    id: "5",
    source: "tenrai-manga",
    name: "Author",
    roles: ["Author"],
  };
  const works = api.manga.readCreatorPage(
    {
      data: [
        { manga, position: "Story" },
        { manga, position: "Art" },
      ],
    },
    author,
    1,
  ).results;
  assert.equal(works.length, 1);
  assert.equal(works[0].creatorWorkRoles.join(","), "Story,Art");
});

test("Tenrai resolves missing manga roles for the credited person, including overlapping credits", async () => {
  const api = adapter([
    {
      data: [
        { mal_id: 5, name: "Author" },
        { mal_id: 99, name: "Author" },
      ],
    },
    { data: [{ mal_id: 5, name: "Author" }] },
  ]);
  const author = {
    id: "5",
    source: "tenrai-manga",
    name: "Author",
    roles: ["Author"],
  };
  const credits = await api.manga.mangaAuthorRoles(
    { id: "tenrai:manga:1", credits: [author] },
    new AbortController().signal,
  );
  assert.equal(credits.length, 1);
  assert.equal(credits[0].id, "5");
  assert.equal(credits[0].roles.join(","), "Story,Art");
  assert.equal(api.calls[0].url.searchParams.get("manga"), "1");
});
