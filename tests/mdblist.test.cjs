const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const ts = require("typescript");
const { mount, nodes, text } = require("./helpers/native-ui.cjs");

function load(file, context) {
  const exports = {};
  vm.runInNewContext(
    ts.transpileModule(
      fs.readFileSync(path.join(__dirname, "../src", file), "utf8"),
      { compilerOptions: { module: ts.ModuleKind.CommonJS } },
    ).outputText,
    { exports, ...context },
  );
  return exports;
}

function adapter(replies, { kind = "movie", key = "test-key" } = {}) {
  const calls = [];
  const { MdblistAdapter } = load("providers/mdblist.ts", {
    URLSearchParams,
    AbortController,
    setTimeout,
    clearTimeout,
    fetch: async (url, options) => {
      calls.push({ url: new URL(url), options });
      const { data, status = 200 } = replies.shift();
      return { ok: status === 200, status, json: async () => data };
    },
  });
  return { mdb: new MdblistAdapter(async () => key, kind), calls };
}

const movie = {
  title: "A & B",
  year: 2024,
  type: "movie",
  ids: { imdbid: "tt1234567" },
};
const series = {
  title: "Series",
  release_year: 2020,
  mediatype: "show",
  imdb_id: "tt7654321",
};

test("MDBList searches by title and enriches a movie preview", async () => {
  const { mdb, calls } = adapter([
    { data: { search: [movie, { ...movie, adult: 1 }], total: 2 } },
    {
      data: {
        ...movie,
        runtime: 105,
        description: "Synopsis",
        poster: "https://example.org/poster.jpg",
        ratings: [
          { source: "popcorn", value: 0, score: 0 },
          { source: "letterboxd", value: 8.3, score: 83 },
          { source: "imdb", value: 8.1, score: 81 },
          { source: "tomatoes", value: 97, score: 97 },
          { source: "metacritic", value: 75 },
        ],
      },
    },
  ]);
  const first = await mdb.search({ query: movie.title });
  assert.equal(first.results.length, 1);
  assert.equal(calls[0].url.origin, "https://api.mdblist.com");
  assert.equal(calls[0].url.pathname, "/search/movie");
  assert.equal(calls[0].url.searchParams.get("query"), movie.title);
  assert.equal(calls[0].url.searchParams.get("apikey"), "test-key");
  const preview = await mdb.details(first.results[0]);
  assert.equal(calls[1].url.pathname, "/imdb/movie/tt1234567/");
  assert.equal(preview.id, "mdblist-movie:tt1234567");
  assert.equal(preview.sourceUrl, "https://mdblist.com/movie/tt1234567");
  assert.equal(preview.coverUri, "https://example.org/poster.jpg");
  assert.equal(preview.summary, "Synopsis");
  assert.equal(preview.duration, 105);
  assert.deepEqual(
    Array.from(preview.communityScores, ({ source, value }) => [source, value]),
    [
      ["imdb", 8.1],
      ["tomatoes", 97],
      ["popcorn", 0],
      ["letterboxd", 4.15],
    ],
  );
  assert.equal(calls.length, 2);
});

test("MDBList omits unavailable or invalid preview scores", async () => {
  const { mdb } = adapter(
    [
      {
        data: {
          ...series,
          ratings: [
            { source: "imdb", value: 81 },
            { source: "tomatoes", value: null },
            { source: "popcorn", value: -1 },
            { source: "letterboxd", value: 8.3, score: null },
          ],
        },
      },
    ],
    { kind: "show" },
  );
  const preview = await mdb.details({
    id: "mdblist-show:tt7654321",
    adapterId: "mdblist-show",
  });
  assert.equal(preview.communityScores.length, 0);
});

