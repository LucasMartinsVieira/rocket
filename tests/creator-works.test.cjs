const assert = require("node:assert/strict");
const { test } = require("node:test");
const { load } = require("./helpers/catalog-module.cjs");

test("creator cache keeps same-name IDs, roles and pages separate and preserves retrieval dates", async () => {
  const cache = new Map();
  const calls = [];
  let offline = false;
  const catalogAdapters = {
    igdb: {
      async companyPage(id, role, page) {
        calls.push([id, role, page]);
        if (offline) throw new Error("Offline");
        return {
          results: [{ id: [id, role, page].join(":") }],
          nextPage: page === 1 ? 2 : null,
        };
      },
      readPopularPage: (data) => data,
    },
  };
  const sources = { catalogAdapters };
  const discovery = load("discovery.ts", {
    "./providers/igdb": {},
    "./providers/registry": sources,
    "./providers/tenrai": {},
    "./repositories/discoveryCache": {
      readDiscoveryCache: async (key) => cache.get(key),
      writeDiscoveryCache: async (key, response, fetchedAt) =>
        cache.set(key, { response, fetchedAt }),
    },
  });
  const { getCreatorWorks } = load("creatorWorks.ts", {
    "./discovery": discovery,
    "./providers/registry": sources,
  });
  const signal = new AbortController().signal;
  const company = {
    source: "igdb",
    id: "1",
    name: "Same",
    roles: ["Developer", "Publisher"],
  };
  const requests = [
    [company, "Developer", 1],
    [company, "Developer", 2],
    [company, "Publisher", 1],
    [{ ...company, id: "2" }, "Developer", 1],
  ];
  const fresh = [];
  for (const request of requests)
    fresh.push(await getCreatorWorks(...request, signal));
  assert.equal(fresh[0].data.nextCursor, "2");
  assert.equal(fresh[1].data.nextCursor, undefined);
  assert.equal(cache.size, 4);

  offline = true;
  for (const [index, request] of requests.entries()) {
    const response = await getCreatorWorks(...request, signal);
    assert.equal(response.cached, true);
    assert.equal(response.fetchedAt, fresh[index].fetchedAt);
    assert.deepEqual(response.data, fresh[index].data);
  }
  assert.equal(calls.length, 8);
});
