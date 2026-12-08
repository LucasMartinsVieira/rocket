const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const ts = require("typescript");

const code = ts.transpileModule(
  fs.readFileSync(path.join(__dirname, "../src/providers/tmdb.ts"), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS } },
).outputText;

function adapter(replies, { kind = "movie", token = "test-token" } = {}) {
  const calls = [];
  const exports = {};
  vm.runInNewContext(code, {
    exports,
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
  return { tmdb: new exports.TmdbAdapter(async () => token, kind), calls };
}

const movie = {
  id: 123,
  title: "A & B",
  release_date: "2024-01-02",
  poster_path: "/poster.jpg",
  overview: "Movie synopsis.",
};
const series = { id: 123, name: "Series", first_air_date: "2020-04-01" };

test("Discovery preserves TMDB weekly order and caches movies and TV separately", async () => {
  const { tmdb, calls } = adapter([
    {
      data: {
        page: 1,
        total_pages: 2,
        results: [
          { ...movie, id: 987 },
          { ...movie, id: 456, adult: true },
          movie,
        ],
      },
    },
    { data: { page: 2, total_pages: 2, results: [{ ...movie, id: 321 }] } },
    { status: 503 },
    { status: 503 },
  ]);
  const tv = adapter(
    [
      { data: { page: 1, total_pages: 2, results: [series] } },
      { data: { page: 2, total_pages: 2, results: [{ ...series, id: 456 }] } },
      { status: 503 },
    ],
    { kind: "tv" },
  );
  const cache = new Map();
  const discovery = {};
  const maxAge = 7 * 24 * 60 * 60 * 1000;
  vm.runInNewContext(
    ts.transpileModule(
      fs.readFileSync(path.join(__dirname, "../src/discovery.ts"), "utf8"),
      { compilerOptions: { module: ts.ModuleKind.CommonJS } },
    ).outputText,
    {
      exports: discovery,
      require: (name) =>
        ({
          "./providers/registry": {
            catalogAdapters: { "tmdb-movie": tmdb, "tmdb-tv": tv.tmdb },
          },
          "./providers/igdb": {},
          "./providers/tenrai": {},
          "./repositories/discoveryCache": {
            tmdbDiscoveryMaxAge: maxAge,
            readDiscoveryCache: async (key) => cache.get(key),
            writeDiscoveryCache: async (key, response, fetchedAt) =>
              cache.set(key, { response, fetchedAt }),
          },
        })[name],
    },
  );
  const signal = new AbortController().signal;
  const first = await discovery.getTmdbTrending("movie", 1, signal);
  assert.deepEqual(
    Array.from(first.data.results, (item) => item.id),
    ["tmdb-movie:987", "tmdb-movie:123"],
  );
  assert.equal(first.data.nextPage, 2);
  assert.equal(calls[0].url.pathname, "/3/trending/movie/week");
  assert.equal(calls[0].options.headers.Authorization, "Bearer test-token");
  const second = await discovery.getTmdbTrending("movie", 2, signal);
  assert.equal(second.data.results[0].id, "tmdb-movie:321");
  assert.equal(second.data.nextPage, null);
  assert.equal(calls[1].url.searchParams.get("page"), "2");
  await discovery.getTmdbTrending("movie", 1, signal);
  assert.equal(calls.length, 2);

  const firstTv = await discovery.getTmdbTrending("tv", 1, signal);
  assert.equal(firstTv.data.results[0].id, "tmdb-tv:123");
  assert.equal(firstTv.data.results[0].type, "TV Show");
  assert.equal(firstTv.data.results[0].releaseYear, 2020);
  assert.equal(firstTv.data.nextPage, 2);
  assert.equal(tv.calls[0].url.pathname, "/3/trending/tv/week");
  assert.equal(tv.calls[0].options.headers.Authorization, "Bearer test-token");
  const secondTv = await discovery.getTmdbTrending("tv", 2, signal);
  assert.equal(tv.calls[1].url.searchParams.get("page"), "2");
  assert.equal(secondTv.data.results[0].id, "tmdb-tv:456");
  assert.equal(secondTv.data.nextPage, null);
  cache.get("tmdb/trending/tv/week/1").fetchedAt -= 60 * 60 * 1000;
  const fallbackTv = await discovery.getTmdbTrending("tv", 1, signal);
  assert.equal(fallbackTv.cached, true);
  assert.equal(fallbackTv.data.results[0].id, "tmdb-tv:123");

  const stored = cache.get("tmdb/trending/movie/week/1");
  stored.fetchedAt -= 60 * 60 * 1000;
  const fallback = await discovery.getTmdbTrending("movie", 1, signal);
  assert.equal(fallback.cached, true);
  assert.equal(fallback.data.results[0].id, "tmdb-movie:987");
  stored.fetchedAt -= maxAge;
  await assert.rejects(
    discovery.getTmdbTrending("movie", 1, signal),
    /TMDB is unavailable/,
  );
});

test("TMDB movie search paginates and fetches details by TMDB ID", async () => {
  const { tmdb, calls } = adapter([
    {
      data: {
        results: [movie, { ...movie, adult: true }],
        total_pages: 2,
        total_results: 3,
      },
    },
    { data: { results: [movie], total_pages: 2 } },
    {
      data: {
        ...movie,
        runtime: 105,
        imdb_id: "tt1234567",
        credits: {
          crew: [
            { job: "Writer", name: "A Writer" },
            { job: "Director", name: "A Director" },
          ],
        },
      },
    },
  ]);
  const first = await tmdb.search({ query: movie.title });
  assert.equal(first.nextCursor, "2");
  assert.equal(first.results.length, 1);
  assert.equal(calls[0].url.pathname, "/3/search/movie");
  assert.equal(calls[0].url.searchParams.get("query"), movie.title);
  assert.equal(calls[0].url.searchParams.get("include_adult"), "false");
  assert.equal(calls[0].options.headers.Authorization, "Bearer test-token");
  assert.equal(calls[0].url.searchParams.has("api_key"), false);
  const second = await tmdb.search({
    query: movie.title,
    cursor: first.nextCursor,
  });
  assert.equal(second.nextCursor, undefined);
  assert.equal(calls[1].url.searchParams.get("page"), "2");
  const preview = await tmdb.details(first.results[0]);
  assert.equal(calls[2].url.searchParams.get("append_to_response"), "credits");
  assert.equal(preview.id, "tmdb-movie:123");
  assert.equal(preview.sourceUrl, "https://www.themoviedb.org/movie/123");
  assert.equal(preview.imdbId, "tt1234567");
  assert.equal(preview.coverUri, "https://image.tmdb.org/t/p/w500/poster.jpg");
  assert.equal(preview.releaseYear, 2024);
  assert.equal(preview.duration, 105);
  assert.equal(preview.creator, "A Director");
});

test("TMDB TV lookup by IMDb ID only uses series results and previews external IDs", async () => {
  const { tmdb, calls } = adapter(
    [
      {
        data: {
          tv_results: [series],
          movie_results: [movie],
          tv_episode_results: [series],
        },
      },
      {
        data: {
          ...series,
          number_of_seasons: 3,
          created_by: [{ name: "Creator" }],
          external_ids: { imdb_id: "tt7654321" },
        },
      },
    ],
    { kind: "tv" },
  );
  const result = await tmdb.search({ query: " TT7654321 " });
  assert.equal(calls[0].url.pathname, "/3/find/tt7654321");
  assert.equal(calls[0].url.searchParams.get("external_source"), "imdb_id");
  assert.equal(result.total, 1);
  assert.equal(result.results[0].id, "tmdb-tv:123");
  const preview = await tmdb.details(result.results[0]);
  assert.equal(calls[1].url.pathname, "/3/tv/123");
  assert.equal(
    calls[1].url.searchParams.get("append_to_response"),
    "external_ids",
  );
  assert.equal(preview.type, "TV Show");
  assert.equal(preview.imdbId, "tt7654321");
  assert.equal(preview.creator, "Creator");
  assert.equal(preview.duration, 3);
});

test("TMDB surfaces rate limits without retry and rejects invalid routes before fetching", async () => {
  const { tmdb, calls } = adapter([{ status: 429 }]);
  await assert.rejects(
    tmdb.details({ adapterId: "tmdb-tv", id: "tmdb-tv:123" }),
    /invalid/i,
  );
  await assert.rejects(
    tmdb.search({ query: movie.title, cursor: "501" }),
    /invalid/i,
  );
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    tmdb.search({ query: movie.title, signal: controller.signal }),
    /cancelled/i,
  );
  assert.equal(calls.length, 0);
  await assert.rejects(tmdb.search({ query: movie.title }), /rate|limit/i);
  assert.equal(calls.length, 1);
  const unconfigured = adapter([], { token: null });
  await assert.rejects(
    unconfigured.tmdb.search({ query: movie.title }),
    /Read Access Token/,
  );
  assert.equal(unconfigured.calls.length, 0);
});

test("TMDB distinguishes a missing IMDb match from rejected credentials and invalid data", async () => {
  const { tmdb } = adapter([
    { status: 404 },
    { status: 401 },
    { data: { results: "invalid" } },
    { data: { ...movie, id: 456 } },
  ]);
  const missing = await tmdb.search({ query: "tt1234567" });
  assert.equal(missing.results.length, 0);
  await assert.rejects(
    tmdb.search({ query: movie.title }),
    /rejected your token/,
  );
  await assert.rejects(tmdb.search({ query: movie.title }), /invalid search/);
  await assert.rejects(
    tmdb.details({ adapterId: "tmdb-movie", id: "tmdb-movie:123" }),
    /invalid title details/,
  );
});
