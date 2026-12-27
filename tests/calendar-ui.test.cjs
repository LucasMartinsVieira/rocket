const assert = require("node:assert/strict");
const { test } = require("node:test");
const { mountApp } = require("./helpers/app.cjs");
const { mount, nodes, text } = require("./helpers/native-ui.cjs");
const { load } = require("./helpers/catalog-module.cjs");
const model = load("model.ts");
const library = load("library.ts");

test("long title schedules preview the next plans or the last three past days", () => {
  const days = Array.from({ length: 10 }, (_, index) => ({
    day: `2026-01-${String(index + 1).padStart(2, "0")}`,
  }));
  assert.deepEqual(model.planPreview(days, "2026-01-05"), days.slice(4, 7));
  assert.deepEqual(model.planPreview(days, "2026-01-10"), days.slice(-1));
  assert.deepEqual(model.planPreview(days, "2026-01-11"), days.slice(-3));
  assert.deepEqual(
    model.planPreview(days.slice(0, 3), "2026-01-02"),
    days.slice(0, 3),
  );
});

function mountCalendar(
  props,
  BackHandler = { addEventListener: () => ({ remove() {} }) },
) {
  return mount(
    "screens/CalendarScreen/CalendarScreen.tsx",
    "CalendarScreen",
    props,
    {
      "../../components/CalendarGrid": { CalendarGrid: "CalendarGrid" },
      "../../components/Icon": { Icon: "Icon" },
      "../../components/MediaUI": { Cover: "Cover" },
      "../../components/PlanEditor": { PlanEditor: "PlanEditor" },
      "../../model": { ...model, todayCalendarDate: () => "2026-11-25" },
      "./PlanTitlePicker": { PlanTitlePicker: "PlanTitlePicker" },
    },
    { BackHandler },
  );
}

test("calendar navigation updates the agenda and agenda rows open their linked title", () => {
  const entry = { id: "book", type: "Book", title: "A book" };
  const plan = {
    id: "plan",
    mediaId: entry.id,
    day: "2026-12-19",
    label: "Read a chapter",
  };
  const opened = [];
  const screen = mountCalendar({
    entries: [entry],
    plans: [plan],
    onOpenEntry: (item) => opened.push(item),
    onBack: () => {},
  });
  const list = () =>
    nodes(screen.render()).find((node) => node.type === "FlatList").props;
  const grid = () =>
    nodes(list().ListHeaderComponent).find(
      (node) => node.type === "CalendarGrid",
    ).props;
  assert.equal(grid().selected, "2026-11-25");
  grid().onMonthChange("2026-12");
  assert.equal(grid().month, "2026-12");
  assert.equal(grid().planCounts.get("2026-12-19"), 1);
  grid().onSelect("2026-12-19");
  const agenda = list();
  assert.equal(agenda.data.length, 1);
  const row = agenda.renderItem({ item: agenda.data[0] });
  assert.match(text(row), /Read a chapter/);
  const [title, edit] = nodes(row).filter((node) => node.type === "Pressable");
  title.props.onPress();
  assert.deepEqual(opened, [entry]);
  edit.props.onPress();
  const editor = nodes(screen.render()).find(
    (node) => node.type === "PlanEditor",
  );
  assert.equal(editor.props.plan.id, plan.id);
  editor.props.onClose("2027-01-03");
  assert.equal(grid().selected, "2027-01-03");
  const today = nodes(screen.render()).find(
    (node) => node.type === "Pressable" && text(node) === "Today",
  );
  today.props.onPress();
  assert.equal(grid().selected, "2026-11-25");
  grid().onSelect("2026-11-27");
  const openPicker = () =>
    nodes(list().ListHeaderComponent)
      .find(
        (node) =>
          node.type === "Pressable" && text(node).trim() === "Plan a title",
      )
      .props.onPress();
  const picker = () =>
    nodes(screen.render()).find((node) => node.type === "PlanTitlePicker");
  openPicker();
  assert.equal(picker().props.day, "2026-11-27");
  picker().props.onPick(entry);
  const newEditor = () =>
    nodes(screen.render()).find((node) => node.type === "PlanEditor");
  assert.equal(newEditor().props.mediaId, entry.id);
  assert.equal(newEditor().props.initialDay, "2026-11-27");
  assert.equal(newEditor().props.plan, undefined);
  newEditor().props.onClose();
  assert.equal(picker().props.day, "2026-11-27");
  picker().props.onPick(entry);
  newEditor().props.onClose("2026-11-27");
  assert.equal(picker(), undefined);
  assert.equal(grid().selected, "2026-11-27");
  screen.unmount();
});

