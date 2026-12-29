const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const ts = require("typescript");
const { catalog } = require("./helpers/catalog-module.cjs");

function adapter(replies, readKey = async () => credentials) {
  const calls = [];
  const exports = {};
  const code = ts.transpileModule(
    fs.readFileSync(path.join(__dirname, "../src/providers/igdb.ts"), "utf8"),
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
      calls.push({ url: new URL(url), options });
      const next = replies.shift();
      if (!next) throw new Error("Unexpected request");
      return {
        ok: (next.status ?? 200) < 400,
        status: next.status ?? 200,
        headers: { get: () => next.retryAfter ?? null },
        json: async () => next.data,
      };
    },
  });
  return {
    igdb: new exports.IgdbAdapter(readKey),
    calls,
    gameReleaseCutoff: exports.gameReleaseCutoff,
  };
}
const resultFor = (id, adapterId = "igdb") => ({ id, adapterId });
const credentials = JSON.stringify({
  clientId: "personalclient",
  clientSecret: "privatesecret",
});
const auth = {
  data: {
    access_token: "temporarytoken",
    expires_in: 3600,
    token_type: "bearer",
  },
};
const game = {
  id: 123,
  name: "Game title",
  slug: "game-title",
  first_release_date: 1645747200,
  cover: { image_id: "co1234" },
  involved_companies: [
    { developer: true, company: { name: "Developer" } },
    { developer: false, company: { name: "Publisher" } },
  ],
  summary: "Synopsis",
  aggregated_rating: 90,
};

test("personal credentials use Twitch POST body; IGDB gets only token and Client ID", async () => {
  const api = adapter([auth, { data: [game] }]);
  const result = await api.igdb.search({ query: "Game" });
  assert.equal(api.calls[0].url.href, "https://id.twitch.tv/oauth2/token");
  const body = new URLSearchParams(api.calls[0].options.body);
  assert.equal(body.get("client_secret"), "privatesecret");
  assert.equal(body.get("grant_type"), "client_credentials");
  assert.equal(api.calls[1].url.href, "https://api.igdb.com/v4/games");
  assert.equal(
    api.calls[1].options.headers.Authorization,
    "Bearer temporarytoken",
  );
  assert.equal(api.calls[1].options.headers["Client-ID"], "personalclient");
  assert.equal(JSON.stringify(api.calls[1]).includes("privatesecret"), false);
  assert.equal(result.results[0].creator, "Developer");
  assert.equal(
    result.results[0].sourceUrl,
    "https://www.igdb.com/games/game-title",
  );
  assert.equal(result.results[0].releaseYear, 2022);
  assert.equal(result.results[0].duration, null);
  assert.equal(result.results[0].adapterId, "igdb");
  assert.equal("rating" in result.results[0], false);
});
test("saved game lookup uses the exact slug and keeps company IDs separate", async () => {
  const { igdb, calls } = adapter([
    auth,
    {
      data: [
        {
          ...game,
          involved_companies: [
            { developer: true, company: { id: 1, name: "Same" } },
            { publisher: true, company: { id: 2, name: "Same" } },
          ],
        },
      ],
    },
    { data: [game] },
  ]);
  const signal = new AbortController().signal;
  await assert.rejects(igdb.creditsForSlug('title";', signal), /Invalid/);
  assert.equal(calls.length, 0);
  const credits = await igdb.creditsForSlug(game.slug, signal);
  assert.match(calls[1].options.body, /where slug = "game-title"; limit 1;/);
  assert.deepEqual(
    Array.from(credits, (item) => `${item.id}:${item.roles}`),
    ["1:Developer", "2:Publisher"],
  );
  await assert.rejects(igdb.creditsForSlug("other", signal), /match/);
});

