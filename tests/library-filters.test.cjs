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
  "../MediaUI": { ToggleButton: "ToggleButton" },
  "./LibraryControls": { LibrarySearch: "LibrarySearch" },
};
const screenModules = {
  "../../../assets/library-art.png": 1,
  "../../components/SetupButton": { SetupButton: "SetupButton" },
  "../../library": modules["../../library"],
  "../../components/Icon": icons,
  "../../components/MediaUI": { Cover: "Cover" },
  "../../components/LibraryControls": {
    CollectionFilters: "CollectionFilters",
    CollectionToolbar: "CollectionToolbar",
    CompletionOrder: "CompletionOrder",
  },
};
const component = (tree, type) =>
  nodes(tree).find((n) => n.type === type)?.props;
const button = (tree, label) =>
  nodes(tree).find(
    (n) => n.props.accessibilityLabel === label || n.props.label === label,
  )?.props;

function mountControls(shelf) {
  const filters = mount(
    "components/LibraryControls/CollectionFilters.tsx",
    "CollectionFilters",
    {},
    modules,
  );
  const tools = mount(
    "components/LibraryControls/LibraryControls.tsx",
    "CollectionToolbar",
    {},
    modules,
  );
  const render = () => filters.render(component(shelf(), "CollectionFilters"));
  const toolbar = () => tools.render(component(shelf(), "CollectionToolbar"));
  const sheet = () => component(render(), "ActivitySheet");
  const group = (title) => {
    const node = nodes(sheet().children).find((n) => n.props.title === title);
    return node.type(node.props);
  };
  return { render, toolbar, sheet, group };
}

test("empty Library buttons open Discovery and the editor, preserving filters until the first save", async (t) => {
  const entries = [];
  const app = await mountApp({
    entryRepository: {
      list: async () => [...entries],
      save: async (draft) => {
        entries.push({ ...draft, id: "first" });
        return "first";
      },
    },
  });
  t.after(() => app.unmount());
  const library = () => component(app.render(), "LibraryScreen");
  const form = () => component(app.render(), "EntryFormModal");
  const screen = mount(
    "screens/LibraryScreen/LibraryScreen.tsx",
    "LibraryScreen",
    {},
    screenModules,
    { Image: "Image" },
  );
  const pressEmptyAction = (label) => {
    const feed = component(screen.render(library()), "FlatList");
    const props = button(feed.ListEmptyComponent, label);
    assert.ok(props, `Missing empty Library action: ${label}`);
    const control = mount(
      "components/SetupButton/SetupButton.tsx",
      "SetupButton",
      props,
      { "../Icon": icons },
    ).render();
    assert.equal(control.props.accessibilityLabel, label);
    assert.equal(control.props.disabled, false);
    control.props.onPress();
  };
  assert.equal(button(app.render(), "Add title"), undefined);
  pressEmptyAction("Explore Discovery");
  assert.ok(component(app.render(), "DiscoveryScreen"));
  button(app.render(), "LIBRARY").onPress();
  library().setSearch("Dune");
  library().setTypeFilter("Book");
  library().setStatusFilter("Completed");
  library().setFinishFilter("Recorded");
  pressEmptyAction("Add your first title");
  assert.equal(form().visible, true);
  form().onClose();
  assert.equal(library().search, "Dune");
  assert.equal(library().typeFilter, "Book");
  assert.equal(library().statusFilter, "Completed");
  assert.equal(library().finishFilter, "Recorded");
  pressEmptyAction("Add your first title");
  form().setValue("title", "First title");
  form().onSave();
  await new Promise(setImmediate);
  assert.equal(library().entries[0].title, "First title");
  assert.ok(button(app.render(), "Add title"));
});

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
    screenModules,
  );
  const shelf = () => screen.render(component(app.render(), "LibraryScreen"));
  const { render, toolbar, sheet, group } = mountControls(shelf);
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
  button(toolbar(), "Table").onPress();
  assert.equal(button(toolbar(), "Table").active, true);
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
  assert.equal(button(toolbar(), "Table").active, true);
  assert.equal(component(render(), "ScrollView"), undefined);
  app.unmount();
});

