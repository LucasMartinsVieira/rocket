const assert = require("node:assert/strict");
const { test } = require("node:test");
const { load } = require("./helpers/catalog-module.cjs");
const { mount, nodes, text } = require("./helpers/native-ui.cjs");
const { mountApp } = require("./helpers/app.cjs");
const model = load("model.ts");
const activity = load("activity.ts", { "./model": model });
const goals = load("goals.ts", { "./activity": activity, "./model": model });
const book = {
  ...model.emptyDraft(),
  id: "book",
  type: "Book",
  title: "Title",
};
const quarter = {
  id: "quarter",
  mediaType: "Book",
  period: "Quarter",
  target: 2,
  includeRepeats: true,
  startDate: "2024-01-01",
  endDate: "2024-03-31",
};

test("calendar periods cover leap days, calendar quarters and year boundaries", () => {
  for (const [period, day, offset, startDate, endDate] of [
    ["Quarter", "2024-02-29", 0, "2024-01-01", "2024-03-31"],
    ["Quarter", "2023-12-31", 1, "2024-01-01", "2024-03-31"],
    ["Quarter", "2024-01-01", -1, "2023-10-01", "2023-12-31"],
    ["Quarter", "2024-04-01", 0, "2024-04-01", "2024-06-30"],
    ["Month", "2024-03-01", -1, "2024-02-01", "2024-02-29"],
    ["Year", "2024-07-31", 0, "2024-01-01", "2024-12-31"],
  ]) {
    assert.deepEqual(
      { ...goals.periodRange(period, day, offset) },
      { startDate, endDate },
    );
    assert.equal(
      goals.validGoal({ ...quarter, period, startDate, endDate }),
      true,
    );
  }
  assert.equal(goals.daysBetween("2024-03-09", "2024-03-11"), 2);
  for (const mediaType of model.MEDIA_TYPES)
    assert.ok(goals.validGoal({ ...quarter, mediaType }));
});

test("overlapping periods, undated, future and non-completions, and history by ending year", () => {
  const records = goals.completions(
    [book, { ...book, id: "movie", type: "Movie" }],
    [
      "2023-12-31",
      "2024-01-01",
      "2024-02-29",
      "2024-03-31",
      "2024-04-01",
      null,
      "2024-01-03",
      "2024-01-04",
    ].map((endDate, i) => ({
      id: String(i),
      mediaId: i === 6 ? "movie" : "book",
      endDate,
      state: i === 7 ? "Abandoned" : "Completed",
      createdAt: "2024-01-01",
    })),
  );
  assert.equal(
    goals.goalProgress(quarter, records, "2024-02-29").items.length,
    2,
  );
  const exceeded = goals.goalProgress(quarter, records, "2024-04-01");
  assert.ok(exceeded.achieved);
  assert.equal(exceeded.items.length, 3);
  const month = {
    ...quarter,
    id: "month",
    period: "Month",
    target: 3,
    ...goals.periodRange("Month", "2024-02-10"),
  };
  const year = {
    ...quarter,
    id: "year",
    period: "Year",
    target: 4,
    ...goals.periodRange("Year", "2024-01-01"),
  };
  const grouped = goals.groupGoals(
    [
      quarter,
      year,
      month,
      { ...month, startDate: "2024-03-01", endDate: "2024-03-31" },
    ],
    records,
    "2024-02-29",
  );
  assert.deepEqual(
    Array.from(grouped.active, (item) => item.goal.id),
    ["month", "year", "quarter"],
  );
  assert.equal(grouped.upcoming.length, 1);
  const history = goals.groupGoals(
    [
      quarter,
      {
        ...quarter,
        endDate: "2023-12-31",
        startDate: "2022-01-01",
        period: "Custom",
      },
    ],
    records,
    "2025-01-01",
  ).history;
  assert.deepEqual(Array.from(history.keys()), ["2024", "2023"]);
});

test("date preferences default to Ask me and Quarter and survive a fresh load", async () => {
  const values = new Map();
  const open = () =>
    load("repositories/activityPreferences.ts", {
      "../activity": activity,
      "../model": model,
      "expo-sqlite/kv-store": {
        __esModule: true,
        default: {
          getItem: (key) => values.get(key),
          setItem: (key, value) => values.set(key, value),
        },
      },
    }).activityPreferences;
  assert.deepEqual(
    { ...(await open().load()) },
    { dates: "Ask me", period: "Quarter" },
  );
  await open().saveDates("Don’t ask");
  await open().savePeriod("Month");
  assert.deepEqual(
    { ...(await open().load()) },
    { dates: "Don’t ask", period: "Month" },
  );
});