test("search safely quotes user input and uses pagination lookahead", async () => {
  const api = adapter([
    auth,
    { data: Array.from({ length: 11 }, (_, i) => ({ ...game, id: i + 1 })) },
    { data: [game, { ...game, id: 124 }] },
  ]);
  const query = 'Game"; fields *;\n';
  const first = await api.igdb.search({ query });
  assert.ok(
    api.calls[1].options.body.includes(
      `search ${JSON.stringify(query.trim())};`,
    ),
  );
  assert.equal(first.results.length, 10);
  assert.equal(first.nextCursor, "2");
  const second = await api.igdb.search({ query, cursor: first.nextCursor });
  assert.ok(api.calls[2].options.body.includes("limit 11; offset 10;"));
  assert.equal(second.results.length, 2);
  assert.equal(second.nextCursor, undefined);
});

test("Popular games batches ranked IDs and keeps their order when details arrive out of order", async () => {
  const ranking = Array.from({ length: 25 }, (_, index) => ({
    game_id: index + 123,
    value: 25 - index,
  }));
  const api = adapter([
    auth,
    { data: ranking },
    {
      data: [
        { ...game, id: 125, rating: undefined, aggregated_rating: undefined },
        {
          ...game,
          rating: 84.6,
          rating_count: 12,
          aggregated_rating: 76,
          aggregated_rating_count: 4,
          platforms: [
            { name: "PC" },
            { name: "PlayStation 5" },
            { name: "PC" },
          ],
        },
        {
          ...game,
          id: 124,
          rating: 90,
          rating_count: 0,
          aggregated_rating: 102,
          aggregated_rating_count: 2,
        },
      ],
    },
    { data: [{ game_id: 147, value: 1 }] },
    { data: [{ ...game, id: 147 }] },
  ]);
  const controller = new AbortController();
  const response = await api.igdb.popularPage(1, controller.signal);
  const first = api.igdb.readPopularPage(response);
  assert.equal(api.calls[1].url.pathname, "/v4/popularity_primitives");
  assert.match(
    api.calls[1].options.body,
    /where popularity_type = 1; sort value desc; limit 25; offset 0;/,
  );
  assert.equal(api.calls[2].url.pathname, "/v4/games");
  assert.match(api.calls[2].options.body, /platforms\.name/);
  assert.match(
    api.calls[2].options.body,
    /,rating,rating_count,aggregated_rating,aggregated_rating_count;/,
  );
  assert.ok(
    api.calls[2].options.body.includes(
      `where id = (${ranking
        .slice(0, 24)
        .map(({ game_id }) => game_id)
        .join(",")}); limit 24;`,
    ),
  );
  assert.deepEqual(
    Array.from(first.results, (item) => item.id),
    ["igdb:123", "igdb:124", "igdb:125"],
  );
  assert.equal(first.results[0].creator, "Developer");
  assert.deepEqual(Array.from(first.results[0].platforms), [
    "PC",
    "PlayStation 5",
  ]);
  assert.equal(first.results[1].platforms.length, 0);
  assert.equal("rating" in first.results[0], false);
  assert.deepEqual(
    Array.from(first.results[0].communityScores, ({ source, value }) => [
      source,
      value,
    ]),
    [
      ["igdb-users", 85],
      ["igdb-critics", 76],
    ],
  );
  assert.equal(first.results[1].communityScores.length, 0);
  assert.equal(first.results[2].communityScores.length, 0);
  assert.equal(first.nextPage, 2);

  const second = api.igdb.readPopularPage(
    await api.igdb.popularPage(first.nextPage),
  );
  assert.match(api.calls[3].options.body, /offset 24;/);
  assert.equal(second.results[0].id, "igdb:147");
  assert.equal(second.nextPage, null);
  assert.equal(
    api.calls.filter(({ url }) => url.hostname === "id.twitch.tv").length,
    1,
  );
});

test("Popular games does not send malformed ranking IDs to the games endpoint", async () => {
  const api = adapter([auth, { data: [{ game_id: "123); limit 500;" }] }]);
  await assert.rejects(api.igdb.popularPage(1), /invalid ranked game ID/);
  assert.equal(api.calls.length, 2);
});

