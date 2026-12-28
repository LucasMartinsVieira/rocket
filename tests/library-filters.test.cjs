const assert = require("node:assert/strict");
const { test } = require("node:test");
const { mountApp } = require("./helpers/app.cjs");
const { load } = require("./helpers/catalog-module.cjs");
const { mount, nodes, text } = require("./helpers/native-ui.cjs");

const model = load("model.ts");
const controls = {
  ActivitySheet: "ActivitySheet",
  Action: "Action",
  useActivityStyles: () => ({}),
};
const icons = { Icon: "Icon", MEDIA_TYPE_ICONS: { Book: "book" } };
const modules = {
  "../../library": load("library.ts"),
  "../../model": model,
  "../ActivityControls": controls,
  "../Icon": icons,
  "../MediaTypeFilter": {
    mediaTypeLabels: {
      Anime: "Anime",
      Manga: "Manga",
      Movie: "Movies",
      "TV Show": "TV Shows",
      Book: "Books",
      Game: "Games",
    },
  },
  "./LibraryControls": { LibrarySearch: "LibrarySearch" },
};
const component = (tree, type) =>
  nodes(tree).find((n) => n.type === type)?.props;
const button = (tree, label) =>
  nodes(tree).find(
    (n) => n.props.accessibilityLabel === label || n.props.label === label,
  )?.props;

test("Library combines live filters, keeps search and allows removing a single filter after switching views", async () => {
  const book = {
    ...model.emptyDraft(),
    id: "book",
    title: "One",
    creator: "Author",
    type: "Book",
    status: "Revisiting",
  };
  const app = await mountApp({
    entries: [
      book,
      { ...book, id: "two", title: "Two", status: "Planned" },
      { ...book, id: "three", title: "Three", type: "Manga" },
      { ...book, id: "four", creator: "Other" },
    ],
    activityRepository: {
      list: async () => [
        { mediaId: book.id, state: "Completed", endDate: null },
      ],
    },
  });
  const screen = mount(
    "screens/LibraryScreen/LibraryScreen.tsx",
    "LibraryScreen",
    {},
    {
      "../../components/Icon": icons,
      "../../components/MediaUI": { ToggleButton: "ToggleButton" },
      "../../components/LibraryControls": {
        LibraryFilters: "LibraryFilters",
        CompletionOrder: "CompletionOrder",
      },
    },
  );
  const filters = mount(
    "components/LibraryControls/LibraryFilters.tsx",
    "LibraryFilters",
    {},
    modules,
  );
  const shelf = () => screen.render(component(app.render(), "LibraryScreen"));
  const render = () => filters.render(component(shelf(), "LibraryFilters"));
  const sheet = () => component(render(), "ActivitySheet");
  const group = (title) => {
    const node = nodes(sheet().children).find((n) => n.props.title === title);
    return node.type(node.props);
  };
  assert.equal(sheet(), undefined);
  assert.equal(component(render(), "ScrollView"), undefined);
  component(render(), "LibrarySearch").onChange("Author");
  button(render(), "Filter library").onPress();
  assert.equal(
    button(render(), "Filter library").accessibilityState.expanded,
    true,
  );
  assert.equal(sheet().subtitle, "3 matching titles");
  assert.equal(sheet().footer, undefined);
  assert.equal(sheet().headerAction, null);
  const sortButton = () => button(sheet().children, "Sort by");
  assert.equal(sortButton().accessibilityValue.text, "Recently updated");
  sortButton().onPress();
  assert.equal(sortButton().accessibilityState.expanded, true);
  assert.equal(
    button(group("Sort by"), "Recently updated").accessibilityState.checked,
    true,
  );
  button(group("Sort by"), "Title Z–A").onPress();
  assert.equal(sortButton().accessibilityState.expanded, false);
  assert.equal(sortButton().accessibilityValue.text, "Title Z–A");
  assert.equal(sheet().headerAction, null);
  assert.equal(component(render(), "ScrollView"), undefined);
  assert.deepEqual(
    component(shelf(), "FlatList").data.map((item) => item.title),
    ["Two", "Three", "One"],
  );
  assert.equal(
    button(group("Status"), "All statuses").accessibilityState.checked,
    true,
  );
  button(group("Media type"), "Books").onPress();
  assert.equal(sheet().subtitle, "2 matching titles");
  assert.equal(sheet().headerAction.props.label, "Clear all");
  button(group("Status"), "Revisiting").onPress();
  assert.equal(sheet().subtitle, "1 matching title");
  button(group("Finish date"), "Recorded").onPress();
  assert.equal(sheet().subtitle, "No matching titles");
  button(group("Finish date"), "Not recorded").onPress();
  assert.equal(
    button(group("Finish date"), "Not recorded").accessibilityState.checked,
    true,
  );
  assert.equal(sheet().subtitle, "1 matching title");
  sheet().onClose();
  assert.equal(sheet(), undefined);
  assert.equal(component(shelf(), "CompletionOrder"), undefined);
  assert.deepEqual(component(shelf(), "FlatList").data, [book]);
  button(shelf(), "Table").onPress();
  assert.equal(button(shelf(), "Table").active, true);
  assert.equal(component(shelf(), "FlatList").numColumns, 1);
  assert.equal(
    button(render(), "Filter library").accessibilityValue.text,
    "Books, Revisiting, Finish date: Not recorded",
  );
  button(render(), "Remove filter: Finish date: Not recorded").onPress();
  assert.equal(component(shelf(), "CompletionOrder"), undefined);
  assert.equal(
    button(render(), "Filter library").accessibilityValue.text,
    "Books, Revisiting",
  );
  button(render(), "Filter library").onPress();
  button(group("Media type"), "Books").onPress();
  assert.equal(
    button(group("Media type"), "All media").accessibilityState.checked,
    true,
  );
  assert.equal(sheet().subtitle, "2 matching titles");
  button(sheet().headerAction, "Clear all").onPress();
  assert.equal(sheet().subtitle, "3 matching titles");
  assert.equal(sortButton().accessibilityValue.text, "Title Z–A");
  assert.equal(sheet().headerAction, null);
  sheet().onClose();
  assert.equal(component(render(), "LibrarySearch").value, "Author");
  assert.equal(button(shelf(), "Table").active, true);
  assert.equal(component(render(), "ScrollView"), undefined);
  app.unmount();
});