test("goal overviews retain exact counts without collecting detail records", () => {
  const records = goals.completions(
    [book, ...[2, 3, 4].map((id) => ({ ...book, id }))],
    [book.id, 2, 3, 4, book.id].map((mediaId, index) => ({
      mediaId,
      id: String(index),
      state: "Completed",
      endDate: `2024-02-0${index + 1}`,
    })),
  );
  for (const [includeRepeats, count] of [
    [true, 5],
    [false, 4],
  ]) {
    const goal = { ...quarter, target: 5, includeRepeats };
    const today = "2024-02-29";
    const summary = goals.groupGoals([goal], records, today).active[0];
    const detail = goals.goalProgress(goal, records, today);
    assert.equal(summary.count, count);
    assert.equal(summary.achieved, includeRepeats);
    assert.equal(detail.items.length, count);
    assert.equal(summary.items.length, 0);
  }
});

const overviewModules = {
  "./GoalMediaOptions": { GoalMediaOptions: "GoalMediaOptions" },
  "../../model": model,
  "../../goals": goals,
  "../../components/ActivityControls": {
    useActivityStyles: () => ({}),
    Action: "Action",
    ActivitySheet: "ActivitySheet",
  },
  "../../components/Icon": { Icon: "Icon", MEDIA_TYPE_ICONS: {} },
};

function mediaOption(tree, label, dimensions) {
  const grid = nodes(tree).find((node) => node.type === "GoalMediaOptions");
  if (!grid) return;
  const choices = mount(
    "screens/ActivityScreen/GoalMediaOptions.tsx",
    "GoalMediaOptions",
    grid.props,
    overviewModules,
    dimensions ? { useWindowDimensions: () => dimensions } : {},
  );
  return nodes(choices.render()).find(
    (node) => node.props.accessibilityLabel === label,
  )?.props;
}

function mountOverview(
  groups,
  props = {},
  dimensions = { width: 400, fontScale: 1 },
) {
  const screen = mount(
    "screens/ActivityScreen/GoalOverview.tsx",
    "GoalOverview",
    {
      groups,
      today: "2024-02-15",
      past: false,
      onPastChange: (past) => screen.render({ past }),
      ...props,
    },
    overviewModules,
    { SectionList: "SectionList", useWindowDimensions: () => dimensions },
  );
  const field = (name) => {
    const tree = screen.render();
    if (Object.values(goals.mediaLabels).includes(name))
      return mediaOption(tree, name, dimensions);
    const sheet = nodes(tree).find((node) => node.type === "ActivitySheet");
    return nodes([tree, sheet?.props.headerAction, sheet?.props.footer]).find(
      (node) =>
        node.type === name ||
        (node.type === "Action" && node.props.label === name) ||
        (node.type === "Pressable" &&
          (text(node) === name || node.props.accessibilityLabel === name)),
    )?.props;
  };
  const list = () => field("SectionList");
  const section = (key) => list().sections.find((item) => item.key === key);
  const header = (key) =>
    list().renderSectionHeader({ section: section(key) }).props;
  return { screen, field, list, section, header };
}

