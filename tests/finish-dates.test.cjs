const assert = require("node:assert/strict");
const { test } = require("node:test");
const { mountApp } = require("./helpers/app.cjs");
const { load } = require("./helpers/catalog-module.cjs");
const { mount, nodes, text } = require("./helpers/native-ui.cjs");

const library = load("library.ts");
const model = load("model.ts");
const activity = load("activity.ts", { "./model": model });
const goals = load("goals.ts", { "./activity": activity, "./model": model });
const controls = {
  useActivityStyles: () => ({}),
  useActivityWrite: () => ({ run: (task) => task() }),
  ActivitySheet: "ActivitySheet",
  Action: "Action",
  DateField: "DateField",
};
const icons = { Icon: "Icon", MEDIA_TYPE_ICONS: {} };
const history = (name, props, native) =>
  mount(
    "components/ActivityHistory/ActivityHistory.tsx",
    name,
    props,
    {
      "../../model": model,
      "../../activity": activity,
      "../../goals": goals,
      "../ActivityControls": controls,
      "../Icon": icons,
      "../MediaUI": { Cover: "Cover" },
    },
    native,
  );
function fieldIn(form, label) {
  const tree = form.render();
  return nodes([tree, tree.props.footer]).find(
    (node) =>
      node.props.label === label || node.props.accessibilityLabel === label,
  )?.props;
}
const goalModules = {
  "../../model": model,
  "../../activity": activity,
  "../../goals": goals,
  "../../library": library,
  "../../components/LibraryControls": {
    LibrarySearch: "LibrarySearch",
    CompletionOrder: "CompletionOrder",
  },
  "../../components/ActivityControls": controls,
  "../../components/MediaUI": {},
  "../../components/Icon": icons,
  "./GoalEditor": {},
  "./GoalOverview": { GoalOverview: "GoalOverview" },
};
const entry = {
  ...model.emptyDraft(),
  id: "movie",
  type: "Movie",
  title: "Spider-Man",
  alternateTitles: ["Homem-Aranha"],
  creator: "Sam Raimi",
  status: "Revisiting",
};
const completion = {
  mediaId: entry.id,
  id: "original",
  state: "Completed",
  createdAt: "2026-02-01T10:00:00.000Z",
  current: false,
  startDate: null,
  endDate: null,
};
const goal = {
  id: "one",
  mediaType: "Movie",
  target: 2,
  period: "Year",
  startDate: "2026-01-01",
  endDate: "2026-12-31",
  includeRepeats: true,
};

test("finish filters match individual completions for every type, independently of current status", () => {
  for (const type of model.MEDIA_TYPES) {
    const entries = [
      { ...entry, type },
      { ...entry, type, id: "new", status: "Planned" },
      { ...entry, type, id: "dropped", status: "Dropped" },
    ];
    const activities = [
      completion,
      { ...completion, id: "repeat", endDate: "2026-02-01" },
      { ...completion, id: "now", state: "Ongoing", current: true },
      {
        ...completion,
        id: "stop",
        mediaId: "dropped",
        state: "Abandoned",
        endDate: "2026-01-01",
      },
    ];
    const results = (filter, status = "All") =>
      library.filterLibrary(entries, {
        type,
        search: "",
        status,
        completions: library.completionIndex(activities, filter),
      });
    assert.deepEqual(results("Any"), entries);
    assert.deepEqual(results("Recorded"), [entries[0]]);
    assert.deepEqual(results("Not recorded"), [entries[0]]);
    assert.deepEqual(results("Not recorded", "Completed"), []);
    assert.deepEqual(results("Not recorded", "Revisiting"), [entries[0]]);
  }
});

test("goal details list only contributors and Back returns from all-time search, including after the last correction", () => {
  let back;
  const progress = goals.goalProgress(
    goal,
    [{ entry, activity: completion }],
    "2026-03-01",
  );
  const screen = mount(
    "screens/ActivityScreen/Goals.tsx",
    "GoalDetails",
    {
      today: "2026-03-01",
      progress,
      hasUndated: true,
      entries: [entry],
      activities: [completion],
    },
    goalModules,
    {
      BackHandler: {
        addEventListener: (_, fn) => {
          back = fn;
          return { remove() {} };
        },
      },
    },
  );
  const list = screen.render().props;
  assert.equal(list.data.length, 0);
  assert.doesNotMatch(text(list.ListHeaderComponent), /missing|undated/i);
  assert.match(text(list.ListFooterComponent), /Find a missing completion/);
  nodes(list.ListFooterComponent)
    .find((node) => node.type === "Pressable")
    .props.onPress();
  assert.equal(screen.render({ hasUndated: false }).props.type, "Movie");
  assert.equal(back(), true);
  assert.doesNotMatch(
    text(screen.render().props.ListFooterComponent),
    /Find a missing/,
  );
  assert.doesNotMatch(
    text(
      screen.render({ hasUndated: true, today: "2025-12-01" }).props
        .ListFooterComponent,
    ),
    /Find a missing/,
  );
  screen.unmount();
});