test("all eight Library orders keep missing values last and leave source order intact", () => {
  const { LIBRARY_SORTS, sortLibrary } = modules["../../library"];
  const entry = (title, day, updated, releaseYear, rating) => ({
    id: `${Date.UTC(2026, 0, day).toString(36)}-abc12345`,
    updatedAt: new Date(Date.UTC(2026, 1, updated)).toISOString(),
    title,
    releaseYear,
    rating,
  });
  const entries = Object.freeze([
    entry("C", 1, 4, 2000, 3),
    entry("B", 3, 1, 2020, 1),
    entry("A", 2, 2, null, null),
    entry("D", 4, 3, 2000, 5),
  ]);
  const expected = {
    "Recently updated": "CDAB",
    "Recently added": "DBAC",
    "Title A–Z": "ABCD",
    "Title Z–A": "DCBA",
    "Release year (newest first)": "BCDA",
    "Release year (oldest first)": "CDBA",
    "Highest rated": "DCBA",
    "Lowest rated": "BCDA",
  };
  assert.deepEqual(Array.from(LIBRARY_SORTS), Object.keys(expected));
  for (const [sort, order] of Object.entries(expected)) {
    assert.equal(
      sortLibrary(entries, sort)
        .map((item) => item.title)
        .join(""),
      order,
      sort,
    );
  }
  const unknown = { ...entries[0], id: "external" };
  assert.equal(
    sortLibrary([unknown, ...entries], "Recently added").at(-1),
    unknown,
  );
});

test("Library remembers sort across launches and ignores unknown preferences", async () => {
  const storage = new Map();
  const preferences = () =>
    load("repositories/libraryPreferences.ts", {
      "../library": modules["../../library"],
      "expo-sqlite/kv-store": {
        __esModule: true,
        default: {
          getItem: async (key) => storage.get(key),
          setItem: async (key, value) => {
            storage.set(key, value);
          },
        },
      },
    }).libraryPreferences;
  const start = () =>
    mountApp({
      libraryPreferences: preferences(),
      entries: [
        { ...model.emptyDraft(), id: "one", rating: 1 },
        { ...model.emptyDraft(), id: "two", rating: 5 },
      ],
    });
  const first = await start();
  const shelf = component(first.render(), "LibraryScreen");
  assert.equal(shelf.librarySort, "Recently updated");
  shelf.setLibrarySort("Lowest rated");
  shelf.setLibrarySort("Highest rated");
  await new Promise(setImmediate);
  first.unmount();
  const next = await start();
  const restored = component(next.render(), "LibraryScreen");
  assert.equal(restored.librarySort, "Highest rated");
  assert.deepEqual(
    restored.entries.map(({ rating }) => rating),
    [5, 1],
  );
  next.unmount();
  storage.set("library.sort", "unknown");
  assert.equal(await preferences().loadSort(), "Recently updated");
});

test("compact view buttons retain accessible names, selected state and separate actions", () => {
  for (const label of ["Covers", "Table"]) {
    let pressed = false;
    const ui = mount(
      "components/MediaUI/ToggleButton.tsx",
      "ToggleButton",
      {
        label,
        active: true,
        onPress: () => {
          pressed = true;
        },
      },
      {
        "../Icon": icons,
        "react-native-svg": { __esModule: true, default: "Svg", Path: "Path" },
      },
    );
    const toggle = button(ui.render(), `${label} view`);
    assert.equal(toggle.accessibilityState.selected, true);
    assert.equal(component(ui.render(), "Svg").pointerEvents, "none");
    assert.ok(component(ui.render(), "Path"));
    assert.equal(text(ui.render()).trim(), "");
    toggle.onPress();
    assert.ok(pressed);
    assert.equal(
      ui.render({ active: false }).props.accessibilityState.selected,
      false,
    );
    assert.equal(component(ui.render(), "Svg"), undefined);
  }
});
