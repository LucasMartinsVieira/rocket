const assert = require("node:assert/strict");
const { test } = require("node:test");
const { mount, nodes, text } = require("./helpers/native-ui.cjs");
const { load } = require("./helpers/catalog-module.cjs");
const model = load("model.ts");

test("calendar navigation updates the agenda and agenda rows open their linked title", () => {
  const entry = { id: "book", type: "Book", title: "A book" };
  const plan = {
    id: "plan",
    mediaId: entry.id,
    day: "2026-12-19",
    label: "Read a chapter",
  };
  const opened = [];
  const screen = mount(
    "screens/CalendarScreen/CalendarScreen.tsx",
    "CalendarScreen",
    {
      entries: [entry],
      plans: [plan],
      onOpenEntry: (item) => opened.push(item),
      onBack: () => {},
    },
    {
      "react-native": {
        View: "View",
        Text: "Text",
        Pressable: "Pressable",
        FlatList: "FlatList",
        BackHandler: { addEventListener: () => ({ remove() {} }) },
      },
      "../../components/CalendarGrid": { CalendarGrid: "CalendarGrid" },
      "../../components/Icon": { Icon: "Icon" },
      "../../components/MediaUI": { Cover: "Cover" },
      "../../components/PlanEditor": { PlanEditor: "PlanEditor" },
      "../../model": { ...model, todayCalendarDate: () => "2026-11-25" },
      "./PlanTitlePicker": { PlanTitlePicker: "PlanTitlePicker" },
    },
  );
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
    },
    { Switch: "Switch" },
  );
  field.render().props.onPress();
  await new Promise(setImmediate);
  assert.deepEqual(changes, []);
  allowed = true;
  field.render().props.onPress();
  await new Promise(setImmediate);
  field.render({ enabled: true }).props.onPress();
  assert.deepEqual(changes, [true, false]);
  assert.equal(requests, 2);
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