test("a failed plan save retains the selected date and label for retry", async () => {
  const savedDays = [];
  const submissions = [];
  const editor = mount(
    "components/PlanEditor/PlanEditor.tsx",
    "PlanEditor",
    {
      title: "A book",
      mediaId: "book",
      initialDay: "2026-12-18",
      onClose: (day) => savedDays.push(day),
      onSavePlan: async (draft) => {
        submissions.push(draft);
        if (submissions.length === 1) throw new Error("Write failed");
      },
    },
    {
      "react-native": {
        View: "View",
        Text: "Text",
        Pressable: "Pressable",
        Modal: "Modal",
        ScrollView: "ScrollView",
        KeyboardAvoidingView: "KeyboardAvoidingView",
        TextInput: "TextInput",
        Platform: { OS: "android" },
        Keyboard: { dismiss() {} },
      },
      "../../model": {
        ...model,
        formatCalendarDate: (date) => date,
        todayCalendarDate: () => "2026-12-14",
        MAX_PLAN_LABEL_LENGTH: 120,
      },
      "../CalendarGrid": { CalendarGrid: "CalendarGrid" },
      "./PlanRemoval": { PlanRemoval: "PlanRemoval" },
      "../TimeField": { TimeField: "TimeField" },
      "../NotificationSwitch": { NotificationSwitch: "NotificationSwitch" },
      "../Icon": { Icon: "Icon" },
    },
  );
  const elements = () => nodes(editor.render());
  const timeField = () => elements().find((node) => node.type === "TimeField");
  assert.equal(timeField().props.time, null);
  timeField().props.onChange("19:30");
  assert.equal(
    elements().find((node) => node.type === "CalendarGrid").props.selected,
    "2026-12-18",
  );
  elements()
    .find((node) => node.type === "CalendarGrid")
    .props.onSelect("2026-12-19");
  elements()
    .find((node) => node.type === "TextInput")
    .props.onChangeText("Read a chapter");
  const save = () =>
    elements()
      .find((node) => node.type === "Pressable" && text(node) === "Save plan")
      .props.onPress();
  save();
  await new Promise(setImmediate);
  assert.match(text(editor.render()), /Could not save the plan/);
  assert.equal(timeField().props.time, "19:30");
  assert.equal(
    elements().find((node) => node.type === "TextInput").props.value,
    "Read a chapter",
  );
  assert.equal(
    elements().find((node) => node.type === "CalendarGrid").props.selected,
    "2026-12-19",
  );
  save();
  await new Promise(setImmediate);
  assert.deepEqual(savedDays, ["2026-12-19"]);
  assert.equal(submissions[1].label, "Read a chapter");
  assert.equal(submissions[1].time, "19:30");
  assert.equal(submissions[1].reminder, false);
});

