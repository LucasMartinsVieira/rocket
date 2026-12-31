const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const ts = require("typescript");
const { catalog } = require("./helpers/catalog-module.cjs");
const { mount, nodes, text } = require("./helpers/native-ui.cjs");

function load(file, dependencies) {
  const exports = {};
  const code = ts.transpileModule(
    fs.readFileSync(path.join(__dirname, "../src", file), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } },
  ).outputText;
  vm.runInNewContext(code, {
    exports,
    require: (name) => {
      assert.ok(Object.hasOwn(dependencies, name), name);
      return dependencies[name];
    },
  });
  return exports;
}

test("the registry clears its IGDB adapter after SecureStore updates, removal, and purge", async () => {
  const storage = new Map([
    ["rocket-provider-omdb", "movie-key"],
    ["rocket-provider-tmdb", "retired-token"],
  ]);
  const vault = load("providerCredentials.ts", {
    "expo-secure-store": {
      getItemAsync: async (key) => storage.get(key) ?? null,
      setItemAsync: async (key, value) => storage.set(key, value),
      deleteItemAsync: async (key) => storage.delete(key),
    },
  });
  const invalidatedWith = [];
  const { catalogAdapters } = load("providers/registry.ts", {
    "../providerCredentials": vault,
    "./books": load("providers/books.ts", { "../catalog": catalog }),
    "./mdblist": {
      MdblistAdapter: class {
        constructor(readKey) {
          this.readKey = readKey;
        }
      },
    },
    "./tenrai": load("providers/tenrai.ts", { "../catalog": catalog }),
    "./igdb": {
      IgdbAdapter: class {
        id = "igdb";
        constructor(readKey) {
          this.readKey = readKey;
        }
        clearSession() {
          invalidatedWith.push(storage.get("rocket-provider-igdb") ?? null);
        }
      },
    },
  });
  const credentials = JSON.stringify({
    clientId: "client",
    clientSecret: "secret",
  });
  await vault.saveProviderCredential("igdb", credentials);
  assert.equal(await catalogAdapters.igdb.readKey(), credentials);
  assert.deepEqual(invalidatedWith, [credentials]);
  assert.equal(storage.get("rocket-provider-omdb"), "movie-key");
  await vault.saveProviderCredential("mdblist", "mdb-key");
  assert.equal(await catalogAdapters["mdblist-movie"].readKey(), "mdb-key");
  assert.equal(await catalogAdapters["mdblist-show"].readKey(), "mdb-key");
  await vault.deleteProviderCredential("igdb");
  assert.deepEqual(invalidatedWith, [credentials, null]);
  assert.equal(storage.has("rocket-provider-igdb"), false);
  await vault.saveProviderCredential("igdb", credentials);
  await vault.purgeProviderCredentials();
  assert.deepEqual(invalidatedWith, [credentials, null, credentials, null]);
  assert.equal(storage.size, 0);
});

const flush = () => new Promise((resolve) => setImmediate(resolve));
const controls = {
  "../../components/SetupButton": { SetupButton: "SetupButton" },
  "../../components/Icon": { Icon: "Icon" },
  "../../components/ActivityControls": {
    Action: "Action",
    ActivitySheet: "Sheet",
  },
};
const igdb = load("providers/igdb.ts", { "../catalog": catalog });
const find = (tree, label) =>
  nodes(tree).find(
    (node) =>
      node.props.onPress &&
      (node.props.label === label ||
        node.props.accessibilityLabel === label ||
        text(node).includes(label)),
  );
function press(tree, label) {
  const control = find(tree, label);
  assert.ok(control, `Missing action: ${label}`);
  assert.ok(!control.props.disabled, `Disabled: ${label}`);
  control.props.onPress();
}
function input(tree, label) {
  return nodes(tree).find(
    (node) =>
      node.type === "TextInput" && node.props.accessibilityLabel === label,
  ).props;
}
async function settings(vault = {}, native = {}, setup = false) {
  const ui = mount(
    "screens/ProviderIntegrationsScreen/ProviderIntegrationsScreen.tsx",
    "ProviderIntegrationsScreen",
    { setup },
    {
      ...controls,
      "./CredentialEditor": { CredentialEditor: "Editor" },
      "../../providerCredentials": {
        isProviderVaultAvailable: async () => true,
        getProviderCredential: async () => null,
        ...vault,
      },
    },
    { Platform: { OS: "android" }, ...native },
  );
  ui.render();
  await flush();
  return ui;
}

