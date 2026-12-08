const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const ts = require("typescript");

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