test("choosing a future time allows a reminder, clearing the time removes it", async () => {
  const saved = [];
  const editor = mount(
    "components/PlanEditor/PlanEditor.tsx",
    "PlanEditor",
    {
      title: "Movie",
      mediaId: "a",
      initialDay: "2099-12-23",
      onSavePlan: async (draft) => saved.push(draft),
      onClose() {},
    },
    {
      "../../model": model,
      "../CalendarGrid": { CalendarGrid: "CalendarGrid" },
      "./PlanRemoval": { PlanRemoval: "PlanRemoval" },
      "../TimeField": { TimeField: "TimeField" },
      "../NotificationSwitch": { NotificationSwitch: "NotificationSwitch" },
      "../Icon": { Icon: "Icon" },
    },
    {
      Platform: { OS: "android" },
      KeyboardAvoidingView: "KeyboardAvoidingView",
    },
  );
  const field = (name) =>
    nodes(editor.render()).find((node) => node.type === name)?.props;
  const save = async () => {
    nodes(editor.render())
      .find((node) => node.type === "Pressable" && text(node) === "Save plan")
      .props.onPress();
    await new Promise(setImmediate);
  };
  assert.equal(field("NotificationSwitch"), undefined);
  field("TimeField").onChange("20:30");
  assert.equal(field("NotificationSwitch").enabled, false);
  field("NotificationSwitch").onChange(true);
  field("TimeField").onChange("21:00");
  assert.equal(field("NotificationSwitch").label, "Remind me at 21:00");
  await save();
  assert.equal(saved[0].reminder, true);
  assert.equal(saved[0].time, "21:00");
  field("TimeField").onClear();
  assert.equal(field("NotificationSwitch"), undefined);
  await save();
  assert.equal(saved[1].time, null);
  assert.equal(saved[1].reminder, false);
  field("TimeField").onChange("20:30");
  assert.equal(field("NotificationSwitch").enabled, false);
  field("CalendarGrid").onSelect("2001-01-01");
  assert.equal(field("NotificationSwitch").disabled, true);
});

test("the Android time picker saves a padded local time and supports clearing", () => {
  let picker;
  const values = [];
  const field = mount(
    "components/TimeField/TimeField.tsx",
    "TimeField",
    {
      label: "Time",
      time: null,
      onChange: (time) => values.push(time),
      onClear: () => values.push(null),
    },
    {
      "@react-native-community/datetimepicker": {
        DateTimePickerAndroid: {
          open: (options) => {
            picker = options;
          },
        },
      },
      "../Icon": { Icon: "Icon" },
    },
    { Platform: { OS: "android" } },
  );
  const button = (label) =>
    nodes(field.render()).find(
      (node) => node.props.accessibilityLabel === label,
    );
  button("Time, Anytime").props.onPress();
  assert.equal(picker.mode, "time");
  picker.onValueChange({}, new Date(2026, 11, 23, 0, 5));
  assert.deepEqual(values, ["00:05"]);
  field.render({ time: values[0] });
  button("Clear time").props.onPress();
  assert.deepEqual(values, ["00:05", null]);
});

test("reminder switches request permission only when turning on", async () => {
  let allowed = false;
  let requests = 0;
  const changes = [];
  const field = mount(
    "components/NotificationSwitch/NotificationSwitch.tsx",
    "NotificationSwitch",
    {
      label: "Daily summary",
      enabled: false,
      onChange: (change) => changes.push(change),
    },
    {
      "../../calendarNotifications": {
        requestCalendarPermission: async () => {
          requests++;
          return allowed;
        },
      },
      "../Icon": { Icon: "Icon" },
    },
  );
  const off = field.render();
  assert.equal(off.props.accessibilityRole, "switch");
  assert.equal(off.props.accessibilityState.checked, false);
  off.props.onPress();
  assert.equal(field.render().props.accessibilityState.busy, true);
  await new Promise(setImmediate);
  assert.deepEqual(changes, []);
  assert.equal(field.render().props.accessibilityState.checked, false);
  allowed = true;
  field.render().props.onPress();
  await new Promise(setImmediate);
  const on = field.render({ enabled: true });
  assert.equal(on.props.accessibilityState.checked, true);
  on.props.onPress();
  assert.deepEqual(changes, [true, false]);
  assert.equal(requests, 2);
  assert.equal(field.render({ disabled: true }).props.disabled, true);
});