test("Discovery renders MDBList scores in the opened title preview", () => {
  const title = {
    id: "mdblist-movie:tt1234567",
    title: "A movie",
    type: "Movie",
    sourceUrl: "https://mdblist.com/movie/tt1234567",
  };
  const communityScores = [
    { source: "imdb", value: 8.1 },
    { source: "tomatoes", value: 97 },
    { source: "popcorn", value: 80 },
    { source: "letterboxd", value: 4.15 },
  ];
  const scores = mount(
    "components/CatalogScores/CatalogScores.tsx",
    "CatalogScores",
    {},
    { "../Icon": { Icon: "Icon" } },
  );
  const ui = mount(
    "screens/DiscoveryScreen/DiscoveryScreen.tsx",
    "DiscoveryScreen",
    { entries: [], onNested() {} },
    {
      react: {
        useState: (initial) => {
          if (!Array.isArray(initial)) return [initial, () => {}];
          return [
            routes,
            (update) => {
              routes = update(routes);
            },
          ];
        },
        useCallback: (callback) => callback,
        useEffect() {},
      },
      "../../catalog": {
        discoverySourceKey: () => "",
        matchesMdblistEntry: () => false,
      },
      "../../catalogSearch": {},
      "../../creatorWorks": {},
      "../../components/BookEditionControl": {},
      "../../components/RelatedTitles": { RelatedTitles: "RelatedTitles" },
      "../../components/CreatorCredits": {},
      "../../components/CatalogScores": { CatalogScores: scores.render },
      "../../components/Icon": {},
      "../../components/MediaUI": {},
      "../../discovery": {
        currentAnimeSeason: () => ({ season: "winter", year: 2026 }),
      },
      "../../model": {
        formatDuration: () => null,
        openLibraryWorkId: () => null,
      },
      "./upcomingReleases": {},
      "./useDiscoveryRequest": {
        useDiscoveryRequest: () => ({
          result: { data: { ...title, communityScores } },
        }),
      },
    },
  );
  let routes = [];
  const shelf = nodes(ui.render()).find(
    (node) => node.props.heading === "Most watched movies",
  );
  shelf.props.onTitle(title);
  const route = nodes(ui.render()).find((node) => node.props.title === title);
  const preview = route.type(route.props);
  const panel = nodes(preview.type(preview.props)).find(
    (node) => node.type === scores.render,
  );
  const content = text(panel.type(panel.props));
  assert.match(content, /IMDb score\s+8\.1 \/ 10/);
  assert.match(content, /Rotten Tomatoes\s+97%\s+Critics’ score/);
  assert.match(content, /Rotten Tomatoes\s+80%\s+Audience score/);
  assert.match(content, /Letterboxd\s+4\.15 \/ 5\s+Community score/);
  const credit = {
    id: "OL42A",
    name: "Author",
    roles: ["Author"],
    source: "openlibrary",
  };
  const book = { id: "openlibrary:OL42W", type: "Book", title: "A book" };
  const books = nodes(ui.render()).find(
    (node) => node.props.heading === "Trending books",
  );
  books.props.onTitle(book);
  nodes(ui.render())
    .find((node) => node.props.title === book)
    .props.onCreator(credit);
  const gridTree = ui.render();
  const grid = nodes(gridTree).find((node) => node.props.credit === credit);
  assert.ok(grid);
  assert.ok(nodes(gridTree).some((node) => node.props.title === book));
  grid.props.onTitle({ ...book, id: "openlibrary:OL17W" });
  const workTree = ui.render();
  const workPreview = nodes(workTree).find(
    (node) => node.props.title?.id === "openlibrary:OL17W",
  );
  workPreview.props.onBack();
  assert.ok(nodes(ui.render()).some((node) => node.props.credit === credit));
  grid.props.onBack();
  assert.ok(nodes(ui.render()).some((node) => node.props.title === book));
});

test("MDBList routes IMDb lookups by media type and distinguishes missing titles", async () => {
  const { mdb, calls } = adapter(
    [{ data: series }, { status: 404 }, { status: 429 }],
    { kind: "show" },
  );
  const result = await mdb.search({ query: " TT7654321 " });
  assert.equal(calls[0].url.pathname, "/imdb/show/tt7654321/");
  assert.equal(result.results[0].type, "TV Show");
  assert.equal(result.results[0].releaseYear, 2020);
  assert.equal((await mdb.search({ query: "tt0000001" })).total, 0);
  await assert.rejects(mdb.search({ query: "Series" }), /request limit/);
  assert.equal(calls.length, 3);
  const unconfigured = adapter([], { key: null });
  await assert.rejects(
    unconfigured.mdb.search({ query: "Series" }),
    /MDBList API key/,
  );
  assert.equal(unconfigured.calls.length, 0);
});