test("18 concurrent goals can be narrowed by period and media while retaining section choices", () => {
  const today = "2024-02-15";
  const targets = model.MEDIA_TYPES.flatMap((mediaType) =>
    ["Year", "Quarter", "Month"].map((period) => ({
      ...quarter,
      id: `${mediaType}-${period}`,
      mediaType,
      period,
      target: period === "Month" ? 1 : 2,
      ...goals.periodRange(period, today),
    })),
  );
  targets.push({
    ...quarter,
    id: "next",
    ...goals.periodRange("Quarter", today, 1),
  });
  const records = model.MEDIA_TYPES.map((type) => ({
    entry: { ...book, type, id: type },
    activity: { id: type, endDate: today },
  }));
  const { field, header, list, section } = mountOverview(
    goals.groupGoals(targets, records, today),
  );
  assert.equal(field("Active (18)").accessibilityState.selected, true);
  assert.deepEqual(
    Array.from(list().sections, ({ key, count, data }) => [
      key,
      count,
      data.length,
    ]),
    [
      ["In progress", 12, 12],
      ["Achieved", 6, 0],
      ["Upcoming", 1, 0],
    ],
  );
  assert.equal(section("In progress").data[0].goal.period, "Quarter");
  assert.equal(section("In progress").data.at(-1).goal.period, "Year");
  assert.equal(header("Upcoming").accessibilityState.expanded, false);
  header("Upcoming").onPress();
  assert.equal(section("Upcoming").data[0].goal.id, "next");
  header("Achieved").onPress();
  assert.equal(field("ActivitySheet"), undefined);
  assert.equal(field("Books"), undefined);
  field("Filter goals").onPress();
  assert.equal(field("ActivitySheet").subtitle, "19 matching goals");
  assert.equal(field("ActivitySheet").footer, undefined);
  assert.equal(field("Clear all"), undefined);
  field("Books").onPress();
  assert.equal(field("ActivitySheet").subtitle, "4 matching goals");
  assert.equal(field("ActivitySheet").headerAction.props.label, "Clear all");
  assert.equal(field("Books").accessibilityState.checked, true);
  assert.equal(
    nodes(field("Books").children).some((n) => n.props.name === "check"),
    true,
  );
  assert.equal(field("Active (3)").accessibilityState.selected, true);
  assert.equal(section("Achieved").data[0].goal.id, "Book-Month");
  for (const name of [
    "All periods",
    "Monthly",
    "Quarterly",
    "Yearly",
    "Custom",
  ])
    assert.equal(field(name).accessibilityRole, "radio");
  field("Quarterly").onPress();
  assert.equal(field("ActivitySheet").subtitle, "2 matching goals");
  assert.equal(
    nodes(field("Quarterly").children).some((n) => n.props.name === "check"),
    true,
  );
  assert.equal(section("In progress").data[0].goal.id, "Book-Quarter");
  field("ActivitySheet").onClose();
  assert.equal(field("ActivitySheet"), undefined);
  assert.equal(
    field("Filter goals").accessibilityValue.text,
    "Books · Quarterly",
  );
  assert.equal(field("Active (1)").accessibilityState.selected, true);
  assert.equal(section("In progress").data[0].goal.id, "Book-Quarter");
  assert.equal(section("Achieved"), undefined);
  assert.equal(section("Upcoming").open, true);
  header("In progress").onPress();
  assert.equal(section("In progress").data.length, 0);
  field("Filter goals").onPress();
  assert.equal(field("Books").accessibilityState.checked, true);
  assert.equal(field("Quarterly").accessibilityState.checked, true);
  field("Books").onPress();
  assert.equal(field("All media").accessibilityState.checked, true);
  assert.equal(field("Quarterly").accessibilityState.checked, true);
  assert.equal(field("ActivitySheet").subtitle, "7 matching goals");
  field("Books").onPress();
  field("Quarterly").onPress();
  assert.equal(field("Books").accessibilityState.checked, true);
  assert.equal(field("All periods").accessibilityState.checked, true);
  assert.equal(field("ActivitySheet").subtitle, "4 matching goals");
  field("Quarterly").onPress();
  field("Clear all").onPress();
  assert.equal(field("Clear all"), undefined);
  assert.equal(field("ActivitySheet").subtitle, "19 matching goals");
  assert.equal(field("All periods").accessibilityState.checked, true);
  assert.equal(field("All media").accessibilityState.checked, true);
  field("ActivitySheet").onClose();
  assert.equal(
    field("Filter goals").accessibilityValue.text,
    "All media and periods",
  );
  field("Filter goals").onPress();
  field("Custom").onPress();
  assert.equal(field("ActivitySheet").subtitle, "No matching goals");
  assert.equal(list().sections.length, 0);
  field("ActivitySheet").onClose();
  assert.match(text(list().ListEmptyComponent), /No goals match/);
  nodes(list().ListEmptyComponent)
    .find((n) => n.props.label === "Clear filters")
    .props.onPress();
  assert.equal(
    field("Filter goals").accessibilityValue.text,
    "All media and periods",
  );
  assert.equal(section("In progress").open, false);
  assert.equal(section("Achieved").data.length, 6);
});

test("Back, backdrop and close keep live goal filters without a footer", () => {
  const { field } = mountOverview(
    goals.groupGoals([quarter], [], "2024-02-15"),
  );
  for (const [period, dismiss] of [
    ["Monthly", (tree) => tree.props.onRequestClose()],
    [
      "Quarterly",
      (tree) =>
        nodes(tree)
          .find((n) => n.props.accessible === false)
          .props.onPress(),
    ],
    [
      "Yearly",
      (tree) =>
        nodes(tree)
          .find((n) => n.props.accessibilityLabel === "Close goal filters")
          .props.onPress(),
    ],
  ]) {
    field("Filter goals").onPress();
    field(period).onPress();
    const sheet = mount(
      "components/ActivityControls/ActivityControls.tsx",
      "ActivitySheet",
      field("ActivitySheet"),
      {
        "../../model": model,
        "../Icon": { Icon: "Icon" },
        "@react-native-community/datetimepicker": {},
      },
    ).render();
    assert.deepEqual(
      nodes(sheet)
        .filter((n) => n.type === "Action")
        .map((n) => n.props.label),
      ["Clear all"],
    );
    assert.doesNotMatch(text(sheet), /Apply filters|Reset|Cancel/);
    dismiss(sheet);
    assert.equal(field("ActivitySheet"), undefined);
    assert.equal(field("Filter goals").accessibilityValue.text, period);
  }
});

test("quarterly filter labels keep every media name in a single line on narrow phones", () => {
  for (const dimensions of [
    { width: 320, fontScale: 1 },
    { width: 360, fontScale: 1 },
    { width: 390, fontScale: 1.2 },
  ]) {
    const { field } = mountOverview(
      goals.groupGoals([], [], "2024-02-15"),
      {},
      dimensions,
    );
    for (const type of model.MEDIA_TYPES) {
      const media = goals.mediaLabels[type];
      field("Filter goals").onPress();
      field(media).onPress();
      if (!field("Quarterly").accessibilityState.checked)
        field("Quarterly").onPress();
      field("ActivitySheet").onClose();
      const filter = field("Filter goals");
      const label = nodes(filter.children).find((node) => node.type === "Text");
      assert.equal(text(label), `${media} · Quarterly`);
      assert.equal(filter.accessibilityValue.text, text(label));
      assert.equal(label.props.numberOfLines, 1);
      assert.equal(label.props.adjustsFontSizeToFit, true);
    }
  }
});