test("notification settings preserve the chosen time and link to calendar and device settings", () => {
  const actions = [];
  const notifications = { usesExpoGoFallbackChannel: false };
  const screen = mount(
    "screens/NotificationsScreen/NotificationsScreen.tsx",
    "NotificationsScreen",
    {
      summary: { enabled: false, time: "07:15" },
      save: (value) => actions.push({ ...value }),
      onOpenCalendar: () => actions.push("calendar"),
      retry: () => actions.push("retry"),
    },
    {
      "../../calendarNotifications": notifications,
      "../../components/Icon": { Icon: "Icon" },
      "../../components/TimeField": { TimeField: "TimeField" },
      "../../components/NotificationSwitch": {
        NotificationSwitch: "NotificationSwitch",
      },
    },
    { Linking: { openSettings: async () => actions.push("settings") } },
  );
  const control = (type) =>
    nodes(screen.render()).find((node) => node.type === type)?.props;
  const press = (label) =>
    nodes(screen.render())
      .find((node) => node.type === "Pressable" && text(node).includes(label))
      .props.onPress();
  assert.doesNotMatch(text(screen.render()), /Expo Go|Miscellaneous/);
  notifications.usesExpoGoFallbackChannel = true;
  assert.match(text(screen.render()), /Expo Go.*Miscellaneous/);
  control("NotificationSwitch").onChange(true);
  control("TimeField").onChange("08:30");
  press("Open calendar");
  press("Device settings");
  screen.render({ saving: true });
  assert.equal(control("NotificationSwitch").disabled, true);
  assert.equal(control("TimeField").disabled, true);
  screen.render({
    summary: null,
    error: "Could not load notification settings.",
  });
  assert.equal(control("NotificationSwitch"), undefined);
  press("Try again");
  assert.deepEqual(actions, [
    { enabled: true, time: "07:15" },
    { enabled: false, time: "08:30" },
    "calendar",
    "settings",
    "retry",
  ]);
});

async function openCalendarFromNotifications() {
  const handlers = new Set();
  const BackHandler = {
    addEventListener(event, handler) {
      assert.equal(event, "hardwareBackPress");
      handlers.add(handler);
      return { remove: () => handlers.delete(handler) };
    },
  };
  const app = await mountApp({
    entries: [
      { ...model.emptyDraft(), id: "book", type: "Book", title: "A book" },
    ],
    BackHandler,
  });
  const screen = (type) =>
    nodes(app.render()).find((node) => node.type === type)?.props;
  nodes(app.render())
    .find((node) => node.props.accessibilityLabel === "Settings")
    .props.onPress();
  screen("SettingsScreen").onOpenNotifications();
  screen("NotificationsScreen").onOpenCalendar();
  assert.equal(screen("NotificationsScreen"), undefined);
  return { app, screen, handlers, BackHandler };
}

test("Calendar header and Android Back return to Notifications, then Settings", async () => {
  const { app, screen, handlers, BackHandler } =
    await openCalendarFromNotifications();
  const calendar = mountCalendar(screen("CalendarScreen"), BackHandler);
  const back = nodes(calendar.render()).find(
    (node) => node.props.accessibilityLabel === "Back to notifications",
  );
  back.props.onPress();
  calendar.unmount();
  assert.equal(screen("CalendarScreen"), undefined);
  screen("NotificationsScreen").onOpenCalendar();
  const reopened = mountCalendar(screen("CalendarScreen"), BackHandler);
  reopened.render();
  assert.equal(handlers.size, 1);
  assert.equal([...handlers][0](), true);
  reopened.unmount();
  assert.equal(screen("CalendarScreen"), undefined);
  assert.ok(screen("NotificationsScreen"));
  assert.equal([...handlers][0](), true);
  assert.ok(screen("SettingsScreen"));
  app.unmount();
});

