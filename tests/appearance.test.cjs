const assert = require("node:assert/strict");
const { test } = require("node:test");
const { load } = require("./helpers/catalog-module.cjs");
const { mount, nodes, text } = require("./helpers/native-ui.cjs");

const appearance = load("appearance.ts");
const palettes = load("theme.ts");
const flushWrites = () => new Promise(setImmediate);

test("appearance is a separate device preference with a Dark fallback", async () => {
  const values = new Map();
  const dependencies = {
    "../appearance": appearance,
    "expo-sqlite/kv-store": {
      __esModule: true,
      default: {
        getItem: async (key) => values.get(key) ?? null,
        setItem: async (key, value) => values.set(key, value),
      },
    },
  };
  const { appearanceRepository } = load(
    "repositories/appearanceRepository.ts",
    dependencies,
  );

  assert.equal(await appearanceRepository.load(), "dark");
  await appearanceRepository.save("light");
  const reopened = load("repositories/appearanceRepository.ts", dependencies);
  assert.equal(await reopened.appearanceRepository.load(), "light");
  values.set("appearance.theme", "unknown-preset");
  assert.equal(await reopened.appearanceRepository.load(), "dark");
});

test("Follow device tracks the device scheme and fixed themes override it", async () => {
  let deviceScheme = "light";
  const mounted = mount(
    "AppearanceProvider.tsx",
    "AppearanceProvider",
    { children: "library" },
    {
      "./appearance": appearance,
      "./theme": palettes,
      "./themeContext": { PaletteContext: { Provider: "PaletteProvider" } },
      "./repositories/appearanceRepository": {
        appearanceRepository: {
          load: async () => "device",
          save: async () => {},
        },
      },
      "expo-status-bar": { StatusBar: "StatusBar" },
    },
    { useColorScheme: () => deviceScheme },
  );
  assert.equal(mounted.render(), null);
  await flushWrites();
  const statusBar = (tree) =>
    nodes(tree).find((node) => node.type === "StatusBar");
  assert.equal(statusBar(mounted.render()).props.style, "dark");
  deviceScheme = "dark";
  assert.equal(statusBar(mounted.render()).props.style, "light");
  mounted.render().props.value.select("light");
  assert.equal(statusBar(mounted.render()).props.style, "dark");
  deviceScheme = "light";
  assert.equal(statusBar(mounted.render()).props.style, "dark");
  await flushWrites();
});

test("rapid theme choices save in order and a failed last choice can be retried", async () => {
  const writes = [];
  const mounted = mount(
    "AppearanceProvider.tsx",
    "AppearanceProvider",
    { children: "library" },
    {
      "./appearance": appearance,
      "./theme": palettes,
      "./themeContext": { PaletteContext: { Provider: "PaletteProvider" } },
      "./repositories/appearanceRepository": {
        appearanceRepository: {
          load: async () => "dark",
          save: (choice) =>
            new Promise((resolve, reject) =>
              writes.push({ choice, resolve, reject }),
            ),
        },
      },
      "expo-status-bar": { StatusBar: "StatusBar" },
    },
  );
  mounted.render();
  await flushWrites();
  const settings = () => mounted.render().props.value;

  settings().select("light");
  settings().select("device");
  assert.equal(settings().preference, "device");
  await flushWrites();
  assert.deepEqual(
    writes.map((write) => write.choice),
    ["light"],
  );

  writes[0].resolve();
  await flushWrites();
  assert.deepEqual(
    writes.map((write) => write.choice),
    ["light", "device"],
  );
  writes[1].reject(new Error("write failed"));
  await flushWrites();
  assert.equal(settings().preference, "light");
  assert.equal(settings().failedChoice, "device");

  settings().select(settings().failedChoice);
  await flushWrites();
  writes[2].resolve();
  await flushWrites();
  assert.equal(settings().preference, "device");
  assert.equal(settings().failedChoice, null);
});

test("Appearance exposes labeled radio options and retries the failed selection", () => {
  const selections = [];
  const mounted = mount(
    "screens/AppearanceScreen/AppearanceScreen.tsx",
    "AppearanceScreen",
    {},
    {
      "../../appearance": appearance,
      "../../AppearanceProvider": {
        useAppearanceSettings: () => ({
          preference: "dark",
          failedChoice: "light",
          select: (choice) => selections.push(choice),
        }),
      },
      "../../components/Icon": { Icon: "Icon" },
      "../../theme": palettes,
    },
  );
  const tree = nodes(mounted.render());
  const options = tree.filter(
    (node) => node.props.accessibilityRole === "radio",
  );
  assert.deepEqual(
    options.map((option) => text(option).trim()),
    ["Dark", "Light", "Follow device"],
  );
  assert.equal(options[0].props.accessibilityState.checked, true);
  options[2].props.onPress();
  tree
    .find((node) => node.type === "Pressable" && text(node) === "Try again")
    .props.onPress();
  assert.deepEqual(selections, ["device", "light"]);
});

function luminance(hex) {
  const [red, green, blue] = hex
    .slice(1)
    .match(/../g)
    .map((channel) => {
      const value = Number.parseInt(channel, 16) / 255;
      return value <= 0.04045
        ? value / 12.92
        : ((value + 0.055) / 1.055) ** 2.4;
    });
  return red * 0.2126 + green * 0.7152 + blue * 0.0722;
}

test("key text and controls keep readable contrast in both palettes", () => {
  for (const palette of [palettes.darkPalette, palettes.lightPalette]) {
    const pairs = [
      ["Body text", palette.ink, palette.background],
      ["Setup primary", palette.setupInk, palette.setupFill],
      ["Setup secondary", palette.violetText, palette.background],
      ["Placeholder", palette.faint, palette.surface],
      ["Selected control", palette.onViolet, palette.violet],
      ["Settings action", palette.headerActionInk, palette.accentSurface],
      ["Delete confirmation", palette.onError, palette.error],
      ["Save failure", palette.error, palette.errorSurface],
      ...Object.entries(palette.statuses).map(([status, color]) => [
        status,
        palette.statusText[status] ?? color,
        palette.background,
      ]),
    ];
    for (const [label, foreground, background] of pairs) {
      const a = luminance(foreground);
      const b = luminance(background);
      const contrast = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      assert.ok(
        contrast >= 4.5,
        `${label} on ${palette.background}: ${contrast}`,
      );
    }
  }
});