test("Upcoming games requests first releases and preserves date precision", async () => {
  const timestamp = (value) => Date.parse(`${value}T00:00:00Z`) / 1000;
  const cutoff = timestamp("2026-12-04");
  const release = (id, date, format, human) => ({
    ...game,
    id,
    first_release_date: timestamp(date),
    release_dates: [{ date: timestamp(date), date_format: { format }, human }],
  });
  const soon = {
    ...release(1, "2026-12-08", "YYYYMMDD"),
    aggregated_rating: 91,
    aggregated_rating_count: 2,
  };
  const later = release(2, "2026-12-21", "YYYYMMMMDD");
  const month = release(3, "2027-02-01", "YYYYMM");
  const window = release(4, "2027-04-01", "YYYYQ2", "Q2 2027");
  const alreadyReleased = {
    ...release(5, "2025-12-01", "YYYYMMDD"),
    release_dates: soon.release_dates,
  };
  const cancelled = { ...later, id: 6, game_status: { status: "Cancelled" } };
  const api = adapter([
    auth,
    {
      data: [
        soon,
        later,
        month,
        window,
        alreadyReleased,
        cancelled,
        { ...later, id: 7, game_type: { type: "Port" } },
        { ...game, first_release_date: null },
      ],
    },
  ]);
  const response = await api.igdb.popularPage(1, undefined, "upcoming", cutoff);
  const upcoming = api.igdb.readPopularPage(response, cutoff);
  assert.equal(api.calls.length, 2);
  assert.equal(api.calls[1].url.pathname, "/v4/games");
  assert.match(api.calls[1].options.body, /release_dates\.date_format\.format/);
  assert.match(
    api.calls[1].options.body,
    /,rating,rating_count,aggregated_rating,aggregated_rating_count,/,
  );
  assert.ok(
    api.calls[1].options.body.includes(
      `where first_release_date > ${cutoff}; sort first_release_date asc; limit 25; offset 0;`,
    ),
  );
  assert.deepEqual(
    Array.from(upcoming.results, ({ id, release }) => [id, release.precision]),
    [
      ["igdb:1", "day"],
      ["igdb:2", "day"],
      ["igdb:3", "month"],
      ["igdb:4", "window"],
    ],
  );
  assert.equal(upcoming.results[3].release.label, "Q2 2027");
  assert.equal(upcoming.results[0].communityScores.length, 1);
  assert.equal(upcoming.results[0].communityScores[0].source, "igdb-critics");
  assert.equal(upcoming.nextPage, null);
  const cachedLater = api.igdb.readPopularPage(
    response,
    timestamp("2026-12-09"),
  );
  assert.equal(cachedLater.results[0].id, "igdb:2");

  const grouping = {};
  vm.runInNewContext(
    ts.transpileModule(
      fs.readFileSync(
        path.join(
          __dirname,
          "../src/screens/DiscoveryScreen/upcomingReleases.ts",
        ),
        "utf8",
      ),
      { compilerOptions: { module: ts.ModuleKind.CommonJS } },
    ).outputText,
    {
      exports: grouping,
      require: () => ({ gameReleaseCutoff: api.gameReleaseCutoff }),
    },
  );
  assert.deepEqual(
    Array.from(
      grouping.groupUpcomingReleases(upcoming.results, cutoff),
      ({ title, entries }) => [title, entries[0].id],
    ),
    [
      ["Next 7 days", "igdb:1"],
      ["Later this month", "igdb:2"],
      [
        new Date(month.first_release_date * 1000).toLocaleDateString(
          undefined,
          { month: "long", year: "numeric", timeZone: "UTC" },
        ),
        "igdb:3",
      ],
      ["Release windows", "igdb:4"],
    ],
  );
});