test("opening Lists from a calendar title closes Notifications and Calendar", async () => {
  const { app, screen } = await openCalendarFromNotifications();
  const calendar = screen("CalendarScreen");
  calendar.onOpenEntry(calendar.entries[0]);
  const details = screen("EntryDetails");
  assert.equal(details.backLabel, "Back to calendar");
  details.onOpenLists();
  assert.equal(screen("EntryDetails"), undefined);
  assert.equal(screen("CalendarScreen"), undefined);
  assert.equal(screen("NotificationsScreen"), undefined);
  assert.ok(screen("ListsScreen"));
  assert.ok(screen("BottomTab"));
  app.unmount();
});

test("the calendar picker searches saved titles, alternate titles, and creators", () => {
  const book = {
    id: "book",
    title: "A book",
    alternateTitles: ["Another name"],
    creator: "A Writer",
    type: "Book",
  };
  const movie = {
    id: "movie",
    title: "A movie",
    alternateTitles: [],
    creator: "A Director",
    type: "Movie",
  };
  const picked = [];
  const screen = mount(
    "screens/CalendarScreen/PlanTitlePicker.tsx",
    "PlanTitlePicker",
    {
      day: "2026-12-19",
      entries: [book, movie],
      onPick: (entry) => picked.push(entry),
    },
    {
      "../../components/Icon": { Icon: "Icon" },
      "../../components/MediaUI": { Cover: "Cover" },
      "../../library": library,
      "../../model": { formatCalendarDate: (day) => day },
    },
  );
  const search = (query) =>
    nodes(screen.render())
      .find((node) => node.type === "TextInput")
      .props.onChangeText(query);
  const list = () =>
    nodes(screen.render()).find((node) => node.type === "FlatList").props;
  assert.equal(list().data.length, 2);
  search(" ANOTHER NAME ");
  assert.equal(list().data.length, 1);
  assert.equal(list().data[0], book);
  search("director");
  const results = list();
  assert.equal(results.data.length, 1);
  results.renderItem({ item: results.data[0] }).props.onPress();
  assert.deepEqual(picked, [movie]);
  search("missing");
  assert.equal(list().data.length, 0);
  assert.match(text(list().ListEmptyComponent), /No matching titles/);
});

test("planning an older book promotes it for the next day and leaves Library and search intact", () => {
  const entries = Array.from({ length: 80 }, (_, i) => ({
    ...model.emptyDraft(),
    type: "Book",
    id: String(i),
    title: `Title ${i}`,
  }));
  const book = entries.at(-1);
  const plans = [
    { mediaId: "10", day: "2026-12-24" },
    { mediaId: "11", day: "2027-01-02" },
    { mediaId: "12", day: "2026-12-31" },
    { mediaId: book.id, day: "2026-12-30" },
    { mediaId: book.id, day: "2026-12-31" },
    { mediaId: book.id, day: "2026-12-31" },
  ];
  const calendar = mountCalendar({ entries, plans: [] });
  const grid = () =>
    nodes(
      nodes(calendar.render()).find((n) => n.type === "FlatList").props
        .ListHeaderComponent,
    );
  const picker = () =>
    nodes(calendar.render()).find((n) => n.type === "PlanTitlePicker").props;
  const open = (date) => {
    grid()
      .find((n) => n.type === "CalendarGrid")
      .props.onSelect(date);
    grid()
      .find((n) => n.type === "Pressable" && text(n).includes("Plan a title"))
      .props.onPress();
  };
  open("2026-12-31");
  picker().onPick(book);
  nodes(calendar.render())
    .find((n) => n.type === "PlanEditor")
    .props.onClose("2026-12-31");
  calendar.render({ plans });
  open("2027-01-01");
  const screen = mount(
    "screens/CalendarScreen/PlanTitlePicker.tsx",
    "PlanTitlePicker",
    picker(),
    {
      "../../components/Icon": { Icon: "Icon" },
      "../../components/MediaUI": { Cover: "Cover" },
      "../../library": library,
      "../../model": model,
    },
  );
  const list = () =>
    nodes(screen.render()).find((n) => n.type === "FlatList").props;
  const row = (index) => list().renderItem({ index, item: list().data[index] });
  assert.equal(list().data[0], book);
  assert.equal(list().data[1], entries[12]);
  assert.equal(list().data[2], entries[0]);
  assert.equal(new Set(list().data).size, 80);
  assert.equal(list().data.length, 80);
  assert.equal(entries.at(-1), book);
  assert.match(text(row(0)), /Recently planned.*Title 79.*Planned for/);
  assert.match(text(row(2)), /Library/);
  nodes(screen.render())
    .find((n) => n.type === "TextInput")
    .props.onChangeText("Title 79");
  assert.deepEqual(list().data, [book]);
  assert.doesNotMatch(text(row(0)), /Recently planned/);
  calendar.unmount();
});

