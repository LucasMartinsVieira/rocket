const assert = require("node:assert/strict");
const { test } = require("node:test");
const { mountApp } = require("./helpers/app.cjs");
const { load } = require("./helpers/catalog-module.cjs");
const { mount, nodes, text } = require("./helpers/native-ui.cjs");
const model = load("model.ts");
const flush = () => new Promise(setImmediate);
const component = (ui, name) =>
  nodes(ui.render()).find((node) => node.type === name)?.props;
const modulePath = "screens/SetupScreen/SetupScreen.tsx";
const deps = {
  "../../../assets/welcome.jpg": 1,
  "../../components/Icon": { Icon: "Icon", MEDIA_TYPE_ICONS: {} },
  "../../components/SetupButton": { SetupButton: "Button" },
  "../../model": model,
  "../AppearanceScreen": { AppearanceScreen: "Appearance" },
  "../ProviderIntegrationsScreen": { ProviderIntegrationsScreen: "Providers" },
};
const screen = (props, back = () => {}) =>
  mount(modulePath, "SetupScreen", props, deps, {
    BackHandler: {
      addEventListener: (_, listener) => {
        back(listener);
        return { remove() {} };
      },
    },
    ImageBackground: "ImageBackground",
  });
const action = (ui, label) =>
  nodes(ui.render()).find(
    (node) =>
      node.props.onPress &&
      (node.props.label === label || text(node) === label),
  )?.props;

test("a media choice opens the matching unsaved editor", async () => {
  for (const type of model.MEDIA_TYPES) {
    const steps = [];
    const app = await mountApp({
      entries: [],
      setupRepository: {
        load: async () => "title",
        save: async (step) => steps.push(step),
      },
    });
    const setup = screen(component(app, "SetupScreen"));
    assert.equal(action(setup, "Add a title").disabled, true);
    const picker = nodes(setup.render()).find(
      (node) => node.type?.name === "FirstTitle",
    ).props;
    const grid = mount(modulePath, "FirstTitle", picker, deps);
    const choice = () =>
      nodes(grid.render()).find(
        (node) => node.props.accessibilityLabel === type,
      );
    choice().props.onPress();
    grid.render({ type });
    assert.equal(choice().props.accessibilityState.checked, true);
    component(setup, "Button").onPress();
    await flush();
    assert.deepEqual(steps, [null]);
    const form = component(app, "EntryFormModal");
    assert.equal(form.visible, true);
    assert.equal(form.draft.type, type);
    assert.equal(form.draft.creatorRole, model.CREATOR_ROLE[type]);
    assert.equal(form.draft.status, "Planned");
    form.onClose();
    assert.equal(component(app, "LibraryScreen").hasAnyEntries, false);
    app.unmount();
  }
});

test("back, retry and skip preserve step order and block duplicate presses", async () => {
  let back;
  const writes = [];
  const ui = screen(
    {
      step: "welcome",
      onNavigate: async (step) => {
        writes.push(step);
        if (writes.length === 1) throw Error("write failed");
      },
    },
    (listener) => {
      back = listener;
    },
  );
  const start = action(ui, "Get started");
  start.onPress();
  start.onPress();
  await flush();
  assert.match(text(ui.render()), /Try again/);
  action(ui, "Get started").onPress();
  await flush();
  ui.render({ step: "preferences" });
  action(ui, "Continue").onPress();
  await flush();
  ui.render({ step: "title" });
  assert.equal(back(), true);
  await flush();
  ui.render({ step: "preferences" });
  action(ui, "Skip").onPress();
  await flush();
  assert.deepEqual(writes, [
    "preferences",
    "preferences",
    "title",
    "preferences",
    null,
  ]);
});

test("Skip and Android Back show progress and retryable errors outside the scroll area", async () => {
  for (const skip of [true, false]) {
    let back;
    let fail;
    const ui = screen(
      {
        step: "preferences",
        onNavigate: () =>
          new Promise((_, reject) => {
            fail = reject;
          }),
      },
      (listener) => {
        back = listener;
      },
    );
    const feedback = (role) => {
      const message = ui
        .render()
        .props.children.find((node) => node?.props.accessibilityRole === role);
      assert.ok(message);
      return text(message);
    };
    const button = action(ui, "Skip");
    if (skip) button.onPress();
    else assert.equal(back(), true);
    assert.match(feedback("progressbar"), /Saving/);
    assert.equal(action(ui, "Skip").disabled, true);
    fail(new Error("write failed"));
    await flush();
    assert.match(feedback("alert"), /Try again/);
    assert.equal(action(ui, "Skip").disabled, false);
    ui.unmount();
  }
});

test("cancelled restore returns to welcome and successful restore keeps the confirmation mounted", async () => {
  let ready;
  const app = await mountApp({
    entries: [],
    setupRepository: { load: async () => "welcome" },
    useAppUpdates: ({ libraryReady }) => {
      ready = libraryReady;
      return {};
    },
  });
  const setup = () => component(app, "SetupScreen");
  const backup = () => component(app, "BackupRestoreScreen");
  setup().onRestore();
  assert.equal(ready, false);
  backup().onBack();
  assert.equal(setup().step, "welcome");
  setup().onRestore();
  backup().onRestored({
    entries: [],
    lists: [],
    plans: [],
    goals: [],
    activities: [],
  });
  assert.equal(backup().backLabel, "Back to settings");
  assert.equal(component(app, "LibraryScreen"), undefined);
  backup().onLibrary();
  assert.ok(component(app, "LibraryScreen"));
  assert.equal(ready, true);
  app.unmount();
});

test("replaying setup keeps update checks ready and Skip preserves the Library view", async () => {
  const readiness = [];
  const app = await mountApp({
    entries: [{ ...model.emptyDraft(), title: "Dune", type: "Book", id: "1" }],
    BackHandler: { addEventListener: () => ({ remove() {} }) },
    useAppUpdates: ({ libraryReady }) => {
      readiness.push(libraryReady);
      return {};
    },
  });
  const library = () => component(app, "LibraryScreen");
  const setup = () => component(app, "SetupScreen");
  library().setSearch("Dune");
  library().setTypeFilter("Book");
  library().setStatusFilter("Planned");
  library().setFinishFilter("Recorded");
  readiness.length = 0;
  nodes(app.render())
    .find((node) => node.props.accessibilityLabel === "Settings")
    .props.onPress();
  const settings = mount(
    "screens/SettingsScreen/SettingsScreen.tsx",
    "SettingsScreen",
    {},
    {
      "../../AppearanceProvider": {
        useAppearanceSettings: () => ({ preference: "dark" }),
      },
      "../../appearance": load("appearance.ts"),
      "../../components/Icon": { Icon: "Icon" },
    },
  );
  const gettingStarted = () =>
    nodes(settings.render(component(app, "SettingsScreen"))).find(
      (node) => node.props.accessibilityLabel === "Getting started",
    ).props;
  const row = gettingStarted();
  assert.notDeepEqual(
    row.style({ pressed: true }),
    row.style({ pressed: false }),
  );
  row.onPress();
  setup().onExit();
  gettingStarted().onPress();
  await setup().onNavigate("preferences");
  const replay = screen(setup());
  action(replay, "Skip").onPress();
  await flush();
  assert.equal(library().search, "Dune");
  assert.equal(library().typeFilter, "Book");
  assert.equal(library().statusFilter, "Planned");
  assert.equal(library().finishFilter, "Recorded");
  assert.ok(readiness.every(Boolean));
  replay.unmount();
  app.unmount();
});
