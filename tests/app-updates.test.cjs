const assert = require("node:assert/strict");
const { test } = require("node:test");
const { load } = require("./helpers/catalog-module.cjs");
const { mount, nodes, text } = require("./helpers/native-ui.cjs");

const releases = "https://github.com/LucasMartinsVieira/rocket/releases";
const flush = () => new Promise(setImmediate);

function release(version, overrides = {}) {
  const name = `rocket-v${version}-android.apk`;
  return {
    tag_name: `v${version}`,
    draft: false,
    prerelease: false,
    body: `# Rocket v${version}\n\n- **Release notes**`,
    assets: [
      {
        name,
        state: "uploaded",
        size: 1024,
        browser_download_url: `${releases}/download/v${version}/${name}`,
      },
    ],
    ...overrides,
  };
}

function updates(fetch, timers = {}) {
  return load(
    "appUpdates.ts",
    {},
    {
      AbortController,
      TypeError,
      fetch,
      setTimeout,
      clearTimeout,
      ...timers,
    },
  );
}

test("selects the highest stable version with a matching uploaded official APK", async () => {
  const invalid = release("5.0.0");
  const asset = invalid.assets[0];
  const pages = [
    [
      release("6.0.0", { draft: true }),
      release("6.1.0", { prerelease: true }),
      release("7.0.0-rc.1"),
      release("5.1.0", { assets: [] }),
      ...[
        { name: "unrelated.apk" },
        { state: "starter" },
        { size: 0 },
        { browser_download_url: "https://example.com/rocket.apk" },
      ].map((change) => ({ ...invalid, assets: [{ ...asset, ...change }] })),
      release("1.9.2"),
    ],
    [null, {}, release("1.10.0"), release("1.9.3")],
  ];
  const api = updates(async (url, options) => {
    const page = Number(new URL(url).searchParams.get("page"));
    assert.equal(
      url,
      `https://api.github.com/repos/LucasMartinsVieira/rocket/releases?per_page=30&page=${page}`,
    );
    assert.equal(options.credentials, "omit");
    return Response.json(pages[page - 1], {
      headers: page === 1 ? { link: '<https://example.com>; rel="next"' } : {},
    });
  });
  const { release: found } = await api.checkForUpdate("1.9.8");
  assert.equal(found.version, "1.10.0");
  assert.equal(found.notes, "• Release notes");
  assert.equal(api.releaseUrl(found.version), `${releases}/tag/v1.10.0`);
  assert.equal((await api.checkForUpdate("1.10.0")).release, null);
  assert.equal((await api.checkForUpdate("2.0.0")).release, null);
});

test("unavailable, invalid and interrupted responses never report up to date", async () => {
  for (const response of [
    Response.json([], { status: 403 }),
    Response.json({}),
    Response.json([release("2.0.0", { assets: [] })]),
    new Response("invalid JSON"),
  ]) {
    const api = updates(async () => response);
    assert.match((await api.checkForUpdate("1.4.0")).error, /Try again/);
  }
  const api = updates(
    async (_, { signal }) => {
      signal.throwIfAborted();
    },
    { setTimeout: (abort) => abort() },
  );
  assert.match((await api.checkForUpdate("1.4.0")).error, /timed out/);
});

function device(fetch, storage = new Map(), application = {}) {
  const api = updates(fetch);
  const repository = load("repositories/updateRepository.ts", {
    "../appUpdates": api,
    "expo-sqlite/kv-store": {
      __esModule: true,
      default: {
        getItem: async (key) => storage.get(key) ?? null,
        getAllKeys: async () => [...storage.keys()],
        setItem: async (key, value) => storage.set(key, value),
      },
    },
  });
  let listener;
  const hook = mount(
    "useAppUpdates.ts",
    "useAppUpdates",
    { libraryReady: false },
    {
      "./appUpdates": api,
      "./repositories/updateRepository": repository,
      "expo-application": {
        applicationId: "com.personal.rocket",
        nativeApplicationVersion: "1.4.0",
        nativeBuildVersion: "12",
        ...application,
      },
    },
    {
      Platform: { OS: "android" },
      AppState: {
        addEventListener: (_, callback) => {
          listener = callback;
          return {
            remove: () => {
              listener = null;
            },
          };
        },
      },
    },
  );
  return {
    ...hook,
    resume: () => listener("active"),
    async open() {
      hook.render({ libraryReady: true });
      await flush();
      hook.render();
      await flush();
      return hook.render();
    },
  };
}