function planEditor(props) {
  const editor = mount(
    "components/PlanEditor/PlanEditor.tsx",
    "PlanEditor",
    {
      title: "Book",
      mediaId: "book",
      initialDay: "2099-12-30",
      ...props,
    },
    {
      "../../model": model,
      "../CalendarGrid": { CalendarGrid: "CalendarGrid" },
      "./PlanRemoval": { PlanRemoval: "PlanRemoval" },
      "../TimeField": { TimeField: "TimeField" },
      "../NotificationSwitch": { NotificationSwitch: "NotificationSwitch" },
      "../Icon": { Icon: "Icon" },
    },
    {
      Platform: { OS: "android" },
      KeyboardAvoidingView: "KeyboardAvoidingView",
    },
  );
  const field = (name) =>
    nodes(editor.render()).find(
      (node) =>
        node.type === name ||
        (node.type === "Pressable" && text(node) === name),
    )?.props;
  return { editor, field };
}

test("ranges keep the first day across months, skip existing plans and retain the draft on failure", async () => {
  const closed = [];
  const saved = [];
  const { editor, field } = planEditor({
    plans: [
      { id: "existing", mediaId: "book", day: "2099-12-30" },
      { id: "other", mediaId: "movie", day: "2099-12-31" },
    ],
    onSavePlan: async (draft, through) => {
      saved.push({ ...draft, through });
      if (saved.length === 1) throw new Error("failed");
    },
    onClose: (day) => closed.push(day),
  });
  field("Date range").onPress();
  assert.equal(field("Save plans").disabled, true);
  field("CalendarGrid").onMonthChange("2100-01");
  field("CalendarGrid").onSelect("2100-01-02");
  assert.equal(field("CalendarGrid").selected, "2099-12-30");
  assert.equal(field("CalendarGrid").through, "2100-01-02");
  assert.match(text(editor.render()), /Skipping 1 day/);
  field("TextInput").onChangeText("Evening reading");
  field("TimeField").onChange("19:30");
  field("NotificationSwitch").onChange(true);
  const save = field("Save 3 plans");
  save.onPress();
  save.onPress();
  editor.render().props.onRequestClose();
  assert.equal(field("CalendarGrid").disabled, true);
  await new Promise(setImmediate);
  assert.equal(saved.length, 1);
  assert.deepEqual(closed, []);
  assert.match(text(editor.render()), /Could not save the plans/);
  assert.equal(field("CalendarGrid").through, "2100-01-02");
  field("Save 3 plans").onPress();
  await new Promise(setImmediate);
  assert.deepEqual(saved[1], {
    id: undefined,
    mediaId: "book",
    day: "2099-12-30",
    through: "2100-01-02",
    time: "19:30",
    label: "Evening reading",
    reminder: true,
  });
  assert.deepEqual(closed, ["2099-12-31"]);
});