test("history expands the newest matching year, remembers toggles and keeps custom dates", () => {
  const older = {
    ...quarter,
    id: "custom",
    period: "Custom",
    startDate: "2021-12-30",
    endDate: "2022-02-02",
  };
  const recent = {
    ...quarter,
    mediaType: "Movie",
    ...goals.periodRange("Quarter", "2023-10-01"),
  };
  const { field, section, header, list } = mountOverview(
    goals.groupGoals([older, recent], [], "2024-02-15"),
  );
  assert.match(text(list().ListEmptyComponent), /No active goals/);
  field("History").onPress();
  assert.equal(section("2023").open, true);
  assert.equal(section("2022").open, false);
  field("Filter goals").onPress();
  assert.equal(field("ActivitySheet").subtitle, "2 matching goals");
  field("Books").onPress();
  assert.equal(field("ActivitySheet").subtitle, "1 matching goal");
  field("All media").onPress();
  assert.equal(field("ActivitySheet").subtitle, "2 matching goals");
  field("Books").onPress();
  field("Yearly").onPress();
  field("All periods").onPress();
  assert.equal(field("Books").accessibilityState.checked, true);
  assert.equal(field("ActivitySheet").subtitle, "1 matching goal");
  field("Custom").onPress();
  field("ActivitySheet").onClose();
  assert.equal(section("2023"), undefined);
  assert.equal(section("2022").open, true);
  const props = list().renderItem({ item: section("2022").data[0] }).props;
  let selected;
  const row = mount(
    "screens/ActivityScreen/GoalOverview.tsx",
    "GoalRow",
    {
      ...props,
      onSelect: (id) => {
        selected = id;
      },
    },
    overviewModules,
  ).render();
  assert.ok(text(row).includes(model.formatCalendarDate(older.startDate)));
  assert.ok(text(row).includes(model.formatCalendarDate(older.endDate)));
  assert.match(row.props.accessibilityLabel, /0 of 2, Not achieved/);
  row.props.onPress();
  assert.equal(selected, "custom");
  header("2022").onPress();
  field("Active (0)").onPress();
  field("History").onPress();
  assert.equal(section("2022").open, false);
});

test("compact rows announce progress and deadlines without rendering cover previews", () => {
  const row = mount(
    "screens/ActivityScreen/GoalOverview.tsx",
    "GoalRow",
    {
      today: "2024-03-30",
      item: { goal: quarter, count: 1, achieved: false },
    },
    overviewModules,
  );
  assert.match(
    row.render().props.accessibilityLabel,
    /Read 2 books, Q1 2024, 1 of 2, 1 day left/,
  );
  assert.match(text(row.render()), /Books/);
  assert.doesNotMatch(text(row.render()), /Read 2 books/);
  assert.match(text(row.render({ today: "2024-03-31" })), /Ends today/);
  assert.match(text(row.render({ today: "2023-12-31" })), /Starts tomorrow/);
  const achieved = row.render({
    today: "2024-03-31",
    item: { goal: quarter, count: 3, achieved: true },
  });
  assert.match(achieved.props.accessibilityLabel, /3 of 2, Achieved/);
  assert.equal(
    nodes(achieved).some(
      (n) => n.type === "Cover" || n.type?.name === "Thumbnail",
    ),
    false,
  );
  assert.equal(goals.goalPercent(3, 2), 100);
  assert.equal(goals.goalPercent(999, 1000), 99);
});

test("opening goal details leaves the overview mounted and hides it from touch and accessibility until Back", (t) => {
  const screen = mount(
    "screens/ActivityScreen/Goals.tsx",
    "Goals",
    {
      entries: [book],
      activities: [],
      goals: [quarter],
      period: "Year",
      onEditing() {},
    },
    {
      ...overviewModules,
      "../../components/LibraryControls": {},
      "../../model": { ...model, todayCalendarDate: () => "2024-02-15" },
      "../../activity": activity,
      "../../library": {},
      "../../components/MediaUI": {},
      "./GoalEditor": { GoalEditor: "GoalEditor" },
      "./GoalOverview": { GoalOverview: "GoalOverview" },
    },
    { AppState: { addEventListener: () => ({ remove() {} }) } },
  );
  t.after(() => screen.unmount());
  const overview = () =>
    nodes(screen.render()).find((node) => node.type === "GoalOverview").props;
  const layer = () =>
    nodes(screen.render()).find((node) => node.props.pointerEvents).props;
  assert.equal(layer().pointerEvents, "auto");
  overview().onSelect(quarter.id);
  assert.ok(overview());
  assert.equal(layer().importantForAccessibility, "no-hide-descendants");
  assert.equal(layer().pointerEvents, "none");
  nodes(screen.render())
    .find((n) => n.type?.name === "GoalDetails")
    .props.onBack();
  assert.equal(layer().accessibilityElementsHidden, false);
  assert.equal(layer().pointerEvents, "auto");
  overview().onCreate();
  assert.equal(
    nodes(screen.render()).find((n) => n.type === "GoalEditor").props.period,
    "Year",
  );
});

