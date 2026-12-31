const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const ts = require("typescript");
const { mount, nodes, text } = require("./helpers/native-ui.cjs");

function loadCatalogSearch(catalogAdapters) {
  const exports = {};
  const source = fs.readFileSync(
    path.join(__dirname, "../src/catalogSearch.ts"),
    "utf8",
  );
  vm.runInNewContext(
    ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
    {
      exports,
      Error,
      require: (name) => {
        assert.equal(name, "./providers/registry");
        return { catalogAdapters };
      },
    },
  );
  return exports;
}

const { catalog, load } = require("./helpers/catalog-module.cjs");

test("lookup starts in the draft catalog, allows overrides and clears mismatched results on return", async () => {
  const searches = [];
  const ui = mount(
    "screens/LookupImportScreen/LookupImportScreen.tsx",
    "LookupImportScreen",
    { visible: true, entries: [], mediaType: "Book" },
    {
      "./LookupPreview": {},
      "../DiscoveryScreen": {},
      "../../components/Icon": { Icon: "Icon" },
      "../../components/MediaUI": { Cover: "Cover" },
      "../../catalogSearch": {
        searchCatalog: async (query, filter) => {
          searches.push([query, filter]);
          return { results: [], errors: [] };
        },
      },
    },
    { Platform: { OS: "android" } },
  );
  const control = (label) =>
    nodes(ui.render()).find((node) => node.props.accessibilityLabel === label)
      ?.props;
  const search = async (label, filter) => {
    assert.equal(control(label).accessibilityState.selected, true);
    control("Search catalog").onPress();
    await new Promise(setImmediate);
    assert.deepEqual(searches.at(-1), ["Title", filter]);
  };
  control("Media query").onChangeText("Title");
  await search("Books (Open Library)", "books");
  control("Search in Books").onPress();
  control("All media (All providers)").onPress();
  await new Promise(setImmediate);
  assert.deepEqual(searches.at(-1), ["Title", "all"]);
  ui.render({ visible: false });
  ui.render({ visible: true });
  assert.equal(control("Search in All media"), undefined);
  assert.equal(
    control("Books (Open Library)").accessibilityState.selected,
    true,
  );
  for (const [mediaType, label, filter] of [
    ["Movie", "Movies (MDBList)", "mdblist-movie"],
    ["TV Show", "TV shows (MDBList)", "mdblist-show"],
    ["Anime", "Anime (Tenrai)", "tenrai-anime"],
    ["Manga", "Manga (Tenrai)", "tenrai-manga"],
    ["Game", "Games (IGDB)", "igdb"],
  ]) {
    ui.render({ visible: false });
    ui.render({ mediaType });
    ui.render({ visible: true });
    await search(label, filter);
  }
  assert.equal(searches.length, 7);
});