test("range selection resets, rejects overlong and completely covered ranges, and edits stay single-day", () => {
  const plan = {
    id: "one",
    mediaId: "book",
    day: "2099-12-30",
    label: "",
    time: null,
    reminder: false,
  };
  const { editor, field } = planEditor({
    plans: [plan, { ...plan, id: "two", day: "2099-12-31" }],
  });
  field("Date range").onPress();
  field("CalendarGrid").onSelect("2099-12-31");
  assert.equal(field("Save plans").disabled, true);
  assert.match(text(editor.render()), /already planned for every day/);
  field("CalendarGrid").onSelect("2099-12-01");
  assert.equal(field("CalendarGrid").through, undefined);
  field("CalendarGrid").onSelect("2101-02-01");
  assert.equal(field("Save plans").disabled, true);
  assert.match(text(editor.render()), /366 days/);
  field("One day").onPress();
  assert.equal(field("CalendarGrid").through, undefined);
  assert.equal(field("Save plan").disabled, false);
  const edit = planEditor({ plan });
  assert.equal(edit.field("Date range"), undefined);
  assert.ok(edit.field("Remove plan"));
});

test("calendar grid announces both endpoints, every included day and existing plans", () => {
  const grid = mount(
    "components/CalendarGrid/CalendarGrid.tsx",
    "CalendarGrid",
    {
      month: "2028-02",
      selected: "2028-02-27",
      through: "2028-02-29",
      today: "2028-02-01",
      planCounts: new Map([["2028-02-28", 1]]),
    },
    { "../../model": model, "../Icon": { Icon: "Icon" } },
  );
  const selected = nodes(grid.render()).filter(
    (node) => node.props.accessibilityState?.selected,
  );
  assert.equal(selected.length, 3);
  assert.match(selected[0].props.accessibilityLabel, /First day/);
  assert.match(selected[1].props.accessibilityLabel, /In range.*1 plan/);
  assert.match(selected[2].props.accessibilityLabel, /Last day/);
});

function weekOfPlans(rangeId = "week") {
  return model.planRangeDays("2099-12-28", "2100-01-03").map((day) => ({
    id: day,
    day,
    rangeId,
    mediaId: "book",
    time: "19:00",
    label: "Read",
    reminder: true,
  }));
}

function removalReview(field) {
  const review = mount(
    "components/PlanEditor/PlanRemoval.tsx",
    "PlanRemoval",
    field("PlanRemoval"),
    {
      "../../model": model,
      "../Icon": { Icon: "Icon" },
    },
  );
  const render = () => review.render(field("PlanRemoval"));
  const list = () =>
    nodes(render()).find((item) => item.type === "FlatList").props;
  const button = (label) =>
    nodes([render(), list().ListHeaderComponent]).find(
      (item) => item.type === "Pressable" && text(item) === label,
    )?.props;
  const row = (index) => list().renderItem({ item: list().data[index] }).props;
  return { render, list, button, row };
}

test("removing a week defaults to one plan, supports all or remaining days and retries the reviewed selection", async () => {
  const plans = weekOfPlans();
  const plan = plans[2];
  const removed = [];
  const closed = [];
  const { editor, field } = planEditor({
    plan,
    plans: [
      ...plans,
      { ...plan, id: "other", mediaId: "movie" },
      { ...plan, id: "separate", rangeId: null },
      { ...plan, id: "other-range", rangeId: "another" },
    ],
    onRemovePlans: async (items) => {
      removed.push(items);
      if (removed.length === 1) throw new Error("busy");
    },
    onClose: (day) => closed.push(day),
  });
  field("TextInput").onChangeText("Unsaved changes");
  field("Remove plan").onPress();
  editor.render().props.onRequestClose();
  assert.equal(field("TextInput").value, "Unsaved changes");
  assert.equal(removed.length, 0);
  field("Remove plan").onPress();
  const { list, row, button, render } = removalReview(field);
  assert.deepEqual(Array.from(list().data), Array.from(plans));
  assert.ok(button("Remove 1 plan"));
  assert.equal(row(2).accessibilityState.checked, true);
  assert.equal(row(1).accessibilityState.checked, false);
  row(2).onPress();
  assert.equal(button("Select plans to remove").disabled, true);
  button(`From ${model.formatCalendarDate(plan.day)}`).onPress();
  assert.ok(button("Remove 5 plans"));
  assert.equal(row(1).accessibilityState.checked, false);
  assert.equal(row(6).accessibilityState.checked, true);
  button("Select all 7").onPress();
  row(3).onPress();
  assert.ok(button("Remove 6 plans"));
  row(3).onPress();
  const confirm = button("Remove 7 plans");
  confirm.onPress();
  confirm.onPress();
  assert.equal(button("Cancel").disabled, true);
  assert.equal(row(1).disabled, true);
  editor.render().props.onRequestClose();
  await new Promise(setImmediate);
  assert.match(text(render()), /Could not remove/);
  assert.equal(removed.length, 1);
  assert.deepEqual(closed, []);
  button("Remove 7 plans").onPress();
  await new Promise(setImmediate);
  assert.deepEqual(Array.from(removed[1]), Array.from(plans));
  assert.deepEqual(closed, [undefined]);
});

