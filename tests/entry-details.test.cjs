const assert = require("node:assert/strict");
const { test } = require("node:test");
const { catalog, load } = require("./helpers/catalog-module.cjs");
const { mount, nodes, text } = require("./helpers/native-ui.cjs");

const model = load("model.ts");
const icons = { Icon: "Icon", MEDIA_TYPE_ICONS: {} };
const overview = "screens/EntryModals/EntryOverview.tsx";
const writing = "screens/EntryModals/EntryWriting.tsx";
const entry = {
  ...model.emptyDraft(),
  id: "book",
  type: "Book",
  title: "Book title",
  creatorRole: "Author",
  creator: "Writer",
  releaseYear: 1998,
  duration: 323,
  status: "Completed",
  startDate: "2025-01-10",
  endDate: "2025-02-01",
};

function dependencies() {
  const write = mount(
    "components/ActivityControls/ActivityControls.tsx",
    "useActivityWrite",
    {},
    {
      "../../model": model,
      "../Icon": icons,
      "@react-native-community/datetimepicker": {},
    },
  );
  return {
    "../../catalog": catalog,
    "../../components/CreatorCredits": {
      SavedCreatorCredits: "SavedCreatorCredits",
    },
    "../../model": model,
    "../../components/Icon": icons,
    "../../components/MediaUI": { Cover: "Cover" },
    "../../components/RatingStars": { RatingStars: "RatingStars" },
    "../../components/ActivityControls": {
      ActivitySheet: "Sheet",
      Action: "Action",
      useActivityWrite: () => write.render(),
    },
  };
}

function control(ui, label) {
  return nodes(ui.render()).find((n) => n.props.accessibilityLabel === label)
    ?.props;
}

test("details show the current dates and facts, with all six statuses available", () => {
  const changes = [];
  const ui = mount(
    overview,
    "EntryOverview",
    { entry, onChangeStatus: (status) => changes.push(status) },
    dependencies(),
  );
  const content = text(ui.render());
  for (const value of [
    "Author",
    "Writer",
    "323 pages",
    "Start date",
    "Finish date",
    model.formatCalendarDate(entry.startDate),
    model.formatCalendarDate(entry.endDate),
  ]) {
    assert.ok(content.includes(value), value);
  }
  control(ui, "Status: Completed").onPress();
  for (const status of model.STATUSES) {
    assert.equal(
      control(ui, status).accessibilityState.checked,
      status === "Completed",
    );
  }
  control(ui, "Completed").onPress();
  assert.deepEqual(changes, []);
  control(ui, "Status: Completed").onPress();
  control(ui, "Revisiting").onPress();
  assert.deepEqual(changes, ["Revisiting"]);
  assert.equal(
    control(ui, "Status: Completed").accessibilityState.expanded,
    false,
  );
  assert.doesNotMatch(
    text(ui.render({ entry: { ...entry, status: "Dropped" } })),
    /Finish date/,
  );
  const blank = text(
    ui.render({ entry: model.emptyDraft(), statusBusy: true }),
  );
  assert.doesNotMatch(blank, /date|pages|Author|1998/);
  assert.equal(control(ui, "Status: Planned").disabled, true);
});

test("additional titles expand without losing the current status or rating", async () => {
  const ratings = [];
  const ui = mount(
    overview,
    "EntryOverview",
    {
      entry: { ...entry, alternateTitles: ["Alias", "Other name"], rating: 4 },
      onChangeRating: async (value) => ratings.push(value),
    },
    dependencies(),
    { useWindowDimensions: () => ({ width: 320, fontScale: 1.5 }) },
  );
  assert.match(text(ui.render()), /Alias/);
  assert.doesNotMatch(text(ui.render()), /Other name/);
  nodes(ui.render())
    .find((n) => n.type === "Pressable" && text(n).includes("1 more title"))
    .props.onPress();
  assert.match(text(ui.render()), /Other name/);
  assert.ok(control(ui, "Status: Completed"));
  const stars = () =>
    nodes(ui.render()).find((n) => n.type === "RatingStars").props;
  assert.equal(stars().value, 4);
  const change = stars().onChange;
  change(null);
  change(2);
  assert.equal(stars().disabled, true);
  await new Promise(setImmediate);
  assert.equal(stars().disabled, false);
  assert.deepEqual(ratings, [null]);
});

test("only source-linked books, games, manga and anime offer creator browsing", () => {
  const ui = mount(overview, "EntryOverview", { entry }, dependencies());
  for (const [type, sourceUrl, expected] of [
    ["Book", "https://openlibrary.org/works/OL12W/Title", "openlibrary:OL12W"],
    ["Manga", "https://myanimelist.net/manga/42", "tenrai:manga:42"],
    ["Anime", "https://myanimelist.net/anime/42/Title", "tenrai:anime:42"],
    ["Game", "https://www.igdb.com/games/title", "igdb:title"],
    ["Movie", "https://mdblist.com/movie/tt123", undefined],
    ["TV Show", "https://mdblist.com/show/tt123", undefined],
    ["Book", "", undefined],
    ["Manga", "https://myanimelist.net/anime/42", undefined],
  ]) {
    const tree = ui.render({ entry: { ...entry, type, sourceUrl } });
    const links = nodes(tree).find(
      (node) => node.type === "SavedCreatorCredits",
    );
    assert.equal(links?.props.sourceKey, expected);
    assert.match(text(tree), /Writer/);
  }
});