test("registered movie and game adapters page independently and route previews after a provider failure", async () => {
  const first = {
    id: "mdblist-movie:123",
    adapterId: "mdblist-movie",
    title: "First movie",
    type: "Movie",
    provider: "MDBList",
    releaseYear: 2024,
    sourceUrl: "https://mdblist.com/movie/123",
  };
  const second = {
    ...first,
    id: "mdblist-movie:456",
    title: "Second movie",
    sourceUrl: "https://mdblist.com/movie/456",
  };
  const series = {
    ...first,
    id: "mdblist-show:123",
    adapterId: "mdblist-show",
    title: "First show",
    type: "TV Show",
    duration: 3,
  };
  const game = {
    ...first,
    id: "igdb:1",
    adapterId: "igdb",
    title: "First game",
    type: "Game",
    provider: "IGDB",
    sourceUrl: "https://www.igdb.com/games/first-game",
  };
  const finalGame = { ...game, id: "igdb:3", title: "Third game" };
  const book = {
    ...first,
    id: "openlibrary:OL123W",
    adapterId: "books",
    title: "First book",
    creator: "An author",
    coverUri: "https://example.com/original.jpg",
    type: "Book",
    provider: "Open Library",
    sourceUrl: "https://openlibrary.org/works/OL123W",
    communityScores: [{ source: "openlibrary", value: 4.123, count: 42 }],
  };
  const cursors = [];
  const gameCursors = [];
  const imported = [];
  let keyboardDismissals = 0;
  let previewed;
  const tenraiAdapters = Object.fromEntries(
    ["Anime", "Manga"].map((type) => {
      const kind = type.toLowerCase();
      const id = `tenrai-${kind}`;
      const result = {
        ...first,
        id: `tenrai:${kind}:1`,
        adapterId: id,
        title: `First ${type}`,
        type,
        provider: "Tenrai",
        sourceUrl: `https://myanimelist.net/${kind}/1`,
      };
      return [
        id,
        {
          id,
          search: async () => ({ results: [result] }),
          details: async (selected) => {
            assert.equal(selected, result);
            return {
              ...selected,
              summary: `${type} synopsis`,
              communityScores: [{ source: "myanimelist", value: 8.4 }],
            };
          },
        },
      ];
    }),
  );
  const scores = mount(
    "components/CatalogScores/CatalogScores.tsx",
    "CatalogScores",
    {},
    { "../Icon": { Icon: "Icon" } },
  );
  const scorePanel = (tree) =>
    nodes(tree).find((node) => node.type === scores.render);
  const scoreText = (tree) => text(scores.render(scorePanel(tree).props));
  const preview = mount(
    "screens/LookupImportScreen/LookupPreview.tsx",
    "LookupPreview",
    {},
    {
      "../../catalog": catalog,
      "../../components/BookEditionControl": {
        BookEditionControl: "BookEditionControl",
      },
      "../../components/RelatedTitles": { RelatedTitles: "RelatedTitles" },
      "../../components/CreatorCredits": { CreatorCredits: "CreatorCredits" },
      "../../components/CatalogScores": { CatalogScores: scores.render },
      "../../components/Icon": { Icon: "Icon" },
      "../../components/MediaUI": { Cover: "Cover" },
      "../../model": load("model.ts"),
    },
  );
  let closed = 0;
  const screen = mount(
    "screens/LookupImportScreen/LookupImportScreen.tsx",
    "LookupImportScreen",
    {
      visible: true,
      entries: [
        {
          id: "old-movie",
          type: "Movie",
          sourceUrl: "https://www.imdb.com/title/tt1234567/",
        },
      ],
      onClose() {
        closed++;
      },
      onImport: (result) => imported.push(result),
    },
    {
      "./LookupPreview": { LookupPreview: preview.render },
      "react-native": {
        ActivityIndicator: "ActivityIndicator",
        KeyboardAvoidingView: "KeyboardAvoidingView",
        Modal: "Modal",
        Platform: { OS: "android" },
        Keyboard: {
          dismiss: () => {
            keyboardDismissals += 1;
          },
        },
        Pressable: "Pressable",
        ScrollView: "ScrollView",
        Text: "Text",
        TextInput: "TextInput",
        useWindowDimensions: () => ({ width: 400, fontScale: 1 }),
        View: "View",
      },
      "../DiscoveryScreen": { CreatorBrowser: "CreatorBrowser" },
      "../../components/Icon": { Icon: "Icon" },
      "../../components/MediaUI": { Cover: "Cover" },
      "../../catalogSearch": loadCatalogSearch({
        ...tenraiAdapters,
        books: {
          id: "books",
          search: async ({ cursor }) => {
            if (cursor === undefined)
              return { results: [book], nextCursor: "books-page-two" };
            assert.equal(cursor, "books-page-two");
            throw new Error("Books unavailable");
          },
          details: async (selected) => {
            assert.equal(selected, book);
            return { ...selected, summary: "Book synopsis" };
          },
        },
        igdb: {
          id: "igdb",
          search: async ({ cursor, signal }) => {
            assert.ok(signal instanceof AbortSignal);
            gameCursors.push(cursor);
            if (cursor === undefined)
              return { results: [game], nextCursor: "game-page-two" };
            if (cursor === "game-page-two")
              return {
                results: [{ ...game, id: "igdb:2", title: "Second game" }],
                nextCursor: "game-page-three",
              };
            assert.equal(cursor, "game-page-three");
            return { results: [finalGame] };
          },
          details: async (result) => ({
            ...result,
            summary: "Game synopsis",
            communityScores: [
              { source: "igdb-users", value: 85 },
              { source: "igdb-critics", value: 76 },
            ],
          }),
        },
        "mdblist-movie": {
          id: "mdblist-movie",
          search: async ({ cursor, signal }) => {
            assert.ok(signal instanceof AbortSignal);
            assert.equal(keyboardDismissals, 1);
            cursors.push(cursor);
            return cursor === undefined
              ? { results: [first], nextCursor: "opaque-next-page" }
              : { results: [second] };
          },
          details: async (result) => {
            previewed = result;
            return {
              ...result,
              summary: "Movie synopsis",
              imdbId: "tt1234567",
              communityScores: [
                { source: "imdb", value: 8.1 },
                { source: "tomatoes", value: 97 },
                { source: "popcorn", value: 80 },
                { source: "letterboxd", value: 4.15 },
              ],
            };
          },
        },
        "mdblist-show": {
          id: "mdblist-show",
          search: async () => ({ results: [series] }),
          details: async (result) => ({
            ...result,
            summary: "Series synopsis",
          }),
        },
      }),
    },
  );
  const ui = {
    render(changes) {
      const tree = screen.render(changes);
      const expanded = nodes(tree).find((node) => node.type === preview.render);
      if (expanded) Object.assign(expanded, preview.render(expanded.props));
      return tree;
    },
  };
  const byLabel = (tree, label) =>
    nodes(tree).find((node) => node.props.accessibilityLabel === label);
  const button = (tree, label) =>
    nodes(tree).find(
      (node) => node.type === "Pressable" && text(node).trim() === label,
    );
  const settle = () => new Promise((resolve) => setImmediate(resolve));

  const start = ui.render();
  assert.equal(byLabel(start, "Search catalog").props.disabled, true);
  assert.equal(
    byLabel(start, "All media (All providers)").props.accessibilityState
      .selected,
    true,
  );
  assert.equal(button(start, "Continue to form"), undefined);
  byLabel(start, "Manual entry").props.onPress();
  assert.equal(closed, 1);
  assert.equal(imported.length, 0);
  byLabel(start, "Media query").props.onChangeText("Movie");
  byLabel(ui.render(), "Search catalog").props.onPress();
  assert.equal(keyboardDismissals, 1);
  assert.ok(byLabel(ui.render(), "Loading catalog results"));
  await settle();
  let tree = ui.render();
  assert.ok(byLabel(tree, "Preview First book"));
  assert.match(
    text(byLabel(tree, "Preview First book")),
    /An author\s+Book · 2024 · Open Library/,
  );
  assert.equal(button(tree, "Continue to form"), undefined);
  assert.equal(byLabel(tree, "Books (Open Library)"), undefined);
  assert.ok(byLabel(tree, "Preview First movie"));
  assert.equal(scorePanel(tree), undefined);
  button(tree, "Load more titles").props.onPress();
  await settle();
  tree = ui.render();
  const alert = nodes(tree).find(
    (node) => node.props.accessibilityRole === "alert",
  );
  assert.ok(alert);
  assert.match(text(alert), /Books unavailable/);
  assert.deepEqual(cursors, [undefined, "opaque-next-page"]);
  button(tree, "Load more titles").props.onPress();
  await settle();
  tree = ui.render();
  assert.deepEqual(gameCursors, [
    undefined,
    "game-page-two",
    "game-page-three",
  ]);
  assert.deepEqual(cursors, [undefined, "opaque-next-page"]);
  assert.equal(button(tree, "Load more titles"), undefined);
  assert.ok(byLabel(tree, "Preview First movie"));
  byLabel(tree, "Preview Second movie").props.onPress();
  await settle();
  tree = ui.render();
  assert.equal(previewed, second);
  assert.match(text(tree), /Movie synopsis/);
  assert.match(scoreText(tree), /IMDb score\s+8\.1 \/ 10/);
  assert.match(scoreText(tree), /Rotten Tomatoes\s+97%\s+Critics’ score/);
  assert.match(scoreText(tree), /Rotten Tomatoes\s+80%\s+Audience score/);
  assert.match(scoreText(tree), /Letterboxd\s+4\.15 \/ 5/);
  assert.match(text(tree), /Already in your library/);
  assert.equal(imported.length, 0);
  button(tree, "Continue to form").props.onPress();
  assert.equal(imported[0].id, second.id);
  byLabel(tree, "Preview Third game").props.onPress();
  await settle();
  tree = ui.render();
  assert.match(text(tree), /Game synopsis/);
  assert.match(scoreText(tree), /IGDB users\s+85 \/ 100\s+User score/);
  assert.match(
    scoreText(tree),
    /IGDB external critics\s+76 \/ 100\s+Critic score/,
  );
  const developer = {
    name: "Developer",
    source: "igdb",
    id: "7",
    roles: ["Developer"],
  };
  nodes(tree)
    .find((node) => node.type === "CreatorCredits")
    .props.onCreator(developer);
  const browser = nodes(ui.render()).find(
    (node) => node.type === "CreatorBrowser",
  );
  assert.equal(browser.props.credit, developer);
  assert.equal(imported.length, 1);
  browser.props.onClose();
  tree = ui.render();
  assert.equal(
    nodes(tree).find((node) => node.type === "CreatorBrowser"),
    undefined,
  );
  assert.match(text(tree), /Game synopsis/);
  assert.equal(imported.length, 1);
  button(tree, "Continue to form").props.onPress();
  assert.equal(imported[1].id, finalGame.id);
  for (const [title, synopsis, score] of [
    ["First Anime", /Anime synopsis/, /MyAnimeList score\s+8\.40 \/ 10/],
    ["First Manga", /Manga synopsis/, /MyAnimeList score\s+8\.40 \/ 10/],
  ]) {
    byLabel(tree, `Preview ${title}`).props.onPress();
    await settle();
    tree = ui.render();
    assert.match(text(tree), synopsis);
    assert.match(scoreText(tree), score);
  }
  byLabel(tree, "Preview First book").props.onPress();
  await settle();
  tree = ui.render();
  assert.match(text(tree), /Book synopsis/);
  const bookLink = byLabel(tree, "View First book on Open Library");
  assert.match(text(bookLink), /4\.12\s+\/ 5\s+Open Library/);
  assert.match(
    bookLink.props.accessibilityHint,
    /Community score 4\.12 out of 5, 42 ratings/,
  );
  const editionControl = nodes(tree).find(
    (node) => node.type === "BookEditionControl",
  );
  assert.equal(editionControl.props.workId, "OL123W");
  assert.equal(editionControl.props.inline, true);
  const edition = {
    id: "OL456M",
    title: "Filhos de Duna",
    language: "Portuguese",
    publisher: "Aleph",
    publicationYear: 2021,
    coverUri: "https://example.com/aleph.jpg",
    summary: "Sinopse em português",
  };
  const bookCover = (tree) =>
    nodes(tree).find(
      (node) => node.type === "Cover" && node.props.type === "Book",
    ).props;
  const changeEdition = (tree, value) =>
    nodes(tree)
      .find((node) => node.type === "BookEditionControl")
      .props.onChange(value);
  editionControl.props.onChange(edition);
  tree = ui.render();
  assert.equal(bookCover(tree).uri, edition.coverUri);
  assert.equal(bookCover(tree).title, edition.title);
  assert.match(text(tree), /First book \(2024\)/);
  assert.match(text(tree), /Sinopse em português/);
  assert.doesNotMatch(text(tree), /Book synopsis/);
  const collapse = byLabel(tree, "Collapse preview of Filhos de Duna");
  assert.equal(collapse.props.accessibilityState.expanded, true);
  collapse.props.onPress();
  tree = ui.render();
  assert.equal(button(tree, "Continue to form"), undefined);
  byLabel(tree, "Preview First book").props.onPress();
  tree = ui.render();
  assert.match(text(tree), /Filhos de Duna/);
  assert.equal(bookCover(tree).uri, edition.coverUri);

  changeEdition(tree, {
    ...edition,
    title: "Second edition",
    summary: "",
    coverUri: "",
  });
  tree = ui.render();
  assert.equal(bookCover(tree).uri, book.coverUri);
  assert.match(text(tree), /Book synopsis/);
  assert.ok(byLabel(tree, "Collapse preview of Second edition"));
  changeEdition(tree, undefined);
  tree = ui.render();
  assert.ok(byLabel(tree, "Collapse preview of First book"));
  assert.doesNotMatch(text(tree), /Second edition|Filhos de Duna|Aleph/);
  assert.equal(bookCover(tree).title, book.title);

  changeEdition(tree, edition);
  byLabel(ui.render(), "Preview Third game").props.onPress();
  await settle();
  tree = ui.render();
  assert.ok(byLabel(tree, "Collapse preview of Third game"));
  assert.doesNotMatch(text(tree), /Filhos de Duna|Aleph|Sinopse em português/);
  assert.equal(bookCover(tree).uri, book.coverUri);
  byLabel(tree, "Preview First book").props.onPress();
  await settle();
  tree = ui.render();
  assert.match(text(tree), /Book synopsis/);
  changeEdition(tree, edition);
  tree = ui.render();
  button(tree, "Continue to form").props.onPress();
  assert.equal(imported.at(-1).title, book.title);
  assert.equal(imported.at(-1).sourceUrl, book.sourceUrl);
  assert.equal(imported.pop().bookEdition, edition);
  const originalEntries = [
    {
      id: "old-movie",
      type: "Movie",
      sourceUrl: "https://www.imdb.com/title/tt1234567/",
    },
  ];
  tree = ui.render({
    entries: [
      ...originalEntries,
      { id: "saved-book", type: "Book", sourceUrl: book.sourceUrl },
    ],
  });
  assert.match(text(tree), /Already in your library.*change its edition/);
  const importBook = button(tree, "Continue to form");
  assert.equal(importBook.props.disabled, true);
  importBook.props.onPress();
  assert.equal(imported.length, 2);
  tree = ui.render({ entries: originalEntries });

  byLabel(tree, "Search in All media").props.onPress();
  byLabel(ui.render(), "Books (Open Library)").props.onPress();
  await settle();
  tree = ui.render();
  assert.equal(byLabel(tree, "Media query").props.value, "Movie");
  assert.match(text(tree), /1 result from Open Library/);
  assert.ok(byLabel(tree, "Preview First book"));
  assert.equal(byLabel(tree, "Preview First movie"), undefined);
  assert.deepEqual(cursors, [undefined, "opaque-next-page"]);
  byLabel(tree, "Clear search").props.onPress();
  tree = ui.render();
  assert.equal(
    byLabel(tree, "Books (Open Library)").props.accessibilityState.selected,
    true,
  );
  byLabel(tree, "TV shows (MDBList)").props.onPress();
  byLabel(ui.render(), "Media query").props.onChangeText("Series");
  byLabel(ui.render(), "Media query").props.onSubmitEditing();
  assert.equal(keyboardDismissals, 2);
  await settle();
  tree = ui.render();
  assert.equal(byLabel(tree, "Preview First movie"), undefined);
  byLabel(tree, "Preview First show").props.onPress();
  await settle();
  tree = ui.render();
  assert.match(text(tree), /3 seasons/);
  assert.match(text(tree), /Series synopsis/);
  assert.equal(scores.render(scorePanel(tree).props), null);
  button(tree, "Continue to form").props.onPress();
  assert.equal(imported[2].type, "TV Show");
  assert.equal(imported[2].duration, 3);
});

