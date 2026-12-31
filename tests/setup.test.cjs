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

test("a media choice opens the matching unsaved editor, and the empty library has two direct actions", async () => {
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
    const library = component(app, "LibraryScreen");
    assert.equal(library.hasAnyEntries, false);
    library.onAddFirst();
    assert.ok(component(app, "EntryFormModal").visible);
    component(app, "EntryFormModal").onClose();
    library.onDiscover();
    assert.ok(component(app, "DiscoveryScreen"));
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

test("cancelled restore returns to welcome, success opens Library, replay leaves completion alone", async () => {
  const app = await mountApp({
    entries: [],
    BackHandler: { addEventListener: () => ({ remove() {} }) },
    setupRepository: { load: async () => "welcome" },
  });
  const setup = () => component(app, "SetupScreen");
  const backup = () => component(app, "BackupRestoreScreen");
  setup().onRestore();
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
  assert.ok(component(app, "LibraryScreen"));
  const settings = () => component(app, "SettingsScreen");
  nodes(app.render())
    .find((node) => node.props.accessibilityLabel === "Settings")
    .props.onPress();
  settings().onOpenSetup();
  setup().onExit();
  settings().onOpenSetup();
  await setup().onNavigate("preferences");
  await setup().onNavigate(null);
  assert.ok(component(app, "LibraryScreen"));
});