test("older plans only suggest adjacent matching sessions and can still be removed individually", async () => {
  const plans = weekOfPlans(null);
  const plan = plans[2];
  const removed = [];
  const { field } = planEditor({
    plan,
    plans,
    onRemovePlans: async (items) => removed.push(...items),
    onClose() {},
  });
  field("Remove plan").onPress();
  const { button, list } = removalReview(field);
  assert.match(text(list().ListHeaderComponent), /consecutive days/);
  assert.ok(button("Select all 7"));
  button("Remove 1 plan").onPress();
  await new Promise(setImmediate);
  assert.deepEqual(removed, [plan]);
  for (const change of [
    { mediaId: "other" },
    { label: "Watch" },
    { time: null },
    { rangeId: "other" },
  ]) {
    const candidates = [...plans];
    candidates[3] = { ...plans[3], ...change };
    assert.deepEqual(
      Array.from(model.planRemovalOptions(plan, candidates)),
      Array.from(plans.slice(0, 3)),
    );
  }
  const duplicate = { ...plans[3], id: "second" };
  assert.deepEqual(
    Array.from(model.planRemovalOptions(plan, [...plans, duplicate])),
    Array.from(plans.slice(0, 3)),
  );
  assert.deepEqual(
    Array.from(model.planRemovalOptions(plan, [plan, plans[4]])),
    [plan],
  );
});

test("saving and removing a range updates every agenda in one pass and preserves unrelated plans", async () => {
  const entry = { ...model.emptyDraft(), id: "book" };
  const original = {
    id: "prior",
    mediaId: entry.id,
    day: "2026-12-31",
    label: "",
    time: null,
    reminder: false,
  };
  const app = await mountApp({
    entries: [entry],
    calendarPlanRepository: {
      list: async () => [original],
      remove: async (plans) => {
        assert.deepEqual(
          Array.from(plans, (item) => item.id),
          ["new1", "new2"],
        );
      },
      saveRange: async (draft, through) => {
        assert.equal(through, "2027-01-01");
        return [
          { ...draft, id: "new1" },
          { ...draft, id: "new2", day: through },
        ];
      },
    },
  });
  const details = (name) =>
    nodes(app.render()).find((n) => n.type === name).props;
  details("LibraryScreen").onOpen(entry);
  await details("EntryDetails").onSavePlan(
    {
      mediaId: entry.id,
      day: "2026-12-30",
      time: null,
      label: "",
      reminder: false,
    },
    "2027-01-01",
  );
  assert.deepEqual(
    Array.from(details("EntryDetails").plans, (plan) => plan.id),
    ["new1", "prior", "new2"],
  );
  const detailsScreen = details("EntryDetails");
  await detailsScreen.onRemovePlans(
    detailsScreen.plans.filter((item) => item !== original),
  );
  assert.deepEqual(Array.from(details("EntryDetails").plans), [original]);
  app.unmount();
});