test("ask, skip, automatic dates, resuming and explicit correction vs revisit", async () => {
  const ask = (previous, status, preference = "Ask me", values = {}) => {
    const prompts = [];
    const result = activity.prepareActivity(
      previous,
      { ...book, status, ...values },
      preference,
      (p) => {
        prompts.push(p.kind);
        p.resolve(
          p.kind === "correct"
            ? { status: "Revisiting", startDate: null, endDate: null }
            : p.entry,
        );
      },
      { canReopen: previous === "Completed" },
    );
    return result.then((change) => ({ change, prompts }));
  };
  assert.deepEqual((await ask("Planned", "In Progress")).prompts, ["start"]);
  assert.deepEqual((await ask("Planned", "Completed")).prompts, ["finish"]);
  assert.deepEqual((await ask("Paused", "Revisiting")).prompts, []);
  assert.deepEqual((await ask("Completed", "In Progress")).prompts, [
    "correct",
    "start",
  ]);
  assert.equal(
    (await ask("Completed", "In Progress", "Don’t ask")).change.status,
    "Revisiting",
  );
  assert.equal(
    (await ask("In Progress", "Completed", "Don’t ask")).change.endDate,
    null,
  );
  assert.equal(
    (await ask("Planned", "In Progress", "Use today’s date")).change.startDate,
    model.todayCalendarDate(),
  );
  assert.equal(
    (
      await ask("In Progress", "Completed", "Use today’s date", {
        endDate: "2022-01-03",
      })
    ).change.endDate,
    "2022-01-03",
  );
  assert.equal(
    await activity.prepareActivity(
      "Planned",
      { ...book, status: "Completed" },
      "Ask me",
      (p) => p.resolve(null),
      { canReopen: false },
    ),
    null,
  );
});

const uiModules = {
  "./GoalMediaOptions": { GoalMediaOptions: "GoalMediaOptions" },
  "../../activity": activity,
  "../../goals": goals,
  "../../model": model,
  "../../components/ActivityControls": {
    Action: "Action",
    DateField: "DateField",
    useActivityStyles: () => ({}),
    useActivityWrite: () => ({ run: (task) => task() }),
  },
  "../../components/Icon": { Icon: "Icon", MEDIA_TYPE_ICONS: {} },
  "../../components/MediaUI": { Cover: "Cover" },
};

test("Activity dates labels each choice and marks only the saved preference", () => {
  const changes = [];
  const screen = mount(
    "screens/ActivityScreen/ActivityDates.tsx",
    "ActivityDates",
    { preference: "Ask me", onChange: (value) => changes.push(value) },
    uiModules,
  );
  const options = (props) =>
    nodes(screen.render(props)).filter(
      (node) => node.props.accessibilityRole === "radio",
    );
  const initial = options();
  assert.deepEqual(
    initial.map((item) => item.props.accessibilityLabel),
    ["Ask me", "Use today’s date", "Don’t ask"],
  );
  initial[1].props.onPress();
  assert.deepEqual(changes, ["Use today’s date"]);
  assert.equal(options()[0].props.accessibilityState.checked, true);
  const saved = options({ preference: changes[0] });
  for (const [index, item] of saved.entries()) {
    assert.equal(item.props.accessibilityState.checked, index === 1);
    assert.equal(
      nodes(item).some((node) => node.props.name === "check"),
      index === 1,
    );
  }
});

test("goal editor navigates to next quarter, previews actual dates, rejects zero and saves repeat choice", () => {
  let saved;
  const screen = mount(
    "screens/ActivityScreen/GoalEditor.tsx",
    "GoalEditor",
    {
      today: "2024-11-05",
      period: "Quarter",
      records: [],
      onSave: (draft) => {
        saved = draft;
      },
    },
    uiModules,
    { Platform: { OS: "android" } },
  );
  const field = (label) =>
    nodes(screen.render()).find(
      (node) =>
        node.props.label === label || node.props.accessibilityLabel === label,
    ).props;
  assert.equal(field("Quarter").accessibilityState.checked, true);
  assert.equal(
    mediaOption(screen.render(), "Books").accessibilityState.checked,
    true,
  );
  field("Increase target").onPress();
  assert.equal(field("Target").value, "1");
  assert.equal(field("Decrease target").disabled, true);
  field("Increase target").onPress();
  field("Decrease target").onPress();
  assert.equal(field("Target").value, "1");
  field("Target").onChangeText("0");
  assert.equal(field("Save").disabled, true);
  field("Target").onChangeText("10");
  field("Next quarter").onPress();
  assert.match(text(screen.render()), /Q1 2025/);
  assert.equal(field("Quarter").accessibilityState.checked, true);
  field("This quarter").onPress();
  assert.match(text(screen.render()), /Q4 2024/);
  field("Next quarter").onPress();
  nodes(screen.render())
    .find((node) => node.props.accessibilityRole === "switch")
    .props.onPress();
  field("Save").onPress();
  assert.deepEqual(
    { ...saved },
    {
      ...quarter,
      id: undefined,
      target: 10,
      startDate: "2025-01-01",
      endDate: "2025-03-31",
      includeRepeats: false,
    },
  );
  field("Custom").onPress();
  field("Start date").onChange("2025-04-01");
  assert.equal(field("Save").disabled, true);
});