test("MDBList fills missing search posters with one batch and keeps results if it fails", async () => {
  const existing = "https://example.org/existing.jpg";
  const one = { ...movie, ids: { ...movie.ids, traktid: 123 } };
  const two = {
    ...movie,
    ids: { imdbid: "tt2222222", traktid: 456 },
    poster: existing,
  };
  const three = { ...movie, ids: { imdbid: "tt3333333", traktid: 789 } };
  const data = { search: [one, two, three] };
  const { mdb, calls } = adapter([
    { data },
    {
      data: [{ ids: { trakt: 789 }, poster: "https://example.org/third.jpg" }],
    },
    { data },
    { status: 429 },
  ]);
  const first = await mdb.search({ query: "Movie" });
  assert.equal(calls[1].url.pathname, "/trakt/movie/");
  assert.equal(calls[1].options.method, "POST");
  assert.deepEqual(JSON.parse(calls[1].options.body), { ids: [123, 789] });
  assert.deepEqual(
    Array.from(first.results, (item) => item.coverUri),
    ["", existing, "https://example.org/third.jpg"],
  );
  const fallback = await mdb.search({ query: "Movie" });
  assert.deepEqual(
    Array.from(fallback.results, (item) => item.coverUri),
    ["", existing, ""],
  );
  assert.equal(calls.length, 4);
});

test("weekly charts preserve provider order, use opaque cursors, and cache separately", async () => {
  const cursor = "next/page+1=";
  const movies = adapter([
    {
      data: {
        movies: [{ ...movie, ids: { mdblist: "abc" } }, movie],
        next_cursor: cursor,
      },
    },
    { data: { movies: [movie] } },
    { status: 503 },
    { status: 503 },
  ]);
  const shows = adapter([{ data: { shows: [series] } }], { kind: "show" });
  const cache = new Map();
  const maxAge = 7 * 24 * 60 * 60 * 1000;
  const { getMostWatched } = load("discovery.ts", {
    require: (name) =>
      ({
        "./providers/registry": {
          catalogAdapters: {
            "mdblist-movie": movies.mdb,
            "mdblist-show": shows.mdb,
          },
        },
        "./providers/igdb": {},
        "./providers/tenrai": {},
        "./repositories/discoveryCache": {
          weeklyChartMaxAge: maxAge,
          readDiscoveryCache: async (key) => cache.get(key),
          writeDiscoveryCache: async (key, response, fetchedAt) =>
            cache.set(key, { response, fetchedAt }),
        },
      })[name],
  });
  const signal = new AbortController().signal;
  const first = await getMostWatched("movie", signal);
  assert.deepEqual(
    Array.from(first.data.results, (item) => item.id),
    ["mdblist-movie:abc", "mdblist-movie:tt1234567"],
  );
  assert.equal(first.data.nextPage, cursor);
  assert.equal(
    movies.calls[0].url.pathname,
    "/lists/official/most-watched-week/items",
  );
  assert.equal(movies.calls[0].url.searchParams.get("mediatype"), "movie");
  const tv = await getMostWatched("show", signal);
  assert.equal(tv.data.results[0].id, "mdblist-show:tt7654321");
  assert.equal(shows.calls[0].url.searchParams.get("mediatype"), "show");
  const second = await getMostWatched("movie", signal, first.data.nextPage);
  assert.equal(movies.calls[1].url.searchParams.get("cursor"), cursor);
  assert.equal(second.data.nextPage, null);
  await getMostWatched("movie", signal);
  assert.equal(movies.calls.length, 2);
  const stored = cache.get("mdblist/most-watched-week/movie/first");
  stored.fetchedAt -= 60 * 60 * 1000;
  assert.equal((await getMostWatched("movie", signal)).cached, true);
  stored.fetchedAt -= maxAge;
  await assert.rejects(
    getMostWatched("movie", signal),
    /MDBList is unavailable/,
  );
});