test("switching rows cancels the pending preview and detail errors can be retried inline", async () => {
  const first = { id: "1", title: "First", type: "Book" };
  const second = { ...first, id: "2", title: "Second" };
  let late;
  let firstSignal;
  let attempts = 0;
  const screen = mount(
    "screens/LookupImportScreen/LookupImportScreen.tsx",
    "LookupImportScreen",
    { visible: true, entries: [] },
    {
      "./LookupPreview": { LookupPreview: "LookupPreview" },
      "../DiscoveryScreen": {},
      "../../components/Icon": { Icon: "Icon" },
      "../../components/MediaUI": { Cover: "Cover" },
      "../../catalogSearch": {
        searchCatalog: async () => ({ results: [first, second], errors: [] }),
        getCatalogDetails: async (result, signal) => {
          if (result === first) {
            firstSignal = signal;
            return new Promise((resolve) => {
              late = resolve;
            });
          }
          if (++attempts === 1) throw new Error("Details unavailable.");
          return second;
        },
      },
    },
    { Platform: { OS: "android" } },
    { Error },
  );
  const control = (label) =>
    nodes(screen.render()).find(
      (node) => node.props.accessibilityLabel === label,
    ).props;
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  control("Media query").onChangeText("Book");
  control("Search catalog").onPress();
  await settle();
  control("Preview First").onPress();
  assert.equal(control("Preview First").accessibilityState.busy, true);
  control("Preview Second").onPress();
  assert.equal(firstSignal.aborted, true);
  await settle();
  assert.match(text(screen.render()), /Details unavailable.*retry/);
  control("Preview Second").onPress();
  await settle();
  late(first);
  await settle();
  const tree = screen.render();
  assert.doesNotMatch(text(tree), /Details unavailable/);
  assert.equal(
    nodes(tree).find((node) => node.type === "LookupPreview").props.result,
    second,
  );
});