test("editing a goal keeps its dates and ID and previews covers from qualifying completions", () => {
  let saved;
  const screen = mount(
    "screens/ActivityScreen/GoalEditor.tsx",
    "GoalEditor",
    {
      today: "2025-11-05",
      period: "Year",
      goal: quarter,
      records: [
        {
          entry: { ...book, coverUri: "https://example.org/cover.jpg" },
          activity: { id: "one", endDate: "2024-02-05" },
        },
      ],
      onSave: (draft) => {
        saved = draft;
      },
    },
    uiModules,
    {
      Platform: { OS: "android" },
      useWindowDimensions: () => ({ width: 320, fontScale: 1.5 }),
    },
  );
  const field = (label) =>
    nodes(screen.render()).find(
      (node) =>
        node.props.label === label || node.props.accessibilityLabel === label,
    ).props;
  assert.match(text(screen.render()), /Edit goal.*Q1 2024.*Read 2 books/);
  assert.ok(nodes(screen.render()).some((node) => node.type === "Cover"));
  mediaOption(screen.render(), "Games").onPress();
  assert.match(text(screen.render()), /Finish 2 games/);
  assert.ok(!nodes(screen.render()).some((node) => node.type === "Cover"));
  assert.equal(field("Include replays").accessibilityState.checked, true);
  field("Save").onPress();
  assert.deepEqual({ ...saved }, { ...quarter, mediaType: "Game" });
});

test("a title's timeline shows three recent records, expands, and opens the requested activity", () => {
  const screen = mount(
    "components/ActivityHistory/ActivityHistory.tsx",
    "ActivityHistory",
    {
      entry: book,
      onHistoryEditing: () => {},
      activities: [1, 2, 3, 4].map((index) => ({
        id: String(index),
        mediaId: book.id,
        state: "Completed",
        createdAt: `2024-03-0${index}T12:00:00.000Z`,
        endDate: index === 4 ? null : `2024-03-0${index}`,
      })),
    },
    {
      "../../activity": activity,
      "../../goals": goals,
      "../../model": model,
      "../ActivityControls": uiModules["../../components/ActivityControls"],
      "../MediaUI": { Cover: "Cover" },
      "../Icon": { Icon: "Icon" },
    },
  );
  const records = () =>
    nodes(screen.render()).filter(
      (node) => node.props.accessibilityHint === "Edit activity dates",
    );
  assert.equal(records().length, 3);
  records()[0].props.onPress();
  assert.equal(
    nodes(screen.render()).find((node) => node.props.record).props.label,
    "Read 4",
  );
  assert.equal(
    nodes(screen.render()).find((node) => node.props.record).props.record.id,
    "4",
  );
  nodes(screen.render())
    .find((node) => node.props.accessibilityState?.expanded === false)
    .props.onPress();
  assert.equal(records().length, 4);
  records()[3].props.onPress();
  assert.equal(
    nodes(screen.render()).find((node) => node.props.record).props.record.id,
    "1",
  );
});

test("a draft can add, correct and remove past reads and keep them through a revisit and retry", async (t) => {
  const writes = [];
  const app = await mountApp({
    entryRepository: {
      list: async () => [],
      save: async (draft) => {
        writes.push(draft);
        if (writes.length === 1) throw new Error("Write failed");
        return "new";
      },
    },
    activityPreferences: {
      load: async () => ({ dates: "Use today’s date", period: "Quarter" }),
    },
  });
  t.after(() => app.unmount());
  const add = () =>
    nodes(app.render())
      .find((item) => item.props.accessibilityLabel === "Add title")
      .props.onPress();
  const form = () =>
    nodes(app.render()).find((item) => item.type === "EntryFormModal").props;
  const history = mount(
    "components/ActivityHistory/ActivityHistory.tsx",
    "DraftActivityHistory",
    {},
    {
      "../../activity": activity,
      "../../goals": goals,
      "../../model": model,
      "../ActivityControls": uiModules["../../components/ActivityControls"],
      "../MediaUI": { Cover: "Cover" },
      "../Icon": { Icon: "Icon" },
    },
  );
  const timeline = () => history.render(form()).props;
  add();
  form().onChangeType("Book");
  form().setValue("title", "Three reads");
  assert.equal(timeline().activities.length, 0);
  form().setValue("status", "Completed");
  const current = timeline().activities[0];
  assert.equal(current.current, true);
  await timeline().onActivity({ ...current, endDate: "2024-05-01" });
  await timeline().onActivity({ startDate: null, endDate: "2020-04-01" });
  await timeline().onActivity({ startDate: null, endDate: null });
  const earlier = timeline().activities.find(
    (item) => item.endDate === "2020-04-01",
  );
  await timeline().onActivity({ ...earlier, endDate: "2020-04-02" });
  await timeline().onActivity({ startDate: null, endDate: "2019-01-01" });
  await timeline().onActivity(
    timeline().activities.find((item) => item.endDate === "2019-01-01"),
    true,
  );
  assert.equal(timeline().activities.length, 3);
  form().setValue("status", "Revisiting");
  const [revisit, ...past] = timeline().activities;
  assert.equal(revisit.state, "Ongoing");
  assert.equal(revisit.endDate, null);
  assert.deepEqual(
    past.map((item) => item.endDate),
    [null, "2024-05-01", "2020-04-02"],
  );
  await timeline().onActivity(revisit);
  assert.equal(writes.length, 0);
  form().onSave();
  await new Promise(setImmediate);
  assert.match(form().formError, /try again/);
  assert.equal(timeline().activities.length, 4);
  form().onSave();
  await new Promise(setImmediate);
  assert.equal(writes[1].pastCompletions.length, 3);
  assert.equal(writes[1].startDate, null);
  assert.equal(form().visible, false);
  add();
  assert.equal(timeline().activities.length, 0);
  await timeline().onActivity({ startDate: null, endDate: null });
  form().onClose();
  add();
  assert.equal(timeline().activities.length, 0);
});