test("Discovery fetches, caches, and falls back to each game chart independently", async () => {
  const api = adapter([
    auth,
    { data: [{ game_id: 123 }] },
    { data: [{ ...game, rating: 87 }] },
    { data: [{ game_id: 456 }] },
    { data: [{ ...game, id: 456 }] },
    { status: 503 },
    { status: 503 },
  ]);
  const cache = new Map([
    [
      "igdb/visits/1",
      {
        response: {
          games: [{ ...game, rating: undefined, aggregated_rating: undefined }],
          nextPage: null,
        },
        fetchedAt: Date.now(),
      },
    ],
  ]);
  const discovery = {};
  vm.runInNewContext(
    ts.transpileModule(
      fs.readFileSync(path.join(__dirname, "../src/discovery.ts"), "utf8"),
      { compilerOptions: { module: ts.ModuleKind.CommonJS } },
    ).outputText,
    {
      exports: discovery,
      require: (name) =>
        ({
          "./providers/registry": { catalogAdapters: { igdb: api.igdb } },
          "./providers/igdb": { gameReleaseCutoff: api.gameReleaseCutoff },
          "./providers/tenrai": {},
          "./repositories/discoveryCache": {
            readDiscoveryCache: async (key) => cache.get(key),
            writeDiscoveryCache: async (key, response, fetchedAt) =>
              cache.set(key, { response, fetchedAt }),
          },
        })[name],
    },
  );
  const signal = new AbortController().signal;
  const updated = await discovery.getPopularGames(1, signal);
  assert.equal(updated.data.results[0].communityScores[0].value, 87);
  const fresh = await discovery.getPopularGames(1, signal);
  assert.equal(fresh.data.results[0].id, "igdb:123");
  assert.equal(fresh.cached, false);
  assert.equal(api.calls.length, 3);
  const wanted = await discovery.getPopularGames(1, signal, "want-to-play");
  assert.equal(wanted.data.results[0].id, "igdb:456");
  assert.match(api.calls[3].options.body, /where popularity_type = 2;/);
  cache.get("igdb/visits/1").fetchedAt -= 60 * 60 * 1000;
  delete cache.get("igdb/want-to-play/1").response.includesRatings;
  const cached = await discovery.getPopularGames(1, signal);
  assert.equal(cached.cached, true);
  assert.equal(cached.data.results[0].id, "igdb:123");
  const cachedWanted = await discovery.getPopularGames(
    1,
    signal,
    "want-to-play",
  );
  assert.equal(cachedWanted.cached, true);
  assert.equal(cachedWanted.data.results[0].id, "igdb:456");
  assert.equal(api.calls.length, 7);
});
test("cached token is reused and cleared when credentials are removed", async () => {
  const api = adapter([
    auth,
    { data: [game] },
    {
      data: [
        { ...game, rating: 83, rating_count: 10, aggregated_rating_count: 5 },
      ],
    },
    auth,
    { data: [game] },
  ]);
  await api.igdb.search({ query: "Game" });
  const preview = await api.igdb.details(resultFor("igdb:123"));
  assert.match(
    api.calls[2].options.body,
    /,rating,rating_count,aggregated_rating,aggregated_rating_count;/,
  );
  assert.deepEqual(
    Array.from(preview.communityScores, ({ source, value }) => [source, value]),
    [
      ["igdb-users", 83],
      ["igdb-critics", 90],
    ],
  );
  assert.equal(api.calls.length, 3);
  api.igdb.clearSession();
  await api.igdb.details(resultFor("igdb:123"));
  assert.equal(api.calls.length, 5);
  assert.equal(api.calls[3].url.hostname, "id.twitch.tv");
});
test("401 refreshes authentication once then retries", async () => {
  const api = adapter([auth, { status: 401 }, auth, { data: [game] }]);
  assert.equal(
    (await api.igdb.details(resultFor("igdb:123"))).title,
    "Game title",
  );
  assert.equal(api.calls.length, 4);
});
test("expiring tokens are renewed before subsequent calls", async () => {
  const api = adapter([
    { data: { access_token: "expiring", expires_in: 1 } },
    { data: [game] },
    auth,
    { data: [game] },
  ]);
  await api.igdb.search({ query: "Game" });
  await api.igdb.details(resultFor("igdb:123"));
  assert.equal(api.calls[2].url.hostname, "id.twitch.tv");
  assert.equal(
    api.calls[3].options.headers.Authorization,
    "Bearer temporarytoken",
  );
});
test("repeated 401 stops and does not expose secrets", async () => {
  const api = adapter([auth, { status: 401 }, auth, { status: 401 }]);
  await assert.rejects(
    api.igdb.details(resultFor("igdb:123")),
    (error) =>
      /authentication/.test(error.message) &&
      !error.message.includes("privatesecret"),
  );
  assert.equal(api.calls.length, 4);
});
test("missing credentials and invalid IDs send no requests", async () => {
  const api = adapter([], async () => null);
  await assert.rejects(api.igdb.search({ query: "Game" }), /personal Twitch/);
  await assert.rejects(
    api.igdb.details(resultFor("igdb:../secrets")),
    /Invalid/,
  );
  await assert.rejects(
    api.igdb.details(resultFor("igdb:123", "omdb")),
    /Invalid/,
  );
  assert.equal(api.calls.length, 0);
});
test("cancellation and credential invalidation prevent pending work", async () => {
  const api = adapter([]);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    api.igdb.search({ query: "Game", signal: controller.signal }),
    /cancelled/,
  );
  const pending = api.igdb.search({ query: "Game" });
  api.igdb.clearSession();
  await assert.rejects(pending, /credentials changed/);
  assert.equal(api.calls.length, 0);
});
test("quota errors block subsequent traffic until Retry-After", async () => {
  const api = adapter([auth, { status: 429, retryAfter: "60" }]);
  await assert.rejects(api.igdb.search({ query: "Game" }), /limit/);
  await assert.rejects(api.igdb.search({ query: "Other" }), /seconds/);
  assert.equal(api.calls.length, 2);
});
test("missing metadata and no results are supported", async () => {
  const api = adapter([
    auth,
    { data: [] },
    { data: [{ id: 1, name: "Unknown", storyline: "Story" }] },
  ]);
  const empty = await api.igdb.search({ query: "Missing" });
  assert.equal(empty.results.length, 0);
  assert.equal(empty.nextCursor, undefined);
  const result = await api.igdb.details(resultFor("igdb:1"));
  assert.equal(result.coverUri, "");
  assert.equal(result.creator, "");
  assert.equal(result.releaseYear, null);
  assert.equal(result.summary, "Story");
});
test("malformed authentication and API payloads are rejected", async () => {
  await assert.rejects(
    adapter([{ data: {} }]).igdb.search({ query: "Game" }),
    /authentication response/,
  );
  await assert.rejects(
    adapter([auth, { data: {} }]).igdb.search({ query: "Game" }),
    /invalid response/,
  );
  await assert.rejects(
    adapter([auth, { data: [{}] }]).igdb.search({ query: "Game" }),
    /invalid game/,
  );
});