test("all-time finder searches the entire collection, groups repeats, sorts and preserves the query after editing", () => {
  const others = Array.from({ length: 78 }, (_, i) => ({
    ...entry,
    id: `movie-${i}`,
    title: `Film ${i}`,
    creator: "",
    alternateTitles: [],
  }));
  const entries = [...others, entry, { ...entry, id: "book", type: "Book" }];
  const activities = entries.map(({ id }) => ({
    ...completion,
    id,
    mediaId: id,
    createdAt: "2026-01-01T12:00:00.000Z",
  }));
  activities.push(completion);
  let selected;
  const screen = mount(
    "screens/ActivityScreen/Goals.tsx",
    "CompletionFinder",
    {
      entries,
      activities,
      type: "Movie",
      onAddFinishDate: (item) => {
        selected = item;
      },
    },
    goalModules,
  );
  const component = (name) =>
    nodes(screen.render()).find((node) => node.type === name).props;
  const list = () => component("FlatList");
  assert.equal(list().data.length, 79);
  assert.equal(list().data[0], entry);
  component("CompletionOrder").onChange("Title A–Z");
  assert.equal(list().data.at(-1), entry);
  component("CompletionOrder").onChange("Title Z–A");
  assert.equal(list().data[0], entry);
  for (const query of [
    "spider",
    "spiderman",
    "Spider Man",
    "Homem",
    " RAIMI ",
  ]) {
    component("LibrarySearch").onChange(query);
    assert.deepEqual(list().data, [entry]);
  }
  list().renderItem({ item: entry }).props.onPress();
  assert.equal(selected, entry);
  screen.render({
    activities: activities.map((a) =>
      a.mediaId === entry.id ? { ...a, endDate: "2005-01-02" } : a,
    ),
  });
  assert.equal(list().data.length, 0);
  assert.equal(component("LibrarySearch").value, " RAIMI ");
  assert.equal(component("CompletionOrder").value, "Title Z–A");
  nodes(list().ListEmptyComponent)
    .find((node) => node.props.label === "Clear search")
    .props.onPress();
  assert.equal(list().data.length, 78);
});

test("a direct correction targets the chosen past viewing and refreshes Library and goals without changing the revisit", async () => {
  const activities = [
    { ...completion, id: "ongoing", state: "Ongoing", current: true },
    { ...completion, id: "again", startDate: "2026-02-06" },
    completion,
  ];
  const app = await mountApp({
    entries: [entry],
    activityRepository: {
      list: async () => activities,
      save: async (edit) => {
        const record = activities.find((item) => item.id === edit.id);
        assert.equal(record.state, "Completed");
        return {
          activity: { ...record, ...edit },
          updatedAt: completion.createdAt,
        };
      },
    },
  });
  const component = (name) =>
    nodes(app.render()).find((node) => node.type === name)?.props;
  const shelf = () => component("LibraryScreen");
  shelf().setFinishFilter("Not recorded");
  shelf().setSearch("Spider");
  shelf().setCompletionSort("Title A–Z");
  shelf().onAddFinishDate(entry);
  const editor = history("FinishDateEditor", component("FinishDateEditor"));
  const choices = nodes(editor.render()).filter(
    (node) => node.type === "Pressable",
  );
  assert.equal(choices.length, 2);
  assert.match(text(choices[1]), /Viewing 1/);
  choices[1].props.onPress();
  const edit = editor.render().props;
  assert.equal(edit.record.id, "original");
  const form = history("ActivityEditor", edit);
  const field = (label) => fieldIn(form, label);
  assert.equal(form.render().props.title, "Add finish date");
  assert.match(text(form.render()), /Spider-Man.*Viewing 1.*Completed/);
  assert.equal(field("Start date").optional, true);
  assert.equal(field("Finish date").value, null);
  assert.equal(field("Save").disabled, true);
  assert.equal(field("Remove activity"), undefined);
  field("Finish date").onChange("2026-02-03");
  assert.equal(field("Save").disabled, false);
  field("Save").onPress();
  await new Promise(setImmediate);
  assert.equal(component("FinishDateEditor"), undefined);
  assert.equal(shelf().search, "Spider");
  assert.equal(shelf().completionSort, "Title A–Z");
  assert.deepEqual(shelf().entries, [entry]);
  shelf().onAddFinishDate(entry);
  const updated = component("FinishDateEditor").activities;
  const single = history(
    "FinishDateEditor",
    component("FinishDateEditor"),
  ).render().props;
  assert.equal(single.record.id, "again");
  assert.equal(
    goals.goalProgress(goal, goals.completions([entry], updated), "2026-03-01")
      .count,
    1,
  );
  await single.onActivity({
    id: single.record.id,
    mediaId: entry.id,
    startDate: single.record.startDate,
    endDate: "2026-02-07",
  });
  single.close();
  assert.deepEqual(shelf().entries, []);
  assert.equal(shelf().finishFilter, "Not recorded");
  assert.equal(shelf().search, "Spider");
  shelf().setFinishFilter("Recorded");
  assert.deepEqual(shelf().entries, [entry]);
  app.unmount();
});