async function edit(ui, name, vault, native = {}) {
  press(ui.render(), name);
  const editor = mount(
    "screens/ProviderIntegrationsScreen/CredentialEditor.tsx",
    "CredentialEditor",
    nodes(ui.render()).find((node) => node.type === "Editor").props,
    {
      ...controls,
      "../../providerCredentials": vault,
      "../../providers/igdb": igdb,
    },
    { AppState: { addEventListener: () => ({ remove() {} }) }, ...native },
  );
  editor.render();
  await flush();
  return editor;
}

test("both setup sheets return to preferences and only a saved key changes its label", async () => {
  const ui = await settings({}, {}, true);
  assert.match(text(ui.render()), /Ready/);
  for (const [name, title] of [
    ["MDBList", "Movies & TV shows"],
    ["IGDB", "Games"],
  ]) {
    const form = await edit(ui, name, {});
    assert.equal(form.render().type, "Sheet");
    assert.equal(form.render().props.title, title);
    press(form.render(), "Set up later");
    assert.match(text(find(ui.render(), name)), /Set up/);
  }
  const form = await edit(ui, "MDBList", {
    saveProviderCredential: async () => {},
  });
  input(form.render(), "Personal API key").onChangeText("test");
  press(form.render(), "Save");
  await flush();
  assert.match(text(find(ui.render(), "MDBList")), /Saved/);
  assert.match(text(find(ui.render(), "IGDB")), /Set up/);
});

test("public catalogs have no credential controls even if secure storage fails", async () => {
  const reads = [];
  let available = false;
  const ui = await settings({
    isProviderVaultAvailable: async () => available,
    getProviderCredential: async (id) => {
      reads.push(id);
      return null;
    },
  });
  assert.match(text(ui.render()), /Secure storage is unavailable/);
  assert.match(text(ui.render()), /Books by title, author or ISBN/);
  assert.equal(find(ui.render(), "Tenrai"), undefined);
  assert.equal(find(ui.render(), "MDBList"), undefined);
  assert.deepEqual(reads, []);
  available = true;
  press(ui.render(), "Try again");
  ui.render();
  await flush();
  const tree = ui.render();
  assert.deepEqual(reads, ["mdblist", "igdb"]);
  assert.equal(find(tree, "Open Library"), undefined);
  assert.equal(find(tree, "Remove all credentials"), undefined);
  assert.match(text(find(tree, "MDBList")), /Set up/);
});

test("MDBList keeps a failed draft masked, blocks duplicate writes and shows saved status after success", async () => {
  const ui = await settings();
  let finish;
  const writes = [];
  const editor = await edit(ui, "MDBList", {
    saveProviderCredential: async (id, value) => {
      writes.push([id, value]);
      if (writes.length === 1) throw new Error("Storage failed");
      await new Promise((resolve) => {
        finish = resolve;
      });
    },
  });
  assert.equal(find(editor.render(), "Save").props.disabled, true);
  input(editor.render(), "Personal API key").onChangeText("  example-key  ");
  press(editor.render(), "Save");
  await flush();
  assert.match(text(editor.render()), /Couldn’t save/);
  assert.equal(
    input(editor.render(), "Personal API key").value,
    "  example-key  ",
  );
  assert.equal(
    input(editor.render(), "Personal API key").secureTextEntry,
    true,
  );
  const draft = editor.render();
  press(draft, "Save");
  press(draft, "Save");
  editor.render().props.onClose();
  assert.equal(writes.length, 2);
  assert.deepEqual(writes[1], ["mdblist", "example-key"]);
  assert.ok(nodes(ui.render()).some((node) => node.type === "Editor"));
  finish();
  await flush();
  assert.match(text(find(ui.render(), "MDBList")), /Saved/);
  assert.doesNotMatch(text(ui.render()), /example-key/);
  assert.ok(!nodes(ui.render()).some((node) => node.type === "Editor"));
});