test("IGDB uses the selected company's own developed or published IDs", async () => {
  const creditedGame = {
    ...game,
    involved_companies: [
      { developer: true, company: { id: 1, name: "Rockstar North" } },
      { publisher: true, company: { id: 2, name: "Rockstar Games" } },
    ],
  };
  const api = adapter([
    auth,
    { data: [creditedGame] },
    { data: [{ id: 2, published: [123] }] },
    { data: [creditedGame] },
    {
      data: [
        {
          id: 1,
          developed: Array.from({ length: 25 }, (_, index) => index + 99),
        },
      ],
    },
    { data: [creditedGame] },
  ]);
  const result = await api.igdb.details(resultFor("igdb:123"));
  assert.equal(
    result.credits.map(({ id, roles }) => `${id}:${roles}`).join(","),
    "1:Developer,2:Publisher",
  );
  const signal = new AbortController().signal;
  await api.igdb.companyPage("2", "Publisher", 1, signal);
  await api.igdb.companyPage("1", "Developer", 2, signal);
  assert.equal(api.calls[2].url.pathname, "/v4/companies");
  assert.match(api.calls[2].options.body, /fields published; where id = 2;/);
  assert.match(api.calls[4].options.body, /fields developed; where id = 1;/);
  assert.match(api.calls[5].options.body, /where id = \(123\);/);
});