test("edit activity shows the selected title, validates dates and keeps removal behind confirmation", async () => {
  const removed = [];
  let buttons;
  const record = {
    ...completion,
    startDate: "2026-02-01",
    endDate: "2026-02-03",
  };
  const form = history(
    "ActivityEditor",
    {
      entry: { ...entry, coverUri: "https://example.org/poster.jpg" },
      record,
      label: "Viewing 1",
      onActivity: async (...args) => removed.push(args),
      close: () => {},
    },
    {
      Alert: {
        alert: (_, __, options) => {
          buttons = options;
        },
      },
    },
  );
  const field = (label) => fieldIn(form, label);
  assert.equal(form.render().props.title, "Edit activity");
  assert.ok(nodes(form.render()).some((node) => node.type === "Cover"));
  assert.match(text(form.render()), /Spider-Man.*Viewing 1.*Completed/);
  field("Finish date").onChange("2026-01-30");
  assert.equal(field("Save").disabled, true);
  assert.match(text(form.render()), /on or after/);
  field("Finish date").onClear();
  assert.equal(field("Save").disabled, false);
  assert.match(text(form.render()), /removes this completion from goals/);
  field("Remove activity").onPress();
  assert.equal(removed.length, 0);
  buttons.find((button) => button.style === "destructive").onPress();
  await new Promise(setImmediate);
  assert.deepEqual(removed, [[record, true]]);
});

test("finish shortcuts leave unknown dates alone and disable days before the start", () => {
  const today = model.todayCalendarDate();
  const changes = [];
  const screen = history("FinishShortcuts", {
    value: null,
    start: today,
    disabled: false,
    onChange: (value) => changes.push(value),
  });
  const options = (props) =>
    nodes(screen.render(props)).filter((node) => node.type === "Pressable");
  const [now, previous] = options();
  assert.equal(now.props.accessibilityState.selected, false);
  assert.equal(previous.props.disabled, true);
  assert.deepEqual(changes, []);
  now.props.onPress();
  assert.deepEqual(changes, [today]);
  assert.equal(
    options({ value: today })[0].props.accessibilityState.selected,
    true,
  );
  assert.ok(
    options({ disabled: true }).every((option) => option.props.disabled),
  );
});

test("the editor keeps its footer outside the scroll area and blocks close during writes", () => {
  let closed = 0;
  const sheet = mount(
    "components/ActivityControls/ActivityControls.tsx",
    "ActivitySheet",
    {
      title: "Edit activity",
      busy: true,
      onClose: () => {
        closed++;
      },
      footer: { type: "Footer", props: {} },
    },
    {
      "../../model": model,
      "../Icon": icons,
      "@react-native-community/datetimepicker": {},
    },
  );
  const tree = sheet.render();
  const scroll = nodes(tree).find((node) => node.type === "ScrollView");
  assert.ok(nodes(tree).some((node) => node.type === "Footer"));
  assert.ok(!nodes(scroll).some((node) => node.type === "Footer"));
  assert.equal(fieldIn(sheet, "Close activity editor").disabled, true);
  tree.props.onRequestClose();
  assert.equal(closed, 0);
  sheet.render({ busy: false });
  fieldIn(sheet, "Close activity editor").onPress();
  assert.equal(closed, 1);
});