test("Lists searches names, descriptions and titles, keeps its own filters and layout and starts creation with the selected type", async (t) => {
  const lists = [
    { id: "a", name: "Books", type: "Book", description: "Travel" },
    { id: "b", name: "Travel", type: "Movie", description: "" },
    { id: "c", name: "Weekend", type: "Book", description: "" },
  ];
  const entries = Array.from({ length: 4 }, (_, i) => ({
    ...model.emptyDraft(),
    id: `${i}`,
    title: `Title ${i}`,
    type: "Book",
    listIds: ["c"],
    alternateTitles: i === 3 ? ["Travel"] : [],
    creator: "Author",
  }));
  const app = await mountApp({
    entries,
    listRepository: {
      list: async () => lists,
      getEntryIds: async (id) =>
        id === "c" ? entries.map((entry) => entry.id) : [],
    },
  });
  t.after(() => app.unmount());
  const library = () => component(app.render(), "LibraryScreen");
  library().setSearch("different");
  library().setTypeFilter("Game");
  button(app.render(), "LISTS").onPress();
  const screen = mount(
    "screens/ListsScreen/ListsScreen.tsx",
    "ListsScreen",
    {},
    screenModules,
  );
  const shelf = () => screen.render(component(app.render(), "ListsScreen"));
  const { render, toolbar, sheet, group } = mountControls(shelf);
  const feed = () => component(shelf(), "FlatList");
  const ids = () => Array.from(feed().data, (list) => list.id);
  const search = () => component(render(), "LibrarySearch");
  assert.equal(search().scope, "lists");
  assert.equal(feed().numColumns, 2);
  assert.equal(button(toolbar(), "Grid").active, true);
  assert.deepEqual(ids(), ["a", "b", "c"]);
  search().onChange("title 3");
  assert.deepEqual(ids(), ["c"]);
  assert.match(text(toolbar()), /1 list\b/);
  search().onChange("Author");
  assert.deepEqual(ids(), ["c"]);
  search().onChange(" TRAVEL ");
  button(render(), "Filter lists").onPress();
  assert.equal(sheet().subtitle, "3 matching lists");
  assert.equal(sheet().headerAction, null);
  assert.equal(
    nodes(sheet().children).some((n) =>
      ["Finish date", "Status"].includes(n.props.title),
    ),
    false,
  );
  button(sheet().children, "Sort by").onPress();
  button(group("Sort by"), "Most titles").onPress();
  assert.equal(sheet().headerAction, null);
  button(group("Media type"), "Books").onPress();
  assert.deepEqual(ids(), ["c", "a"]);
  assert.equal(sheet().subtitle, "2 matching lists");
  button(sheet().headerAction, "Clear all").onPress();
  assert.equal(search().value, " TRAVEL ");
  assert.deepEqual(ids(), ["c", "a", "b"]);
  button(group("Media type"), "Books").onPress();
  sheet().onClose();
  button(toolbar(), "Compact").onPress();
  assert.equal(feed().numColumns, 1);
  assert.ok(button(render(), "Remove filter: Books"));
  component(app.render(), "ListsScreen").onOpen(lists[2]);
  assert.equal(button(app.render(), "New list"), undefined);
  button(app.render(), "Back to lists").onPress();
  assert.deepEqual(ids(), ["c", "a"]);
  button(app.render(), "New list").onPress();
  const create = component(app.render(), "CreateListScreen");
  assert.equal(create.initialType, "Book");
  create.onCancel();
  button(app.render(), "LIBRARY").onPress();
  assert.equal(library().search, "different");
  assert.equal(library().typeFilter, "Game");
  assert.equal(library().layout, "covers");
  button(app.render(), "LISTS").onPress();
  assert.equal(button(toolbar(), "Compact").active, true);
  assert.deepEqual(ids(), ["c", "a"]);
  button(render(), "Remove filter: Books").onPress();
  assert.deepEqual(ids(), ["c", "a", "b"]);
  search().onChange("missing");
  assert.equal(feed().data.length, 0);
  component(feed().ListEmptyComponent, "Pressable").onPress();
  assert.equal(search().value, "");
  assert.deepEqual(ids(), ["c", "a", "b"]);
});

test("Lists fits phone and tablet grids and reduces columns for large text", () => {
  for (const [width, fontScale, columns] of [
    [320, 1, 2],
    [400, 1.5, 1],
    [840, 1, 4],
  ]) {
    const list = { id: "last", name: "Last", type: "Book", description: "" };
    const screen = mount(
      "screens/ListsScreen/ListsScreen.tsx",
      "ListsScreen",
      {
        lists: [list],
        entries: [],
        order: { last: [] },
        search: "",
        typeFilter: "All",
        sort: "Name A–Z",
        layout: "covers",
      },
      screenModules,
      { useWindowDimensions: () => ({ width, fontScale }) },
    );
    const feed = component(screen.render(), "FlatList");
    assert.equal(feed.numColumns, columns);
    assert.equal(feed.keyExtractor(list), list.id);
    assert.equal(Boolean(feed.columnWrapperStyle), columns > 1);
    const { cardWidth } = feed.renderItem({ item: list }).props;
    assert.equal(columns * cardWidth + (columns - 1) * 16, width - 32);
    assert.match(
      text(
        component(screen.render({ lists: [] }), "FlatList").ListEmptyComponent,
      ),
      /No lists yet/,
    );
  }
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

test("Library and Lists remember independent sorts across launches and ignore unknown preferences", async () => {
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
    });
  const start = () =>
    mountApp({
      ...preferences(),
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
  button(first.render(), "LISTS").onPress();
  const lists = component(first.render(), "ListsScreen");
  assert.equal(lists.sort, "Name A–Z");
  lists.setSort("Newest first");
  await new Promise(setImmediate);
  first.unmount();
  const next = await start();
  const restored = component(next.render(), "LibraryScreen");
  assert.equal(restored.librarySort, "Highest rated");
  assert.deepEqual(
    restored.entries.map(({ rating }) => rating),
    [5, 1],
  );
  button(next.render(), "LISTS").onPress();
  assert.equal(component(next.render(), "ListsScreen").sort, "Newest first");
  next.unmount();
  storage.set("library.sort", "unknown");
  storage.set("lists.sort", "unknown");
  assert.equal(
    await preferences().libraryPreferences.loadSort(),
    "Recently updated",
  );
  assert.equal(await preferences().listPreferences.loadSort(), "Name A–Z");
});

test("compact view buttons retain accessible names, selected state and separate actions", () => {
  for (const label of ["Covers", "Table", "Grid", "Compact"]) {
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
