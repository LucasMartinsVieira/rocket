const assert = require("node:assert/strict");
const { test } = require("node:test");
const { mount, nodes, text } = require("./helpers/native-ui.cjs");

const backup = { version: 1, exportedAt: "2026-11-19T12:00:00.000Z" };
const file = { name: "rocket.json", backup };
const snapshot = { ...file, bytes: 1800, json: "{}" };
const entries = Array.from({ length: 20 }, (_, i) => ({
  id: String(i),
  title: `Title ${i}`,
  coverUri: `https://example.org/${i}.jpg`,
  type: "Movie",
}));
const counts = {
  titles: 12,
  lists: 2,
  journals: 4,
  plans: 2,
  ratings: 3,
  activities: 6,
  goals: 1,
};
class BackupFileError extends Error {
  constructor(kind) {
    super("Please choose another file.");
    this.kind = kind;
  }
}
function screen({ props, repository, files } = {}) {
  return mount(
    "screens/BackupRestoreScreen/BackupRestoreScreen.tsx",
    "BackupRestoreScreen",
    {
      entries,
      listCount: 3,
      onBack() {},
      onLibrary() {},
      onRestored() {},
      ...props,
    },
    {
      "react-native": {
        ActivityIndicator: "ActivityIndicator",
        Modal: "Modal",
        Pressable: "Pressable",
        ScrollView: "ScrollView",
        Text: "Text",
        View: "View",
        Platform: { OS: "android" },
        BackHandler: { addEventListener: () => ({ remove() {} }) },
      },
      "../../backup": {
        BACKUP_VERSION: 1,
        BackupFileError,
        snapshotCounts: () => counts,
      },
      "../../backupFiles": {
        canSaveBackup: true,
        pickBackupFile: async () => file,
        prepareBackupFile: () => snapshot,
        saveBackupFile: async () => true,
        ...files,
      },
      "../../repositories/backupRepository": {
        backupRepository: {
          exportSnapshot: async () => backup,
          replaceLibrary: async () => {},
          ...repository,
        },
      },
      "../../components/Icon": { Icon: "Icon" },
      "../../components/MediaUI": {
        Cover: "Cover",
        isUsableImageUrl: (uri) => uri.startsWith("https://"),
      },
      "../../components/ActivityControls": { ActivitySheet: "ActivitySheet" },
    },
  );
}
const findAction = (tree, label) =>
  nodes(tree).find(
    (node) =>
      node.props.onPress &&
      (node.props.label === label || node.props.accessibilityLabel === label),
  );
const action = (tree, label) => {
  const control = findAction(tree, label);
  assert.ok(control, `Missing action: ${label}`);
  assert.notEqual(control.props.disabled, true);
  control.props.onPress();
};
const flush = () => new Promise((resolve) => setImmediate(resolve));

test("the library preview uses saved covers and opens a reviewable export before saving", async () => {
  let saves = 0;
  const ui = screen({
    props: { goalCount: 1 },
    files: {
      saveBackupFile: async () => {
        saves++;
        return true;
      },
    },
  });
  const home = ui.render();
  assert.match(text(home), /20 titles, 3 lists, 1 goal/);
  assert.match(text(home), /unencrypted/);
  assert.deepEqual(
    nodes(home)
      .filter((node) => node.type === "Cover")
      .map((node) => node.props.uri),
    entries.slice(0, 5).map((entry) => entry.coverUri),
  );
  assert.equal(findAction(home, "Backup contents"), undefined);
  action(home, "Export backup file");
  await flush();
  const sheet = ui.render();
  assert.match(
    text(sheet),
    /Provider credentials, app settings, and image files are excluded/,
  );
  assert.equal(
    findAction(sheet, "Backup contents").props.accessibilityState.expanded,
    false,
  );
  action(sheet, "Backup contents");
  const expanded = ui.render();
  assert.equal(
    findAction(expanded, "Backup contents").props.accessibilityState.expanded,
    true,
  );
  assert.ok(nodes(expanded).some((node) => node.props.counts === counts));
  nodes(expanded)
    .find((node) => node.type === "ActivitySheet")
    .props.onClose();
  assert.equal(findAction(ui.render(), "Save backup file"), undefined);
  assert.equal(saves, 0);
});

