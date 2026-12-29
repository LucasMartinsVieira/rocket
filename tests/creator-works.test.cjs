const assert = require("node:assert/strict");
const { test } = require("node:test");
const { mountApp } = require("./helpers/app.cjs");
const { catalog, load } = require("./helpers/catalog-module.cjs");
const { mount, nodes, text } = require("./helpers/native-ui.cjs");

const model = load("model.ts");
const component = "components/CreatorCredits/CreatorCredits.tsx";
const tick = () => new Promise(setImmediate);
const author = {
  name: "Last, First",
  source: "tenrai-manga",
  id: "1",
  roles: ["Author"],
};

function creditModules(catalogAdapters) {
  const cache = new Map();
  const registry = { catalogAdapters };
  const works = load("creatorWorks.ts", {
    "./discovery": {},
    "./providers/registry": registry,
  });
  const saved = load("savedCredits.ts", {
    "./catalog": catalog,
    "./creatorWorks": works,
    "./providers/registry": registry,
    "./repositories/discoveryCache": {
      readDiscoveryCache: async (key) => cache.get(key),
      writeDiscoveryCache: async (key, response) =>
        cache.set(key, { response }),
    },
  });
  return {
    "../../catalog": catalog,
    "../../creatorWorks": works,
    "../../savedCredits": saved,
    "../../model": model,
    "../Icon": { Icon: "Icon" },
  };
}

test("preview credits reopen offline with separate links for namesakes and merged roles", async () => {
  const deps = creditModules({
    "tenrai-manga": {
      mangaAuthorRoles: async () => [{ ...author, roles: ["Story", "Art"] }],
    },
  });
  const title = {
    type: "Manga",
    id: "tenrai:manga:31",
    sourceUrl: "https://myanimelist.net/manga/31",
    credits: [
      author,
      { ...author, id: "2" },
      { ...author, id: "3", name: "Third person" },
    ],
  };
  const preview = mount(component, "CreatorCredits", { title }, deps);
  preview.render();
  await tick();
  preview.render();
  preview.unmount();
  const opened = [];
  const saved = mount(
    component,
    "SavedCreatorCredits",
    {
      sourceKey: catalog.discoverySourceKey(title),
      creator: "My own text",
      children: "My own text",
      onCreator: (credit) => opened.push(credit),
    },
    deps,
  );
  saved.render();
  await tick();
  const links = mount(component, "CreditLinks", saved.render().props, deps);
  const tree = links.render();
  assert.match(text(tree), /My own text/);
  assert.doesNotMatch(text(tree), /Third person/);
  nodes(tree)
    .find(
      (node) =>
        node.type === "Pressable" &&
        text(node).trim() === "View all 3 creators",
    )
    .props.onPress();
  const buttons = nodes(links.render()).filter((node) =>
    node.props.accessibilityLabel?.startsWith("Browse works by"),
  );
  assert.equal(buttons.length, 3);
  for (const button of buttons) button.props.onPress();
  assert.deepEqual(
    opened.map(({ id, roles }) => `${id}:${roles}`),
    ["1:Story,Art", "2:Author", "3:Author"],
  );
});

test("older imports show saved names immediately, resolve silently and reuse credits on reopen", async () => {
  const calls = [];
  const studio = {
    id: "4",
    name: "Studio",
    roles: ["Studio"],
    source: "tenrai-studio",
  };
  const director = {
    id: "4",
    name: "Director",
    roles: ["Director"],
    source: "tenrai-director",
  };
  const deps = creditModules({
    "tenrai-anime": {
      async details({ id }) {
        calls.push(id);
        if (calls.length === 1) throw new Error("Offline");
        return { id, type: "Anime", credits: [studio] };
      },
      directors: async () => [director],
    },
  });
  const sourceKey = "tenrai:anime:31";
  const open = () =>
    mount(
      component,
      "SavedCreatorCredits",
      { sourceKey, creator: "Studio", children: "Studio" },
      deps,
    );
  const offline = open();
  assert.equal(text(offline.render()).trim(), "Studio");
  await tick();
  assert.deepEqual(calls, [sourceKey]);
  assert.equal(text(offline.render()).trim(), "Studio");
  offline.unmount();

  const ui = open();
  assert.equal(text(ui.render()).trim(), "Studio");
  await tick();
  assert.deepEqual(calls, [sourceKey, sourceKey]);
  assert.deepEqual(Array.from(ui.render().props.credits), [studio, director]);
  ui.unmount();

  const cached = open();
  cached.render();
  await tick();
  assert.deepEqual(Array.from(cached.render().props.credits), [
    studio,
    director,
  ]);
  assert.deepEqual(calls, [sourceKey, sourceKey]);
  const { cachedCredits } = deps["../../savedCredits"];
  assert.equal((await cachedCredits(sourceKey)).length, 2);
  assert.equal((await cachedCredits("tenrai:manga:31")).length, 0);
});

