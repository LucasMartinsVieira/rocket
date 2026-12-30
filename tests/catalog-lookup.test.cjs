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
  const ui = mount(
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
      onClose() {},
      onImport: (result) => imported.push(result),
    },
    {
      "../../catalog": catalog,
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
        View: "View",
      },
      "../../components/BookEditionControl": {
        BookEditionControl: "BookEditionControl",
      },
      "../../components/RelatedTitles": { RelatedTitles: "RelatedTitles" },
      "../../components/CreatorCredits": { CreatorCredits: "CreatorCredits" },
      "../DiscoveryScreen": { CreatorBrowser: "CreatorBrowser" },
      "../../components/CatalogScores": { CatalogScores: scores.render },
      "../../components/Icon": { Icon: "Icon" },
      "../../components/MediaUI": { Cover: "Cover" },
      "../../model": {
        ...load("model.ts"),
        formatDuration: (_, value) => `${value} seasons`,
      },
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
  const byLabel = (tree, label) =>
    nodes(tree).find((node) => node.props.accessibilityLabel === label);
  const button = (tree, label) =>
    nodes(tree).find(
      (node) => node.type === "Pressable" && text(node).trim() === label,
    );
  const settle = () => new Promise((resolve) => setImmediate(resolve));

  byLabel(ui.render(), "Media query").props.onChangeText("Movie");
  button(ui.render(), "Query").props.onPress();
  assert.equal(keyboardDismissals, 1);
  await settle();
  let tree = ui.render();
  assert.ok(byLabel(tree, "Preview First book"));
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
  byLabel(tree, "Fill Add Title form").props.onPress();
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
  byLabel(tree, "Fill Add Title form").props.onPress();
  assert.equal(imported[1].id, finalGame.id);
  for (const [title, synopsis, score] of [
    ["First Anime", /Anime synopsis/, /MyAnimeList score\s+8\.40 \/ 10/],
    ["First Manga", /Manga synopsis/, /MyAnimeList score\s+8\.40 \/ 10/],
    [
      "First book",
      /Book synopsis/,
      /Open Library\s+4\.12 \/ 5\s+Community score\s+42\s+ratings/,
    ],
  ]) {
    byLabel(tree, `Preview ${title}`).props.onPress();
    await settle();
    tree = ui.render();
    assert.match(text(tree), synopsis);
    assert.match(scoreText(tree), score);
  }
  assert.ok(byLabel(tree, "View First book on Open Library"));
  const editionControl = nodes(tree).find(
    (node) => node.type === "BookEditionControl",
  );
  assert.equal(editionControl.props.workId, "OL123W");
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
  assert.match(text(tree), /Original title:\s+First book/);
  assert.match(text(tree), /Sinopse em português/);
  assert.doesNotMatch(text(tree), /Book synopsis/);
  assert.match(
    text(tree),
    /IMPORT PREVIEW\s+Filhos de Duna\s+Portuguese · Aleph · 2021/,
  );
  assert.ok(byLabel(tree, "Preview Filhos de Duna"));

  changeEdition(tree, {
    ...edition,
    title: "Second edition",
    summary: "",
    coverUri: "",
  });
  tree = ui.render();
  assert.equal(bookCover(tree).uri, book.coverUri);
  assert.match(text(tree), /Book synopsis/);
  assert.match(text(tree), /IMPORT PREVIEW\s+Second edition/);
  changeEdition(tree, undefined);
  tree = ui.render();
  assert.match(text(tree), /IMPORT PREVIEW\s+First book \(2024\)/);
  assert.doesNotMatch(text(tree), /Original title:|Aleph/);
  assert.equal(bookCover(tree).title, book.title);

  changeEdition(tree, edition);
  byLabel(ui.render(), "Preview Third game").props.onPress();
  await settle();
  tree = ui.render();
  assert.match(text(tree), /IMPORT PREVIEW\s+Third game/);
  assert.doesNotMatch(text(tree), /Filhos de Duna|Aleph|Sinopse em português/);
  assert.equal(bookCover(tree).uri, book.coverUri);
  byLabel(tree, "Preview First book").props.onPress();
  await settle();
  tree = ui.render();
  assert.match(text(tree), /Book synopsis/);
  changeEdition(tree, edition);
  tree = ui.render();
  byLabel(tree, "Fill Add Title form").props.onPress();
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
  const importBook = byLabel(tree, "Fill Add Title form");
  assert.equal(importBook.props.disabled, true);
  importBook.props.onPress();
  assert.equal(imported.length, 2);
  tree = ui.render({ entries: originalEntries });

  button(tree, "Books (Open Library)").props.onPress();
  tree = ui.render();
  byLabel(tree, "Media query").props.onSubmitEditing();
  assert.equal(keyboardDismissals, 2);
  await settle();
  tree = ui.render();
  assert.ok(byLabel(tree, "Preview First book"));
  assert.equal(byLabel(tree, "Preview First movie"), undefined);
  assert.deepEqual(cursors, [undefined, "opaque-next-page"]);
  button(tree, "TV Shows (MDBList)").props.onPress();
  byLabel(ui.render(), "Media query").props.onSubmitEditing();
  await settle();
  tree = ui.render();
  assert.equal(byLabel(tree, "Preview First movie"), undefined);
  byLabel(tree, "Preview First show").props.onPress();
  await settle();
  tree = ui.render();
  assert.match(text(tree), /3 seasons/);
  assert.match(text(tree), /Series synopsis/);
  assert.equal(scores.render(scorePanel(tree).props), null);
  byLabel(tree, "Fill Add Title form").props.onPress();
  assert.equal(imported[2].type, "TV Show");
  assert.equal(imported[2].duration, 3);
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