test("only overflowing summaries offer expansion, and collapse restores the preview", () => {
  const ui = mount(
    overview,
    "EntrySummary",
    { summary: "Summary text" },
    dependencies(),
  );
  const measure = (length) =>
    nodes(ui.render())
      .find((n) => n.props.onTextLayout)
      .props.onTextLayout({
        nativeEvent: { lines: Array(length) },
      });
  const limit = () =>
    nodes(ui.render()).find((n) => n.props.selectable).props.numberOfLines;
  measure(4);
  assert.equal(control(ui, "Read full summary"), undefined);
  measure(6);
  assert.equal(limit(), 5);
  control(ui, "Read full summary").onPress();
  assert.equal(limit(), undefined);
  control(ui, "Show less of summary").onPress();
  assert.equal(limit(), 5);
});

test("editing the note keeps the journal draft and the latest three entries separate", async () => {
  const notes = [];
  const ui = mount(
    writing,
    "EntryWriting",
    {
      note: "Saved thought",
      journalDraft: "Pending thought",
      onSaveNote: async (value) => notes.push(value),
      journal: ["Latest", "Second", "Third", "Oldest"].map((body, i) => ({
        id: String(i),
        body,
        createdAt: "2025-01-01T12:00:00Z",
      })),
    },
    dependencies(),
  );
  assert.doesNotMatch(text(ui.render()), /Oldest/);
  nodes(ui.render())
    .find((n) => n.type === "Pressable" && text(n) === "View all 4 entries")
    .props.onPress();
  assert.match(text(ui.render()), /Oldest/);
  const editor = () =>
    nodes(ui.render()).find((n) => n.type.name === "WritingEditor").props;
  control(ui, "Edit note").onPress();
  editor().onChange("Updated thought");
  await editor().onSave();
  assert.deepEqual(notes, ["Updated thought"]);
  editor().onClose();
  control(ui, "Continue journal entry").onPress();
  assert.equal(editor().value, "Pending thought");
});

test("journal save blocks repeated taps and keeps failed text open for retry", async () => {
  let calls = 0;
  let closed = 0;
  const ui = mount(
    writing,
    "WritingEditor",
    {
      title: "Add journal entry",
      label: "Journal entry",
      unchanged: "",
      value: "   ",
      onClose: () => closed++,
      onSave: async () => {
        if (++calls === 1) throw new Error("write failed");
      },
    },
    dependencies(),
  );
  const save = () =>
    nodes(ui.render().props.footer).find((n) => n.type === "Action").props;
  assert.equal(save().disabled, true);
  ui.render({ value: "Draft" });
  const submit = save().onPress;
  submit();
  submit();
  assert.equal(save().disabled, true);
  assert.equal(calls, 1);
  await new Promise(setImmediate);
  assert.equal(closed, 0);
  assert.match(text(ui.render()), /try again/i);
  assert.equal(control(ui, "Journal entry").value, "Draft");
  save().onPress();
  await new Promise(setImmediate);
  assert.equal(closed, 1);
});

test("the compact form keeps the work title and draft history when choosing a translated edition", () => {
  const draft = {
    ...model.emptyDraft(),
    title: "Original",
    type: "Book",
    sourceUrl: "https://openlibrary.org/works/OL123W",
    pastCompletions: [{ startDate: null, endDate: "2020-01-02" }],
  };
  const ui = mount(
    "screens/EntryModals/EntryFields.tsx",
    "EntryFields",
    {
      draft,
      formError: "",
      setValue: (key, value) => {
        draft[key] = value;
      },
    },
    {
      ...dependencies(),
      "../../components/BookEditionControl": { BookEditionControl: "Edition" },
      "../../components/MediaUI": { Cover: "Cover", FormField: "Field" },
    },
  );
  const edition = () =>
    nodes(ui.render()).find((item) => item.type === "Edition").props;
  assert.equal(edition().workId, "OL123W");
  const labels = () =>
    nodes(ui.render())
      .filter((item) => item.type === "Field")
      .map((item) => item.props.label);
  assert.deepEqual(labels(), ["Title", "Author", "First published", "Pages"]);
  control(ui, "Add cover").onPress();
  assert.ok(labels().includes("Cover image URL"));
  edition().onChange({
    id: "OL456M",
    title: "Translated",
    summary: "Description",
    coverUri: "https://example.com/book.jpg",
  });
  assert.equal(draft.title, "Translated");
  assert.equal(draft.summary, "Description");
  assert.equal(draft.coverUri, "https://example.com/book.jpg");
  assert.deepEqual(Array.from(draft.alternateTitles), ["Original"]);
  edition().onChange();
  assert.equal(draft.bookEdition, undefined);
  assert.equal(draft.pastCompletions[0].endDate, "2020-01-02");
});

test("list management reflects current memberships and offers only compatible lists", async () => {
  const changes = [];
  const ui = mount(
    "screens/EntryModals/EntryModals.tsx",
    "EntryDetails",
    {
      plans: [],
      detailEntry: { ...entry, listIds: ["books"] },
      lists: [
        { id: "books", type: "Book", name: "Books" },
        { id: "movies", type: "Movie", name: "Movies" },
      ],
      onToggleList: async (...change) => changes.push(change),
    },
    {
      ...dependencies(),
      "../../components/ActivityHistory": {},
      "../../components/BookEditionControl": {},
      "../../components/DeleteConfirmationDialog": {},
      "../../components/PlanEditor": {},
      "../../components/RelatedTitles": {},
      "../LookupImportScreen": {},
      "./EntryFields": {},
      "./EntryOverview": {},
      "./EntryWriting": {},
    },
  );
  control(ui, "Manage list memberships, in 1 list").onPress();
  assert.equal(control(ui, "Books").accessibilityState.checked, true);
  assert.equal(control(ui, "Movies"), undefined);
  control(ui, "Books").onPress();
  await new Promise(setImmediate);
  assert.deepEqual(changes, [["books", false]]);
  ui.render({ detailEntry: entry });
  assert.equal(control(ui, "Books").accessibilityState.checked, false);
});