test("Activity replaces the calendar shortcut, opens goals, and cancelling date questions leaves the title untouched", async () => {
  const writes = [];
  const app = await mountApp({
    entries: [book],
    entryRepository: {
      list: async () => [book],
      setStatus: async (...args) => {
        writes.push(args);
      },
    },
  });
  const screen = (type) =>
    nodes(app.render()).find((node) => node.type === type)?.props;
  assert.ok(
    !nodes(app.render()).some(
      (node) => node.props.accessibilityLabel === "Open calendar",
    ),
  );
  nodes(app.render())
    .find((node) => node.props.label === "ACTIVITY")
    .props.onPress();
  screen("CalendarScreen")
    .renderTabs(() => {})
    .props.onChange("Goals");
  assert.equal(screen("Goals").period, "Quarter");
  screen("Goals").onOpen(book);
  assert.equal(screen("EntryDetails").backLabel, "Back to goal");
  screen("EntryDetails").onChangeStatus("Completed");
  assert.equal(screen("DateQuestion").prompt.kind, "finish");
  screen("DateQuestion").onAnswer(null);
  await new Promise(setImmediate);
  assert.equal(writes.length, 0);
  screen("EntryDetails").onChangeStatus("In Progress");
  screen("DateQuestion").onAnswer({
    status: "In Progress",
    startDate: "2024-01-05",
    endDate: null,
  });
  await new Promise(setImmediate);
  assert.equal(writes.length, 1);
  assert.equal(writes[0][2].startDate, "2024-01-05");
  app.unmount();
});

test("a freshly selected date preference applies to the editor, and a revisit starts with independent dates", async () => {
  const saved = [];
  const completed = {
    ...book,
    status: "Completed",
    startDate: "2023-03-01",
    endDate: "2023-03-19",
  };
  const app = await mountApp({
    entries: [completed],
    BackHandler: { addEventListener: () => ({ remove() {} }) },
    activityPreferences: {
      load: async () => ({ dates: "Ask me", period: "Month" }),
      saveDates: async (value) => saved.push(value),
    },
    entryRepository: {
      list: async () => [completed],
      save: async (draft) => {
        saved.push(draft);
        return draft.id;
      },
    },
  });
  const screen = (type) =>
    nodes(app.render()).find((node) => node.type === type)?.props;
  const press = (label) =>
    nodes(app.render())
      .find((node) => node.props.accessibilityLabel === label)
      .props.onPress();
  press("Settings");
  screen("SettingsScreen").onOpenActivityDates();
  await screen("ActivityDates").onChange("Use today’s date");
  press("Back to settings");
  press("Back to library");
  screen("LibraryScreen").onOpen(completed);
  screen("EntryDetails").onEdit(completed);
  screen("EntryFormModal").setValue("status", "Revisiting");
  const form = screen("EntryFormModal");
  assert.equal(form.draft.endDate, null);
  form.onSave();
  await new Promise(setImmediate);
  assert.equal(screen("DateQuestion"), undefined);
  assert.equal(saved[0], "Use today’s date");
  assert.equal(saved[1].startDate, model.todayCalendarDate());
  assert.equal(saved[1].endDate, null);
  assert.equal(completed.endDate, "2023-03-19");
  app.unmount();
});