test("checks after Library opens, caches across restarts and dismisses only that version", async () => {
  const storage = new Map();
  let calls = 0;
  let version = "1.5.0";
  const fetch = async () => {
    calls++;
    return Response.json([release(version)]);
  };
  const first = device(fetch, storage);
  first.render();
  await flush();
  assert.equal(calls, 0);
  assert.equal((await first.open()).noticeVersion, version);
  first.resume();
  first.unmount();
  const second = device(fetch, storage);
  assert.equal((await second.open()).noticeVersion, version);
  assert.equal(calls, 1);
  second.render().dismiss();
  assert.equal(second.render().noticeVersion, null);
  second.unmount();
  const third = device(fetch, storage);
  assert.equal((await third.open()).noticeVersion, null);
  await third.render().check();
  assert.equal(calls, 2);
  assert.equal(third.render().noticeVersion, null);
  assert.equal(third.render().release.version, version);
  version = "1.6.0";
  await third.render().check();
  assert.equal(third.render().noticeVersion, version);
  third.unmount();
  const upgraded = device(fetch, storage, {
    nativeApplicationVersion: version,
  });
  assert.equal((await upgraded.open()).release, null);
  assert.equal(calls, 3);
  storage.set(
    "updates.lastCheck",
    JSON.stringify({ checkedAt: Date.now() - 86400001, release: null }),
  );
  await device(fetch, storage).open();
  assert.equal(calls, 4);
});

test("manual checks can retry offline errors and rapid taps share a request", async () => {
  let calls = 0;
  const app = device(async () => {
    if (++calls < 3) throw new TypeError("Network request failed");
    return Response.json([release("1.4.0")]);
  });
  const initial = await app.open();
  assert.equal(initial.feedback, null);
  assert.equal(initial.lastCheckedAt, null);
  const pending = initial.check();
  initial.check();
  assert.equal(app.render().checking, true);
  assert.equal(calls, 2);
  await pending;
  assert.match(app.render().feedback.message, /offline/);
  assert.equal(app.render().lastCheckedAt, null);
  await app.render().check();
  assert.equal(app.render().feedback.kind, "current");
  assert.ok(app.render().lastCheckedAt > 0);
  assert.equal(app.render().checking, false);
});

test("a withdrawn release does not bring back a previously dismissed notice", async () => {
  const storage = new Map([["updates.dismissedVersion", "1.5.0"]]);
  let version = "1.5.1";
  const fetch = async () => Response.json([release(version)]);
  const app = device(fetch, storage);
  assert.equal((await app.open()).noticeVersion, "1.5.1");
  app.render().dismiss();

  version = "1.6.0";
  await app.render().check();
  assert.equal(app.render().noticeVersion, "1.6.0");
  app.render().dismiss();
  version = "1.5.1";
  await app.render().check();
  app.unmount();

  const reopened = device(fetch, storage);
  const state = await reopened.open();
  assert.equal(state.release.version, "1.5.1");
  assert.equal(state.noticeVersion, null);
  version = "1.5.0";
  await reopened.render().check();
  assert.equal(reopened.render().release.version, "1.5.0");
  assert.equal(reopened.render().noticeVersion, null);
});

test("Last checked survives restarts and failed automatic and manual checks", async () => {
  const storage = new Map();
  const online = async () => Response.json([release("1.4.0")]);
  const initial = await device(online, storage).open();
  assert.ok(initial.lastCheckedAt > 0);
  const cached = await device(online, storage).open();
  assert.equal(cached.lastCheckedAt, initial.lastCheckedAt);

  const previous = Date.now() - 2 * 86400000;
  storage.set(
    "updates.lastCheck",
    JSON.stringify({
      attemptedAt: previous,
      lastCheckedAt: previous,
      release: { version: "1.5.0", notes: "Cached notes" },
    }),
  );
  let attempts = 0;
  const offline = async () => {
    attempts++;
    throw new TypeError("Offline");
  };
  const app = device(offline, storage);
  const cachedRelease = await app.open();
  assert.equal(cachedRelease.lastCheckedAt, previous);
  assert.equal(cachedRelease.noticeVersion, "1.5.0");
  await app.render().check();
  assert.equal(app.render().lastCheckedAt, previous);
  const reopened = device(online, storage);
  const retained = await reopened.open();
  assert.equal(retained.lastCheckedAt, previous);
  assert.equal(retained.noticeVersion, "1.5.0");
  assert.equal(retained.release.notes, "Cached notes");
  assert.equal(attempts, 2);
  await reopened.render().check();
  assert.ok(reopened.render().lastCheckedAt > previous);
  assert.equal(reopened.render().release, null);
});

test("a backward clock correction allows a retry without losing the last successful check", async () => {
  const previous = Date.now() + 3600000;
  const storage = new Map([
    [
      "updates.lastCheck",
      JSON.stringify({
        attemptedAt: previous,
        lastCheckedAt: previous,
        release: null,
      }),
    ],
  ]);
  let attempts = 0;
  const offline = async () => {
    attempts++;
    throw new TypeError("Offline");
  };
  const app = device(offline, storage);
  assert.equal((await app.open()).lastCheckedAt, previous);
  app.unmount();
  const reopened = await device(offline, storage).open();
  assert.equal(reopened.lastCheckedAt, previous);
  assert.equal(attempts, 1);
});