test("catalog searches deduplicate results and keep continuation tied to the original query", async () => {
  const calls = [];
  const result = { id: "one", adapterId: "books", title: "First" };
  const updated = { ...result, title: "Updated" };
  const { searchCatalog, loadMoreCatalogResults } = loadCatalogSearch({
    books: {
      id: "books",
      search: async ({ query, cursor }) => {
        calls.push({ query, cursor });
        return cursor === undefined
          ? { results: [result, result], nextCursor: "next" }
          : { results: [updated] };
      },
    },
  });
  const first = await searchCatalog("  query  ", "books");
  assert.equal(first.results.length, 1);
  const second = await loadMoreCatalogResults(first);
  assert.equal(second.results.length, 1);
  assert.equal(second.results[0], updated);
  assert.equal(first.results[0], result);
  assert.equal(second.continuation, undefined);
  assert.deepEqual(calls, [
    { query: "query", cursor: undefined },
    { query: "query", cursor: "next" },
  ]);
});

test("cancelled searches and previews discard a late response", async () => {
  const result = { id: "one", adapterId: "omdb" };
  const searchSignal = new AbortController();
  const previewSignal = new AbortController();
  const { searchCatalog, getCatalogDetails } = loadCatalogSearch({
    omdb: {
      id: "omdb",
      search: async () => {
        searchSignal.abort();
        return { results: [result] };
      },
      details: async () => {
        previewSignal.abort();
        return result;
      },
    },
  });
  await assert.rejects(
    searchCatalog("title", "all", searchSignal.signal),
    /cancelled/,
  );
  await assert.rejects(
    getCatalogDetails(result, previewSignal.signal),
    /cancelled/,
  );
});