test("coverless entries stay in the count and only usable artwork appears in the preview", () => {
  const noCover = { ...entries[0], coverUri: "" };
  const badLink = { ...entries[1], coverUri: "invalid" };
  const ui = screen({ props: { entries: [noCover, badLink] } });
  const home = ui.render();
  assert.match(text(home), /2 titles/);
  assert.ok(!nodes(home).some((node) => node.type === "Cover"));
  assert.ok(nodes(home).some((node) => node.props.name === "library"));
  const mixed = ui.render({ entries: [noCover, badLink, entries[2]] });
  assert.match(text(mixed), /3 titles/);
  assert.deepEqual(
    nodes(mixed)
      .filter((node) => node.type === "Cover")
      .map((node) => node.props.uri),
    [entries[2].coverUri],
  );
});

test("goals alone count as a library and require replacement confirmation", async () => {
  const ui = screen({ props: { entries: [], listCount: 0, goalCount: 1 } });
  const home = ui.render();
  assert.match(text(home), /0 titles, 0 lists, 1 goal/);
  assert.ok(!nodes(home).some((node) => node.type === "Cover"));
  action(home, "Restore from file");
  await flush();
  assert.ok(findAction(ui.render(), "Back up current library first"));
  action(ui.render(), "Continue to restore");
  assert.ok(findAction(ui.render(), "Replace library"));
});

test("restore validates and previews first, cancel never writes, actual success follows progress", async () => {
  let finish;
  let writes = 0;
  let restored = 0;
  const ui = screen({
    props: {
      onRestored: (selected) => {
        assert.equal(selected, backup);
        restored++;
      },
    },
    repository: {
      replaceLibrary: () => {
        writes++;
        return new Promise((resolve) => {
          finish = resolve;
        });
      },
    },
  });
  action(ui.render(), "Restore from file");
  await flush();
  const preview = ui.render();
  const contents = nodes(preview).find(
    (node) => node.props.title === "In this backup",
  );
  assert.deepEqual(contents?.props.counts, counts);
  assert.ok(nodes(preview).some((node) => node.props.name === file.name));
  action(preview, "Continue to restore");
  assert.match(text(ui.render()), /On this device now\s+20 titles, 3 lists/);
  assert.match(text(ui.render()), /After restore\s+12 titles, 2 lists/);
  action(ui.render(), "Cancel");
  assert.equal(writes, 0);
  action(ui.render(), "Continue to restore");
  action(ui.render(), "Replace library");
  assert.match(text(ui.render()), /Restoring library/);
  assert.equal(writes, 1);
  assert.equal(restored, 0);
  finish();
  await flush();
  assert.ok(
    nodes(ui.render()).some((node) => node.props.title === "Library restored"),
  );
  assert.equal(restored, 1);
});

test("a failed restore offers retry and an invalid or cancelled picker never replaces the library", async () => {
  let next = null;
  let writes = 0;
  const ui = screen({
    props: {
      entries: [],
      listCount: 0,
      onRestored: () => assert.fail("Failed restore committed"),
    },
    files: {
      pickBackupFile: async () => {
        if (next instanceof Error) throw next;
        return next;
      },
    },
    repository: {
      replaceLibrary: async () => {
        writes++;
        throw new Error("Write failed");
      },
    },
  });
  assert.match(text(ui.render()), /Your library is empty/);
  action(ui.render(), "Select backup file…");
  await flush();
  next = new BackupFileError("version");
  action(ui.render(), "Select backup file…");
  await flush();
  assert.equal(writes, 0);
  assert.equal(
    nodes(ui.render()).some(
      (node) => node.props.title === "Unsupported backup version",
    ),
    true,
  );
  next = file;
  action(ui.render(), "Choose another file");
  await flush();
  action(ui.render(), "Continue to restore");
  action(ui.render(), "Restore library");
  await flush();
  assert.equal(writes, 1);
  assert.match(text(ui.render()), /Your current library hasn’t changed\./);
  action(ui.render(), "Review backup again");
  action(ui.render(), "Continue to restore");
});

test("canceling a recovery save keeps the sheet open; saving returns to the restore preview", async () => {
  let save = false;
  const ui = screen({
    files: {
      saveBackupFile: async (value) => {
        assert.equal(value, snapshot);
        return save;
      },
    },
    repository: {
      replaceLibrary: async () => assert.fail("Export triggered restore"),
    },
  });
  action(ui.render(), "Restore from file");
  await flush();
  action(ui.render(), "Back up current library first");
  await flush();
  action(ui.render(), "Save backup file");
  await flush();
  assert.doesNotMatch(text(ui.render()), /Backup saved/);
  save = true;
  action(ui.render(), "Save backup file");
  await flush();
  assert.match(text(ui.render()), /Backup saved to your selected folder/);
  action(ui.render(), "Continue to restore");
});