test("editing a completed title without a current activity asks for a start date", async (t) => {
  const entry = { ...book, status: "Completed" };
  const app = await mountApp({ entries: [entry] });
  t.after(() => app.unmount());
  const screen = (type) =>
    nodes(app.render()).find((node) => node.type === type)?.props;
  screen("LibraryScreen").onOpen(entry);
  screen("EntryDetails").onEdit(entry);
  screen("EntryFormModal").setValue("status", "In Progress");
  screen("EntryFormModal").onSave();
  assert.equal(screen("DateQuestion").prompt.kind, "start");
  screen("DateQuestion").onAnswer(null);
  await new Promise(setImmediate);
  assert.equal(screen("EntryFormModal").visible, true);
});

test("a new visit uses manually entered dates even after draft status toggles", async () => {
  const completed = {
    ...book,
    status: "Completed",
    startDate: "2023-03-01",
    endDate: "2023-03-19",
  };
  let saved;
  const app = await mountApp({
    entries: [completed],
    activityRepository: {
      list: async () => activity.initialActivity(completed),
    },
    activityPreferences: {
      load: async () => ({ dates: "Use today’s date", period: "Quarter" }),
    },
    entryRepository: {
      list: async () => [completed],
      save: async (draft) => {
        saved = draft;
        return completed.id;
      },
    },
  });
  const screen = (type) =>
    nodes(app.render()).find((node) => node.type === type)?.props;
  screen("LibraryScreen").onOpen(completed);
  screen("EntryDetails").onEdit(completed);
  const form = () => screen("EntryFormModal");
  form().setValue("status", "In Progress");
  form().setValue("startDate", "2024-06-01");
  form().setValue("status", "Paused");
  assert.equal(form().draft.startDate, "2024-06-01");
  form().setValue("status", "In Progress");
  form().onSave();
  const question = screen("DateQuestion");
  assert.equal(question.prompt.kind, "correct");
  question.onAnswer({ status: "Revisiting", startDate: null, endDate: null });
  await new Promise(setImmediate);
  assert.equal(saved.status, "Revisiting");
  assert.equal(saved.startDate, "2024-06-01");
  assert.equal(saved.endDate, null);
  app.unmount();
});

test("retrying an entry save keeps confirmed dates and skips a second prompt", async () => {
  const entry = { ...book, status: "In Progress", startDate: "2024-06-01" };
  const writes = [];
  const app = await mountApp({
    entries: [entry],
    entryRepository: {
      list: async () => [entry],
      save: async (draft) => {
        writes.push(draft);
        if (writes.length === 1) throw new Error("Storage unavailable");
        return entry.id;
      },
    },
  });
  const screen = (type) =>
    nodes(app.render()).find((node) => node.type === type)?.props;
  screen("LibraryScreen").onOpen(entry);
  screen("EntryDetails").onEdit(entry);
  const form = () => screen("EntryFormModal");
  form().setValue("status", "Completed");
  form().onSave();
  screen("DateQuestion").onAnswer({
    status: "Completed",
    startDate: entry.startDate,
    endDate: "2024-06-04",
  });
  await new Promise(setImmediate);
  assert.equal(form().draft.endDate, "2024-06-04");
  assert.match(form().formError, /Could not save entry/);
  form().onSave();
  assert.equal(screen("DateQuestion"), undefined);
  await new Promise(setImmediate);
  assert.equal(writes.length, 2);
  assert.equal(writes[1].endDate, "2024-06-04");
  assert.equal(form().visible, false);
  app.unmount();
});

test("status writes block stale editor opens and update activity state before editing is enabled", async () => {
  const entry = {
    ...book,
    status: "Completed",
    startDate: "2024-06-01",
    endDate: "2024-06-04",
    updatedAt: "2024-06-04T12:00:00.000Z",
  };
  const other = { ...entry, id: "other" };
  let finish;
  const app = await mountApp({
    entries: [entry, other],
    activityPreferences: {
      load: async () => ({ dates: "Don’t ask", period: "Quarter" }),
    },
    entryRepository: {
      list: async () => [entry, other],
      setStatus: async (id, status, dates) => {
        assert.equal(id, entry.id);
        await new Promise((resolve) => {
          finish = resolve;
        });
        return {
          change: { ...dates, status },
          updatedAt: "2024-06-05T12:00:00.000Z",
          activities: [{ id: "new-visit", mediaId: entry.id }],
        };
      },
    },
  });
  const screen = (type) =>
    nodes(app.render()).find((node) => node.type === type)?.props;
  screen("LibraryScreen").onOpen(entry);
  screen("EntryDetails").onChangeStatus("Revisiting");
  await new Promise(setImmediate);
  const details = () => screen("EntryDetails");
  assert.equal(details().statusBusy, true);
  details().onEdit(details().detailEntry);
  assert.equal(screen("EntryFormModal").visible, false);
  screen("LibraryScreen").onShowActions(other);
  assert.equal(screen("ContextActionSheet").statusBusy, true);
  finish();
  await new Promise(setImmediate);
  assert.equal(details().statusBusy, false);
  assert.equal(details().activities[0].id, "new-visit");
  details().onEdit(details().detailEntry);
  assert.equal(screen("EntryFormModal").draft.status, "Revisiting");
  assert.equal(screen("EntryFormModal").draft.endDate, null);
  app.unmount();
});