test("IGDB validates both Twitch fields, conceals secrets on background and preserves the stored format", async () => {
  let changed;
  let saved;
  const ui = await settings();
  const editor = await edit(
    ui,
    "IGDB",
    {
      saveProviderCredential: async (id, value) => {
        saved = [id, JSON.parse(value)];
      },
    },
    {
      AppState: {
        addEventListener: (_, listener) => {
          changed = listener;
          return { remove() {} };
        },
      },
      Linking: {
        openURL: async () => {
          throw new Error("No browser");
        },
      },
    },
  );
  press(editor.render(), "Open Twitch Developer Console");
  await flush();
  assert.ok(
    nodes(editor.render()).some(
      (node) =>
        node.props.selectable &&
        text(node) === "https://dev.twitch.tv/console/apps",
    ),
  );
  input(editor.render(), "Twitch Client ID").onChangeText("client!");
  assert.equal(find(editor.render(), "Save").props.disabled, true);
  input(editor.render(), "Twitch Client Secret").onChangeText("secret123");
  press(editor.render(), "Show Twitch Client Secret");
  assert.equal(
    input(editor.render(), "Twitch Client Secret").secureTextEntry,
    false,
  );
  changed("background");
  assert.equal(
    input(editor.render(), "Twitch Client Secret").secureTextEntry,
    true,
  );
  press(editor.render(), "Save");
  assert.equal(saved, undefined);
  assert.match(text(editor.render()), /letters and numbers/);
  input(editor.render(), "Twitch Client ID").onChangeText(" client1 ");
  press(editor.render(), "Save");
  await flush();
  assert.deepEqual(saved, [
    "igdb",
    { clientId: "client1", clientSecret: "secret123" },
  ]);
  assert.match(text(find(ui.render(), "IGDB")), /Saved/);
});

test("closing a saved credential discards changes; confirmed removal only clears the chosen provider", async () => {
  let confirm;
  const native = {
    Alert: {
      alert: (_title, _message, actions) => {
        confirm = actions[1].onPress;
      },
    },
  };
  const removed = [];
  const vault = {
    getProviderCredential: async (id) =>
      id === "igdb"
        ? JSON.stringify({ clientId: "id", clientSecret: "secret" })
        : "key",
    deleteProviderCredential: async (id) => removed.push(id),
    purgeProviderCredentials: async () => removed.push("all"),
  };
  const ui = await settings(vault, native);
  const editor = await edit(ui, "IGDB", vault, native);
  assert.equal(
    input(editor.render(), "Twitch Client Secret").secureTextEntry,
    true,
  );
  assert.ok(find(editor.render(), "Save").props.disabled);
  input(editor.render(), "Twitch Client Secret").onChangeText("draft");
  editor.render().props.onClose();
  const reopened = await edit(ui, "IGDB", vault, native);
  assert.equal(
    input(reopened.render(), "Twitch Client Secret").value,
    "secret",
  );
  press(reopened.render(), "Remove credentials");
  assert.deepEqual(removed, []);
  confirm();
  await flush();
  assert.deepEqual(removed, ["igdb"]);
  assert.match(text(find(ui.render(), "IGDB")), /Set up/);
  assert.match(text(find(ui.render(), "MDBList")), /Saved/);
  press(ui.render(), "Remove all credentials");
  assert.deepEqual(removed, ["igdb"]);
  confirm();
  await flush();
  assert.deepEqual(removed, ["igdb", "all"]);
  assert.equal(find(ui.render(), "Remove all credentials"), undefined);
});

test("partial removal waits for pending deletes and refreshes the remaining saved providers", async () => {
  let finish;
  let confirm;
  const storage = new Map([
    ["rocket-provider-mdblist", "key"],
    ["rocket-provider-igdb", "credentials"],
  ]);
  const vault = load("providerCredentials.ts", {
    "expo-secure-store": {
      isAvailableAsync: async () => true,
      getItemAsync: async (key) => storage.get(key) ?? null,
      deleteItemAsync: async (key) => {
        if (key === "rocket-provider-mdblist") throw new Error("Unavailable");
        if (key === "rocket-provider-igdb") {
          await new Promise((resolve) => {
            finish = resolve;
          });
        }
        storage.delete(key);
      },
    },
  });
  const ui = await settings(vault, {
    Alert: {
      alert: (_, __, actions) => {
        confirm = actions[1].onPress;
      },
    },
  });
  press(ui.render(), "Remove all credentials");
  confirm();
  await flush();
  assert.ok(find(ui.render(), "MDBList").props.disabled);
  finish();
  await flush();
  ui.render();
  await flush();
  const tree = ui.render();
  assert.match(text(tree), /Couldn’t remove all credentials/);
  assert.match(text(find(tree, "IGDB")), /Set up/);
  assert.match(text(find(tree, "MDBList")), /Saved/);
  assert.equal(find(tree, "Remove all credentials").props.disabled, false);
});