test("Expo Go never reports the host version as Rocket's installed version", async () => {
  let calls = 0;
  const app = device(() => calls++, new Map(), {
    applicationId: "host.exp.exponent",
  });
  const state = await app.open();
  assert.equal(state.supported, false);
  assert.equal(state.installedVersion, null);
  assert.equal(calls, 0);
});

function releaseNotes(notes) {
  return mount(
    "screens/AboutScreen/AboutScreen.tsx",
    "ReleaseNotes",
    { notes },
    {
      "../../appUpdates": updates(),
      "../../components/Icon": { Icon: "Icon" },
    },
  );
}

test("release notes use six rendered lines across bullets and expand inline", () => {
  const screen = releaseNotes("• First\n• Second\n• Third\n• Fourth");
  const rows = () =>
    nodes(screen.render()).filter((node) => node.props.selectable);
  const toggle = () =>
    nodes(screen.render()).find((node) => node.type === "Pressable");
  const measure = (index, count) => {
    const probe = nodes(screen.render()).filter(
      (node) => node.props.onTextLayout,
    )[index];
    probe.props.onTextLayout({ nativeEvent: { lines: Array(count) } });
  };
  assert.equal(toggle(), undefined);
  measure(0, 3);
  assert.equal(toggle(), undefined);
  measure(1, 4);
  assert.deepEqual(rows().map(text), ["First", "Second"]);
  assert.equal(rows()[1].props.numberOfLines, 3);
  assert.equal(toggle().props.accessibilityState.expanded, false);
  assert.match(text(toggle()), /Show more/);
  toggle().props.onPress();
  assert.deepEqual(rows().map(text), ["First", "Second", "Third", "Fourth"]);
  assert.ok(rows().every((row) => row.props.numberOfLines === undefined));
  assert.equal(toggle().props.accessibilityState.expanded, true);
  assert.match(text(toggle()), /Show less/);
  toggle().props.onPress();
  assert.equal(rows().length, 2);
  measure(1, 1);
  assert.equal(toggle(), undefined);
  assert.equal(rows().length, 4);
});

test("release notes handle one long paragraph, many short lines and empty notes", () => {
  const paragraph = releaseNotes("A long paragraph");
  nodes(paragraph.render())
    .find((node) => node.props.onTextLayout)
    .props.onTextLayout({
      nativeEvent: { lines: Array(7) },
    });
  assert.match(text(paragraph.render()), /Show more/);
  const many = releaseNotes("one\ntwo\nthree\nfour\nfive\nsix\nseven");
  assert.doesNotMatch(text(many.render()), /seven/);
  nodes(many.render())
    .find((node) => node.type === "Pressable")
    .props.onPress();
  assert.match(text(many.render()), /seven/);
  const empty = text(releaseNotes("\n---\n").render());
  assert.match(empty, /No release notes/);
  assert.doesNotMatch(empty, /Show more/);
});

test("About shows the native version, notes and a copyable URL if opening GitHub fails", async () => {
  const app = device(async () => Response.json([release("1.5.0")]));
  const state = await app.open();
  const opened = [];
  const about = mount(
    "screens/AboutScreen/AboutScreen.tsx",
    "AboutScreen",
    { updates: state },
    {
      "../../appUpdates": updates(),
      "../../components/Icon": { Icon: "Icon" },
      "../../../assets/icon.png": 1,
    },
    {
      Linking: {
        openURL: async (url) => {
          opened.push(url);
          throw new Error("No browser");
        },
      },
    },
  );
  const tree = about.render();
  assert.match(text(tree), /1\.4\.0.*build 12/);
  assert.match(text(tree), /1\.5\.0 is available/);
  const checked = new Date(state.lastCheckedAt).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  assert.match(text(tree), /Last checked:/);
  assert.ok(text(tree).includes(checked));
  const notes = nodes(tree).find((node) => node.props.notes);
  assert.match(
    text(releaseNotes(notes.props.notes).render()),
    /•\s+Release notes/,
  );
  const link = nodes(tree).find(
    (node) =>
      node.props.accessibilityRole === "link" &&
      text(node).includes("View release on GitHub"),
  );
  link.props.onPress();
  await flush();
  assert.deepEqual(opened, [`${releases}/tag/v1.5.0`]);
  assert.ok(text(about.render()).includes(opened[0]));
  const current = about.render({
    updates: { ...state, release: null, feedback: { kind: "current" } },
  });
  assert.match(text(current), /Rocket is up to date/);
  assert.doesNotMatch(text(current), /View release on GitHub|Copy the link/);
  const never = about.render({
    updates: { ...state, lastCheckedAt: null, release: null },
  });
  assert.match(text(never), /Last checked:\s+Never/);
  const resources = nodes(current).filter(
    (node) => node.props.accessibilityRole === "link",
  );
  for (const resource of resources) resource.props.onPress();
  await flush();
  assert.deepEqual(opened.slice(1), [
    "https://lucasmartinsvieira.github.io/rocket/docs.html",
    "https://github.com/LucasMartinsVieira/rocket",
  ]);
});