test("closing details before the cache read finishes prevents a provider request", async () => {
  let requests = 0;
  const deps = creditModules({
    igdb: {
      creditsForSlug: async () => {
        requests++;
        return [];
      },
    },
  });
  const open = () =>
    mount(
      component,
      "SavedCreatorCredits",
      {
        sourceKey: "igdb:game",
        creator: "Developer",
        children: "Developer",
      },
      deps,
    );
  const closed = open();
  closed.render();
  closed.unmount();
  await tick();
  assert.equal(requests, 0);

  const empty = open();
  empty.render();
  await tick();
  assert.equal(requests, 1);
  assert.equal(text(empty.render()).trim(), "Developer");
});

test("creator progress waits 400 ms after a cache miss and clears on success or failure", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let request;
  const deps = creditModules({
    igdb: {
      creditsForSlug: () => {
        request = Promise.withResolvers();
        return request.promise;
      },
    },
  });
  const open = (sourceKey, reducedMotion = false) =>
    mount(
      component,
      "SavedCreatorCredits",
      { sourceKey, creator: "Developer", children: "Developer" },
      {
        ...deps,
        "react-native-reanimated": { useReducedMotion: () => reducedMotion },
      },
    );
  const progress = (ui) =>
    nodes(ui.render()).find(
      (node) => node.props.accessibilityRole === "progressbar",
    );
  const ui = open("igdb:game");
  ui.render();
  await tick();
  t.mock.timers.tick(399);
  assert.equal(progress(ui), undefined);
  t.mock.timers.tick(1);
  assert.equal(text(ui.render()).trim(), "Developer");
  const spinner = progress(ui).props.children;
  assert.equal(spinner.type, "ActivityIndicator");
  assert.equal(spinner.props.size, 16);
  const credit = {
    source: "igdb",
    id: "5",
    name: "Developer",
    roles: ["Developer"],
  };
  request.resolve([credit]);
  await tick();
  assert.equal(progress(ui), undefined);
  assert.equal(ui.render().props.credits[0], credit);
  ui.unmount();

  const cached = open("igdb:game");
  cached.render();
  t.mock.timers.tick(500);
  assert.equal(progress(cached), undefined);
  await tick();
  assert.equal(cached.render().props.credits[0], credit);
  cached.unmount();

  const offline = open("igdb:other", true);
  offline.render();
  await tick();
  t.mock.timers.tick(400);
  assert.equal(progress(offline).props.children.props.name, "clock");
  request.reject(new Error("Offline"));
  await tick();
  assert.equal(progress(offline), undefined);
  assert.equal(text(offline.render()).trim(), "Developer");
  offline.unmount();
});

test("saved title creator navigation preserves the source and handles saved and unsaved works", async () => {
  const related = load("relatedTitles.ts", {
    "./catalog": catalog,
    "./providers/tenrai": {},
    "./discovery": {},
  });
  const root = {
    ...model.emptyDraft(),
    id: "root",
    type: "Manga",
    sourceUrl: "https://myanimelist.net/manga/1",
  };
  const other = {
    ...root,
    id: "other",
    sourceUrl: "https://myanimelist.net/manga/2",
  };
  const result = {
    ...root,
    id: "tenrai:manga:3",
    sourceUrl: "https://myanimelist.net/manga/3",
    title: "Third",
  };
  const app = await mountApp({ entries: [root, other], related });
  const screens = (type) =>
    nodes(app.render())
      .filter((n) => n.type === type)
      .map((n) => n.props);
  const top = (type) => screens(type).at(-1);
  top("LibraryScreen").onOpen(root);
  top("EntryDetails").onCreator(author);
  assert.equal(top("CreatorGrid").credit, author);
  top("CreatorGrid").onTitle(other);
  assert.deepEqual(
    screens("EntryDetails").map((s) => s.detailEntry.id),
    ["root", "other"],
  );
  top("EntryDetails").onClose();
  top("CreatorGrid").onTitle(result);
  assert.equal(top("CatalogDetailsPreview").title, result);
  assert.equal(top("EntryFormModal").visible, false);
  top("CatalogDetailsPreview").onBack();
  top("CreatorGrid").onBack();
  assert.equal(top("EntryDetails").detailEntry, root);
  top("EntryDetails").onCreator(author);
  top("CreatorGrid").onTitle(result);
  top("CatalogDetailsPreview").onAdd(result);
  assert.equal(top("EntryFormModal").draft.title, result.title);
  assert.equal(top("EntryFormModal").visible, true);
  assert.equal(top("LibraryScreen").entries.length, 2);
  app.unmount();
});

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
