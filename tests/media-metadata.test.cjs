const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const { DatabaseSync } = require("node:sqlite");
const ts = require("typescript");
const { mountApp } = require("./helpers/app.cjs");
const { nodes } = require("./helpers/native-ui.cjs");

function createLoader(dependencies = {}) {
  const modules = new Map();
  function load(file) {
    if (modules.has(file)) return modules.get(file);
    const exports = {};
    modules.set(file, exports);
    const code = ts.transpileModule(
      fs.readFileSync(path.join(__dirname, "../src", file), "utf8"),
      { compilerOptions: { module: ts.ModuleKind.CommonJS } },
    ).outputText;
    vm.runInNewContext(code, {
      exports,
      require: (name) => {
        if (name.startsWith(".")) {
          return load(path.join(path.dirname(file), `${name}.ts`));
        }
        assert.ok(
          Object.hasOwn(dependencies, name),
          `Unexpected module: ${name}`,
        );
        return dependencies[name];
      },
      console,
    });
    return exports;
  }
  return load;
}
const load = createLoader();
const model = load("model.ts");
const backup = load("backup.ts");
const goals = load("goals.ts");

function openDatabase(native, onOpen = () => {}) {
  const connection = {
    execAsync: async (sql) => native.exec(sql),
    getAllAsync: async (sql, ...params) => native.prepare(sql).all(...params),
    getFirstAsync: async (sql, ...params) =>
      native.prepare(sql).get(...params) ?? null,
    runAsync: async (sql, ...params) => native.prepare(sql).run(...params),
    withTransactionAsync: async (task) => {
      native.exec("BEGIN");
      try {
        await task();
        native.exec("COMMIT");
      } catch (error) {
        native.exec("ROLLBACK");
        throw error;
      }
    },
  };
  const loadRepository = createLoader({
    "expo-sqlite": {
      openDatabaseAsync: async (filename) => {
        onOpen(filename);
        return {
          ...connection,
          withExclusiveTransactionAsync: (task) =>
            connection.withTransactionAsync(() => task(connection)),
        };
      },
    },
  });
  return {
    ...loadRepository("repositories/entryRepository.ts"),
    ...loadRepository("repositories/listRepository.ts"),
    ...loadRepository("repositories/journalRepository.ts"),
    ...loadRepository("repositories/backupRepository.ts"),
    ...loadRepository("repositories/calendarPlanRepository.ts"),
    ...loadRepository("repositories/activityRepository.ts"),
    ...loadRepository("repositories/goalRepository.ts"),
    ...loadRepository("repositories/setupRepository.ts"),
  };
}

test("setup resumes on fresh installs and never repeats after completion or an upgrade", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const setup = () => openDatabase(db).setupRepository;
  assert.equal(await setup().load(), "welcome");
  for (const step of ["preferences", "title", "preferences"]) {
    await setup().save(step);
    assert.equal(await setup().load(), step);
  }
  await setup().save(null);
  assert.equal(await setup().load(), null);
  // Simulate the schema immediately before this release, with an empty shelf.
  db.exec("DROP TABLE pending_setup");
  assert.equal(await setup().load(), null);
  const { entryRepository } = openDatabase(db);
  await entryRepository.save({ ...model.emptyDraft(), title: "Saved" });
  db.exec("DROP TABLE pending_setup");
  assert.equal(await setup().load(), null);
  assert.equal((await entryRepository.list())[0].title, "Saved");
  db.exec("DELETE FROM media_entries");
  assert.equal(await setup().load(), null);
});

test("restoring even an empty snapshot completes setup only on commit", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const { setupRepository, backupRepository } = openDatabase(db);
  const snapshot = await backupRepository.exportSnapshot();
  assert.equal(await setupRepository.load(), "welcome");
  db.exec(
    "CREATE TRIGGER fail_restore BEFORE DELETE ON pending_setup BEGIN SELECT RAISE(ABORT,'failed'); END",
  );
  await assert.rejects(backupRepository.replaceLibrary(snapshot));
  assert.equal(await setupRepository.load(), "welcome");
  db.exec("DROP TRIGGER fail_restore");
  await backupRepository.replaceLibrary(snapshot);
  assert.equal(await openDatabase(db).setupRepository.load(), null);
});

test("a new list appears with its saved order even when created from a different filtered view", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const { entryRepository, listRepository } = openDatabase(db);
  const first = await entryRepository.save({
    ...model.emptyDraft(),
    type: "Book",
    title: "First",
  });
  const second = await entryRepository.save({
    ...model.emptyDraft(),
    type: "Book",
    title: "Second",
  });
  const app = await mountApp({ entryRepository, listRepository });
  t.after(() => app.unmount());
  const screen = (type) =>
    nodes(app.render()).find((node) => node.type === type).props;
  nodes(app.render())
    .find((node) => node.props.label === "LISTS")
    .props.onPress();
  screen("ListsScreen").setSearch("movie night");
  screen("ListsScreen").setTypeFilter("Movie");
  nodes(app.render())
    .find((node) => node.props.accessibilityLabel === "New list")
    .props.onPress();
  const create = screen("CreateListScreen");
  assert.equal(create.initialType, "Movie");
  assert.equal(
    await create.onCreate(
      "Travel",
      "Book",
      "",
      "Dusk",
      [second, first],
      "book",
    ),
    null,
  );
  create.onCancel();
  const lists = screen("ListsScreen");
  assert.equal(lists.search, "");
  assert.equal(lists.typeFilter, "Book");
  const [saved] = lists.lists;
  assert.equal(saved.name, "Travel");
  assert.deepEqual(Array.from(lists.order[saved.id]), [second, first]);
  lists.onOpen(saved);
  await screen("ListViewScreen").onReorder([first, second]);
  nodes(app.render())
    .find((node) => node.props.accessibilityLabel === "Back to lists")
    .props.onPress();
  assert.deepEqual(Array.from(screen("ListsScreen").order[saved.id]), [
    first,
    second,
  ]);
});

test("editing and clearing a personal rating refreshes the sorted Library", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const { entryRepository } = openDatabase(db);
  const first = await entryRepository.save({
    ...model.emptyDraft(),
    title: "First",
    rating: 3,
  });
  const other = await entryRepository.save({
    ...model.emptyDraft(),
    title: "Other",
  });
  const app = await mountApp({ entryRepository });
  t.after(() => app.unmount());
  const screen = (type) =>
    nodes(app.render()).find((node) => node.type === type).props;
  const ratings = () =>
    Array.from(screen("LibraryScreen").entries, ({ id, rating }) => [
      id,
      rating,
    ]);
  screen("LibraryScreen").setLibrarySort("Highest rated");
  screen("LibraryScreen").onOpen(
    screen("LibraryScreen").entries.find(({ id }) => id === other),
  );
  await screen("EntryDetails").onChangeRating(5);
  assert.deepEqual(ratings(), [
    [other, 5],
    [first, 3],
  ]);
  await screen("EntryDetails").onChangeRating(null);
  assert.deepEqual(ratings(), [
    [first, 3],
    [other, null],
  ]);
});

test("saving a note from details preserves the journal, history and membership order", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const {
    entryRepository,
    journalRepository,
    listRepository,
    activityRepository,
  } = openDatabase(db);
  const draft = {
    ...model.emptyDraft(),
    title: "First",
    status: "Completed",
    rating: 4,
  };
  const id = await entryRepository.save(draft);
  const other = await entryRepository.save({ ...draft, title: "Second" });
  await listRepository.create("Shelf", "Anime", "", "Dusk", [id, other]);
  await journalRepository.create(id, "Journal");
  const before = await activityRepository.list();
  const links = () =>
    db.prepare("SELECT * FROM entry_lists ORDER BY media_id").all();
  const order = links();
  const app = await mountApp({ entryRepository, activityRepository });
  t.after(() => app.unmount());
  const screen = (type) =>
    nodes(app.render()).find((node) => node.type === type).props;
  const library = screen("LibraryScreen");
  library.onOpen(library.entries.find((item) => item.id === id));
  await screen("EntryDetails").onSaveNote("  Edited note  ");
  assert.equal(screen("EntryDetails").detailEntry.note, "Edited note");
  const saved = (await entryRepository.list()).find((item) => item.id === id);
  assert.equal(saved.note, "Edited note");
  assert.equal(saved.rating, 4);
  await screen("EntryDetails").onSaveNote("");
  assert.equal(screen("EntryDetails").detailEntry.note, "");
  assert.deepEqual(links(), order);
  assert.deepEqual(await activityRepository.list(), before);
  assert.equal((await journalRepository.listForEntry(id))[0].body, "Journal");
});

test("activity migration runs once, including completed titles without dates and planned titles with dates", async () => {
  const native = new DatabaseSync(":memory:");
  try {
    const app = openDatabase(native);
    const dated = await app.entryRepository.save({
      ...model.emptyDraft(),
      title: "Earlier",
      status: "Completed",
      startDate: "2024-01-11",
      endDate: "2024-02-12",
    });
    const unknown = await app.entryRepository.save({
      ...model.emptyDraft(),
      title: "No dates",
      status: "Completed",
    });
    await app.entryRepository.save({
      ...model.emptyDraft(),
      title: "Not completed",
      endDate: "2024-02-12",
    });
    native.exec("DROP TABLE media_activities; DROP TABLE goals;");
    const upgraded = openDatabase(native);
    const rows = await upgraded.activityRepository.list();
    assert.equal(rows.length, 2);
    assert.equal(
      rows.find((row) => row.mediaId === dated).startDate,
      "2024-01-11",
    );
    assert.equal(
      rows.find((row) => row.mediaId === dated).endDate,
      "2024-02-12",
    );
    const undated = rows.find((row) => row.mediaId === unknown);
    assert.equal(undated.endDate, null);
    const snapshot = await upgraded.backupRepository.exportSnapshot();
    const old = backup.validateBackup({
      ...snapshot,
      version: 5,
      goals: undefined,
      activities: undefined,
    });
    assert.equal(old.activities.length, 2);
    assert.equal(old.goals.length, 0);
    await upgraded.activityRepository.save(undated, true);
    const restarted = openDatabase(native);
    assert.equal((await restarted.activityRepository.list()).length, 1);
    assert.equal((await restarted.entryRepository.list()).length, 3);
    await restarted.backupRepository.replaceLibrary(old);
    assert.equal((await restarted.activityRepository.list()).length, 2);
  } finally {
    native.close();
  }
});

test("pause, replay, completion, correction and manual history preserve independent playthroughs", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    const {
      entryRepository: titles,
      activityRepository: log,
      goalRepository: targets,
      backupRepository: files,
    } = openDatabase(db);
    const id = await titles.save({
      ...model.emptyDraft(),
      title: "Game",
      type: "Game",
      note: "Personal",
    });
    const goal = await targets.save({
      mediaType: "Game",
      period: "Quarter",
      target: 2,
      startDate: "2026-01-01",
      endDate: "2026-03-31",
      includeRepeats: true,
    });
    const progress = async (includeRepeats = true) =>
      goals.goalProgress(
        { ...goal, includeRepeats },
        goals.completions(await titles.list(), await log.list()),
        "2026-04-01",
      );
    await titles.setStatus(id, "In Progress", {
      startDate: "2025-12-12",
      endDate: null,
    });
    await titles.setStatus(id, "Paused");
    await titles.setStatus(id, "In Progress");
    const first = (await log.list())[0];
    assert.equal(first.startDate, "2025-12-12");
    await titles.save({
      ...(await titles.list())[0],
      status: "Completed",
      endDate: "2026-01-01",
    });
    await titles.setStatus(id, "Revisiting");
    const ongoing = (await log.list()).find((a) => a.current);
    assert.equal(ongoing.startDate, null);
    assert.equal(ongoing.endDate, null);
    assert.notEqual(ongoing.id, first.id);
    assert.equal((await progress()).items.length, 1);
    await titles.setStatus(id, "Paused");
    await titles.setStatus(id, "Revisiting");
    await titles.setStatus(id, "Completed", {
      startDate: "2026-03-31",
      endDate: "2026-03-31",
    });
    await titles.setStatus(id, "Completed");
    assert.equal((await log.list()).length, 2);
    assert.equal((await progress()).achieved, true);
    assert.equal((await progress(false)).items.length, 1);
    await titles.setStatus(
      id,
      "In Progress",
      { startDate: "2026-03-31", endDate: null },
      true,
    );
    assert.equal((await log.list()).find((a) => a.current).id, ongoing.id);
    assert.equal((await progress()).items.length, 1);
    await log.save({ mediaId: id, startDate: null, endDate: "2026-02-01" });
    assert.equal((await titles.list())[0].status, "In Progress");
    assert.equal((await progress()).items.length, 2);
    await log.save({ ...ongoing, startDate: "2026-03-30" });
    assert.equal((await titles.list())[0].startDate, "2026-03-30");
    await assert.rejects(
      log.save({ ...first, startDate: "2027-01-01", endDate: "2026-01-01" }),
    );
    await targets.save({ ...goal, includeRepeats: false, target: 3 });
    const snapshot = await files.exportSnapshot();
    assert.equal(snapshot.goals.length, 1);
    assert.equal(snapshot.goals[0].includeRepeats, false);
    assert.equal(snapshot.activities.length, 3);
    await targets.remove(goal.id);
    assert.equal((await log.list()).length, 3);
    assert.equal((await titles.list())[0].note, "Personal");
    await titles.remove(id);
    assert.equal((await log.list()).length, 0);
    await files.replaceLibrary(backup.parseBackup(JSON.stringify(snapshot)));
    assert.equal((await progress()).items.length, 2);
    assert.equal((await targets.list())[0].target, 3);
    await log.save(first, true);
    assert.equal((await progress()).items.length, 1);
    await titles.remove(id);
    assert.equal((await targets.list()).length, 1);
    assert.equal((await progress()).items.length, 0);
  } finally {
    db.close();
  }
});

test("a new book saves its latest read once alongside dated and undated history", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const { entryRepository, activityRepository, backupRepository } =
    openDatabase(db);
  const id = await entryRepository.save({
    ...model.emptyDraft(),
    type: "Book",
    title: "Three reads",
    status: "Completed",
    startDate: "2024-05-03",
    endDate: "2024-05-10",
    pastCompletions: [
      { startDate: null, endDate: "2024-01-01" },
      { startDate: null, endDate: null },
    ],
  });
  const [entry] = await entryRepository.list();
  assert.equal(entry.id, id);
  assert.equal(entry.endDate, "2024-05-10");
  const records = await activityRepository.list();
  assert.equal(records.length, 3);
  assert.equal(records.filter((item) => item.current).length, 1);
  assert.equal(records.find((item) => item.current).endDate, entry.endDate);
  assert.ok(
    records.every((item) => item.mediaId === id && item.state === "Completed"),
  );
  assert.equal(records.filter((item) => !item.endDate).length, 1);
  const goal = {
    mediaType: "Book",
    target: 3,
    ...goals.periodRange("Year", "2024-01-01"),
  };
  for (const includeRepeats of [true, false]) {
    const result = goals.goalProgress(
      { ...goal, includeRepeats },
      goals.completions([entry], records),
      "2024-12-31",
    );
    assert.equal(result.count, includeRepeats ? 2 : 1);
  }
  const snapshot = await backupRepository.exportSnapshot();
  await backupRepository.replaceLibrary(
    backup.parseBackup(JSON.stringify(snapshot)),
  );
  await entryRepository.save({ ...entry, note: "Updated" });
  assert.deepEqual(await activityRepository.list(), records);
});

test("an invalid or failed completion rolls back the title and the whole history", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const { entryRepository, activityRepository } = openDatabase(db);
  const draft = {
    ...model.emptyDraft(),
    title: "Past completions",
    pastCompletions: [
      { startDate: null, endDate: null },
      { startDate: "2025-01-10", endDate: "2025-01-01" },
    ],
  };
  await assert.rejects(entryRepository.save(draft), /date/);
  assert.equal((await entryRepository.list()).length, 0);
  draft.pastCompletions[1].endDate = "2025-01-11";
  db.exec(`CREATE TRIGGER fail_second BEFORE INSERT ON media_activities
    WHEN NEW.end_date IS NOT NULL BEGIN SELECT RAISE(ABORT, 'write failed'); END`);
  await assert.rejects(entryRepository.save(draft), /write failed/);
  assert.equal((await entryRepository.list()).length, 0);
  assert.equal((await activityRepository.list()).length, 0);
  db.exec("DROP TRIGGER fail_second");
  await entryRepository.save(draft);
  const records = await activityRepository.list();
  assert.equal(records.length, 2);
  assert.ok(records.every((record) => !record.current));
});

test("resuming a dropped title asks for a new finish and credits only that period", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const { entryRepository, activityRepository } = openDatabase(db);
  await entryRepository.save({
    ...model.emptyDraft(),
    title: "Book",
    type: "Book",
    status: "Dropped",
    startDate: "2024-02-01",
    endDate: "2024-02-20",
  });
  const app = await mountApp({ entryRepository, activityRepository });
  t.after(() => app.unmount());
  const screen = (type) =>
    nodes(app.render()).find((node) => node.type === type)?.props;
  screen("LibraryScreen").onOpen(screen("LibraryScreen").entries[0]);
  screen("EntryDetails").onChangeStatus("In Progress");
  await new Promise(setImmediate);
  const [resumed] = await activityRepository.list();
  assert.equal(resumed.startDate, "2024-02-01");
  assert.equal(resumed.endDate, null);
  assert.equal(screen("EntryDetails").detailEntry.endDate, null);
  screen("EntryDetails").onChangeStatus("Completed");
  const question = screen("DateQuestion");
  assert.equal(question.prompt.kind, "finish");
  question.onAnswer({ ...question.prompt.entry, endDate: "2025-01-03" });
  await new Promise(setImmediate);
  const records = goals.completions(
    await entryRepository.list(),
    await activityRepository.list(),
  );
  const count = (year) =>
    goals.goalProgress(
      {
        mediaType: "Book",
        target: 1,
        includeRepeats: true,
        ...goals.periodRange("Year", `${year}-01-01`),
      },
      records,
      "2025-01-03",
    ).count;
  assert.equal(count(2024), 0);
  assert.equal(count(2025), 1);
});

test("after deleting the current completion, starting again respects date preferences and preserves older reads", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const { entryRepository, activityRepository } = openDatabase(db);
  const mediaId = await entryRepository.save({
    ...model.emptyDraft(),
    title: "Book",
    type: "Book",
    status: "Completed",
  });
  const { activity: older } = await activityRepository.save({
    mediaId,
    startDate: null,
    endDate: "2023-01-01",
  });
  const app = await mountApp({
    entryRepository,
    activityRepository,
    activityPreferences: {
      load: async () => ({ dates: "Use today’s date", period: "Quarter" }),
    },
  });
  t.after(() => app.unmount());
  const screen = (type) =>
    nodes(app.render()).find((node) => node.type === type)?.props;
  screen("LibraryScreen").onOpen(screen("LibraryScreen").entries[0]);
  const details = () => screen("EntryDetails");
  const current = details().activities.find((item) => item.current);
  details().onChangeStatus("In Progress");
  assert.equal(screen("DateQuestion").prompt.kind, "correct");
  screen("DateQuestion").onAnswer(null);
  await new Promise(setImmediate);
  await details().onActivity(current, true);
  details().onChangeStatus("In Progress");
  assert.equal(screen("DateQuestion"), undefined);
  await new Promise(setImmediate);
  const activities = await activityRepository.list();
  const started = activities.find((item) => item.current);
  assert.equal(started.state, "Ongoing");
  assert.equal(started.startDate, model.todayCalendarDate());
  assert.notEqual(started.id, current.id);
  assert.deepEqual(
    activities.find((item) => item.id === older.id),
    older,
  );
});

test("a revisit after dropping a title preserves the abandoned dates and counts only the new finish", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    const { entryRepository: titles, activityRepository: log } =
      openDatabase(db);
    const id = await titles.save({
      ...model.emptyDraft(),
      title: "Book",
      type: "Book",
      status: "Dropped",
      startDate: "2024-03-01",
      endDate: "2024-03-31",
    });
    const [abandoned] = await log.list();
    const revisit = await titles.setStatus(id, "Revisiting");
    assert.equal(revisit.change.startDate, null);
    assert.equal(revisit.change.endDate, null);
    assert.equal(revisit.activities.length, 2);
    assert.deepEqual(
      { ...revisit.activities.find(({ id }) => id === abandoned.id) },
      { ...abandoned, current: false },
    );
    await titles.setStatus(id, "Completed", {
      startDate: "2026-01-02",
      endDate: "2026-01-04",
    });
    const completions = goals.completions(
      await titles.list(),
      await log.list(),
    );
    assert.equal(completions.length, 1);
    assert.equal(completions[0].activity.endDate, "2026-01-04");
  } finally {
    db.close();
  }
});

test("failed activity writes roll back status and dates; malformed goal and activity backups leave data intact", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    const app = openDatabase(db);
    const id = await app.entryRepository.save({
      ...model.emptyDraft(),
      status: "In Progress",
      title: "Book",
      startDate: "2026-01-01",
    });
    db.exec(
      `CREATE TRIGGER simulate_failure BEFORE UPDATE ON media_activities BEGIN SELECT RAISE(ABORT, 'full'); END;`,
    );
    await assert.rejects(
      app.entryRepository.setStatus(id, "Completed", {
        startDate: "2026-01-01",
        endDate: "2026-01-02",
      }),
      /full/,
    );
    const entry = (await app.entryRepository.list())[0];
    assert.equal(entry.status, "In Progress");
    assert.equal(entry.endDate, null);
    await app.goalRepository.save({
      mediaType: "Book",
      period: "Custom",
      target: 1,
      startDate: "2026-01-01",
      endDate: "2026-01-01",
      includeRepeats: true,
    });
    const snapshot = await app.backupRepository.exportSnapshot();
    for (const mutate of [
      (x) => {
        x.goals[0].period = "Quarter";
      },
      (x) => {
        x.goals[0].target = 0;
      },
      (x) => {
        x.goals[0].includeRepeats = 1;
      },
      (x) => {
        x.goals[0].endDate = "2026-02-30";
      },
      (x) => {
        x.activities[0].mediaId = "missing";
      },
      (x) => {
        x.activities[0].current = false;
      },
      (x) => {
        x.activities[0].startDate = null;
      },
      (x) => x.activities.push({ ...x.activities[0], id: "another" }),
      (x) => x.goals.push(x.goals[0]),
    ]) {
      const copy = structuredClone(snapshot);
      mutate(copy);
      await assert.rejects(app.backupRepository.replaceLibrary(copy), {
        kind: "invalid",
      });
    }
    assert.equal((await app.entryRepository.list())[0].id, id);
    assert.equal((await app.goalRepository.list()).length, 1);
  } finally {
    db.close();
  }
});

test("repositories share initialization and retry after a failed open", async () => {
  const native = new DatabaseSync(":memory:");
  let attempts = 0;
  try {
    const { entryRepository, listRepository } = openDatabase(
      native,
      (filename) => {
        assert.equal(filename, "rocket.db");
        if (++attempts === 1) throw new Error("Storage unavailable");
      },
    );
    const failedReads = await Promise.allSettled([
      entryRepository.list(),
      listRepository.list(),
    ]);
    assert.equal(attempts, 1);
    for (const result of failedReads) {
      assert.equal(result.status, "rejected");
      assert.match(result.reason.message, /Storage unavailable/);
    }
    const [entries, lists] = await Promise.all([
      entryRepository.list(),
      listRepository.list(),
    ]);
    assert.equal(attempts, 2);
    assert.equal(entries.length, 0);
    assert.equal(lists.length, 0);
  } finally {
    native.close();
  }
});

test("JSON backup round trips metadata, links, notes, journals and ordered lists through SQLite", async () => {
  const original = new DatabaseSync(":memory:");
  const target = new DatabaseSync(":memory:");
  try {
    const app = openDatabase(original);
    const copy = openDatabase(target);
    const first = await app.entryRepository.save({
      ...model.emptyDraft(),
      type: "Book",
      title: "First",
      alternateTitles: ["本"],
      creator: "Author",
      creatorRole: "Author",
      releaseYear: 2011,
      rating: 4,
      communityScores: [{ source: "openlibrary", value: 4.85, count: 500 }],
      startDate: "2024-02-29",
      endDate: "2024-03-12",
      duration: 300,
      note: "A private note 📚",
      status: "Revisiting",
      summary: "Synopsis",
      coverUri: "https://example.com/cover.jpg",
      sourceUrl: "https://example.com/book",
    });
    const second = await app.entryRepository.save({
      ...model.emptyDraft(),
      type: "Book",
      title: "Second",
    });
    const list = await app.listRepository.create(
      "Reading",
      "Book",
      "Favorites",
      "Sunset",
      [first, second],
      "heart",
    );
    await app.listRepository.reorderEntries(list, [second, first]);
    await app.listRepository.create("Empty", "Game", "", "Dusk", []);
    await app.journalRepository.create(first, "Journal entry");
    const file = JSON.stringify(await app.backupRepository.exportSnapshot());
    const decoded = backup.parseBackup(file);
    assert.equal(file.includes("listIds"), false);
    assert.equal(file.includes("communityScores"), false);
    assert.equal(file.includes("openlibrary"), false);
    const stored = original
      .prepare("SELECT * FROM media_entries WHERE id = ?")
      .get(first);
    assert.equal(JSON.stringify(stored).includes("openlibrary"), false);
    assert.equal(stored.rating, 4);
    assert.deepEqual(Object.keys(decoded), [
      "format",
      "version",
      "exportedAt",
      "entries",
      "lists",
      "journals",
      "plans",
      "activities",
      "goals",
    ]);
    await copy.entryRepository.save({
      ...model.emptyDraft(),
      title: "Old library",
    });
    target.exec("PRAGMA foreign_keys = OFF");
    await copy.backupRepository.replaceLibrary(decoded);
    const result = await openDatabase(target).backupRepository.exportSnapshot();
    assert.equal(
      result.entries.find((entry) => entry.id === first).startDate,
      "2024-02-29",
    );
    assert.equal(
      result.entries.find((entry) => entry.id === first).endDate,
      "2024-03-12",
    );
    assert.equal(
      JSON.stringify({ ...result, exportedAt: decoded.exportedAt }),
      JSON.stringify(decoded),
    );
    assert.deepEqual(Array.from(await copy.listRepository.getEntryIds(list)), [
      second,
      first,
    ]);
    assert.deepEqual(Array.from(backup.restoredLibrary(decoded).order[list]), [
      second,
      first,
    ]);
    assert.equal(
      (await copy.journalRepository.listForEntry(first))[0].body,
      "Journal entry",
    );
  } finally {
    original.close();
    target.close();
  }
});

test("invalid backup never writes; transaction failure after deletes rolls back all rows", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    const app = openDatabase(db);
    const id = await app.entryRepository.save({
      ...model.emptyDraft(),
      title: "Keep this",
      note: "Note",
    });
    await app.journalRepository.create(id, "Keep this too");
    await app.listRepository.create("My list", "Anime", "", "Dusk", [id]);
    const saved = await app.backupRepository.exportSnapshot();
    const change = (mutate) => {
      const input = structuredClone(saved);
      mutate(input);
      return input;
    };
    assert.throws(() => backup.parseBackup("{"), { kind: "invalid" });
    assert.throws(
      () =>
        backup.validateBackup(
          change((x) => {
            x.version = backup.BACKUP_VERSION + 1;
          }),
        ),
      { kind: "version" },
    );
    for (const mutate of [
      (x) => x.entries.push(x.entries[0]),
      (x) => x.lists.push({ ...x.lists[0], id: "different", name: "MY LIST" }),
      (x) => x.lists[0].entryIds.push(id),
      (x) => {
        x.lists[0].type = "Book";
      },
      (x) => {
        x.lists[0].entryIds = ["missing"];
      },
      (x) => {
        x.journals[0].mediaId = "missing";
      },
      (x) => {
        x.entries[0].rating = 6;
      },
      (x) => {
        x.entries[0].startDate = "2026-02-29";
      },
      (x) => {
        x.entries[0].startDate = "2024-03-01";
        x.entries[0].endDate = "2024-02-29";
      },
      (x) => {
        delete x.entries[0].endDate;
      },
      (x) => {
        x.entries[0].updatedAt = "2026-02-31T00:00:00.000Z";
      },
    ])
      await assert.rejects(
        app.backupRepository.replaceLibrary(change(mutate)),
        {
          kind: "invalid",
        },
      );

    db.exec(
      "CREATE TRIGGER simulate_restore_failure BEFORE INSERT ON journal_entries BEGIN SELECT RAISE(ABORT, 'test failure'); END;",
    );
    await assert.rejects(
      app.backupRepository.replaceLibrary(
        change((x) => {
          x.entries[0].title = "Replacement";
        }),
      ),
      /test failure/,
    );
    assert.equal(
      JSON.stringify({
        ...(await app.backupRepository.exportSnapshot()),
        exportedAt: saved.exportedAt,
      }),
      JSON.stringify(saved),
    );
    const empty = change((x) => {
      x.entries = [];
      x.lists = [];
      x.journals = [];
    });
    await app.backupRepository.replaceLibrary(empty);
    assert.equal(
      JSON.stringify({
        ...(await app.backupRepository.exportSnapshot()),
        exportedAt: empty.exportedAt,
      }),
      JSON.stringify(backup.validateBackup(empty)),
    );
  } finally {
    db.close();
  }
});

test("16 distinct list icons and duration units", () => {
  assert.equal(model.LIST_ICONS.length, 16);
  assert.equal(new Set(model.LIST_ICONS.map((icon) => icon.name)).size, 16);
  assert.equal(model.formatDuration("Movie", 120), "120 min");
  assert.equal(model.formatDuration("TV Show", 1), "1 season");
  assert.equal(model.formatDuration("TV Show", 3), "3 seasons");
  assert.equal(model.formatDuration("Book", 1), "1 page");
  assert.equal(model.formatDuration("Manga", 12), "12 chapters");
  assert.equal(model.formatDuration("Anime", 24), "24 episodes");
  assert.equal(model.formatDuration("Game", 10), null);
  assert.equal(model.formatDuration("Book", null), null);
});

test("entry date validation supports independent dates and same-day completion", () => {
  assert.equal(model.entryDateError(null, null), null);
  assert.equal(model.entryDateError("2024-02-29", null), null);
  assert.equal(model.entryDateError(null, "2024-02-29"), null);
  assert.equal(model.entryDateError("2024-02-29", "2024-02-29"), null);
  assert.match(model.entryDateError("2025-02-29", null), /Start date/);
  assert.match(model.entryDateError(null, "2024-2-29"), /End date/);
  assert.match(model.entryDateError("0000-01-01", null), /Start date/);
  assert.match(model.entryDateError("2024-03-01", "2024-02-29"), /on or after/);
});

test("status updates preserve dates; older backups restore with dates unset", async () => {
  const native = new DatabaseSync(":memory:");
  try {
    const app = openDatabase(native);
    const id = await app.entryRepository.save({
      ...model.emptyDraft(),
      title: "Title",
      endDate: "2026-11-19",
    });
    await app.entryRepository.setStatus(id, "Completed");
    const [entry] = await app.entryRepository.list();
    assert.equal(entry.startDate, null);
    assert.equal(entry.endDate, "2026-11-19");
    await assert.rejects(
      app.entryRepository.save({ ...entry, startDate: "2026-11-20" }),
      /End date/,
    );
    assert.equal((await app.entryRepository.list())[0].endDate, "2026-11-19");
    await app.entryRepository.save({
      ...entry,
      startDate: "2026-11-19",
      endDate: null,
    });
    assert.equal((await app.entryRepository.list())[0].startDate, "2026-11-19");
    assert.equal((await app.entryRepository.list())[0].endDate, null);
    const snapshot = await app.backupRepository.exportSnapshot();
    const v1 = {
      ...snapshot,
      version: 1,
      entries: snapshot.entries.map(({ startDate, endDate, ...data }) => data),
    };
    await app.backupRepository.replaceLibrary(
      backup.parseBackup(JSON.stringify(v1)),
    );
    const [restored] = await app.entryRepository.list();
    assert.equal(restored.startDate, null);
    assert.equal(restored.endDate, null);
    assert.equal(restored.status, "Completed");
  } finally {
    native.close();
  }
});

test("legacy migration, persistence, membership order and validation", async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "rocket-metadata-"));
  const filename = path.join(folder, "test.db");
  let native = new DatabaseSync(filename);
  native.exec(`
    PRAGMA foreign_keys=ON;
    CREATE TABLE media_entries (
      id TEXT PRIMARY KEY, type TEXT NOT NULL, title TEXT NOT NULL,
      alternate_titles TEXT NOT NULL DEFAULT '[]', cover_uri TEXT NOT NULL DEFAULT '', summary TEXT NOT NULL DEFAULT '',
      creator TEXT NOT NULL DEFAULT '', creator_role TEXT NOT NULL DEFAULT '', release_year INTEGER,
      status TEXT NOT NULL DEFAULT 'Planned', note TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL
    );
    CREATE TABLE custom_lists (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL);
    CREATE TABLE entry_lists (media_id TEXT REFERENCES media_entries(id) ON DELETE CASCADE, list_id TEXT REFERENCES custom_lists(id) ON DELETE CASCADE, PRIMARY KEY(media_id,list_id));
    CREATE TABLE journal_entries (id TEXT PRIMARY KEY, media_id TEXT REFERENCES media_entries(id) ON DELETE CASCADE, body TEXT NOT NULL, created_at TEXT NOT NULL);
    INSERT INTO media_entries (id,type,title,note,updated_at) VALUES ('entry','Movie','Existing title','Keep my note','2026-01-01');
    INSERT INTO custom_lists VALUES ('list','Existing list','2026-01-01');
    INSERT INTO entry_lists VALUES ('entry','list');
    INSERT INTO media_entries (id,type,title,note,updated_at) VALUES ('other','Book','Other title','Other note','2025-01-01');
    INSERT INTO entry_lists VALUES ('other','list');
    INSERT INTO journal_entries VALUES ('journal','entry','Keep journal','2026-01-01');
  `);
  const open = () => openDatabase(native);
  try {
    let api = open();
    let entry = (await api.entryRepository.list())[0];
    const legacyPlan = await api.calendarPlanRepository.save({
      mediaId: "entry",
      day: "2026-12-19",
      label: "",
    });
    assert.equal(legacyPlan.day, "2026-12-19");

    assert.equal(entry.rating, null);
    assert.equal(entry.duration, null);
    assert.equal(entry.startDate, null);
    assert.equal(entry.endDate, null);
    assert.equal(entry.note, "Keep my note");
    assert.equal((await api.listRepository.list())[0].icon, "list");
    assert.equal((await api.listRepository.list())[0].type, "Movie");
    assert.deepEqual(Array.from(await api.listRepository.getEntryIds("list")), [
      "entry",
    ]);
    const detached = (await api.entryRepository.list()).find(
      (item) => item.id === "other",
    );
    assert.equal(detached.note, "Other note");
    assert.deepEqual(Array.from(detached.listIds), []);
    await api.entryRepository.save({
      ...entry,
      rating: 4,
      duration: 120,
      sourceUrl: "https://www.igdb.com/games/test-game",
    });
    await api.entryRepository.setStatus("entry", "Completed");
    assert.equal((await api.entryRepository.list())[0].rating, 4);
    await api.listRepository.setIcon("list", "star");
    const second = await api.entryRepository.save({
      ...model.emptyDraft(),
      type: "Movie",
      title: "Test movie",
      duration: 250,
      listIds: ["list"],
    });
    await api.listRepository.reorderEntries("list", [second, "entry"]);
    entry = (await api.entryRepository.list()).find(
      (item) => item.id === "entry",
    );
    await api.entryRepository.save({ ...entry, title: "Edited" });
    assert.equal(
      (await api.listRepository.getEntryIds("list")).join(","),
      `${second},entry`,
    );
    await assert.rejects(
      api.entryRepository.setRating("entry", 6),
      /Invalid rating/,
    );
    await assert.rejects(
      api.entryRepository.save({ ...entry, duration: -1 }),
      /positive whole/,
    );
    await assert.rejects(
      api.entryRepository.save({ ...entry, rating: 2.5 }),
      /1–5/,
    );
    await assert.rejects(
      api.listRepository.setIcon("list", "invalid"),
      /Invalid list icon/,
    );
    native.close();
    native = new DatabaseSync(filename);
    api = open();
    entry = (await api.entryRepository.list()).find(
      (item) => item.id === "entry",
    );
    assert.equal(entry.rating, 4);
    assert.equal(entry.duration, 120);
    assert.equal(entry.sourceUrl, "https://www.igdb.com/games/test-game");
    assert.equal(entry.title, "Edited");
    assert.equal(entry.note, "Keep my note");
    assert.deepEqual(Array.from(await api.listRepository.getEntryIds("list")), [
      second,
      "entry",
    ]);
    assert.deepEqual(
      { ...(await api.calendarPlanRepository.list())[0] },
      { ...legacyPlan },
    );
    assert.equal((await api.listRepository.list())[0].icon, "star");
    assert.equal((await api.listRepository.list())[0].type, "Movie");
    assert.equal(
      (await api.journalRepository.listForEntry("entry"))[0].body,
      "Keep journal",
    );
    await api.entryRepository.setRating("entry", null);
    await api.entryRepository.save({
      ...entry,
      type: "Game",
      rating: null,
      listIds: [],
    });
    assert.equal(
      (await api.entryRepository.list()).find((item) => item.id === "entry")
        .duration,
      null,
    );
    const listId = await api.listRepository.create(
      "New list",
      "Game",
      "Description",
      "Dusk",
      [],
      "heart",
    );
    assert.equal(
      (await api.listRepository.list()).find((item) => item.id === listId).icon,
      "heart",
    );
  } finally {
    native.close();
    for (const name of fs.readdirSync(folder))
      fs.unlinkSync(path.join(folder, name));
    fs.rmdirSync(folder);
  }
});

test("TV show migration preserves existing typed lists and round-trips shows in backups", async () => {
  const native = new DatabaseSync(":memory:");
  try {
    native.exec(`
      CREATE TABLE custom_lists (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL COLLATE NOCASE UNIQUE,
        media_type TEXT NOT NULL CHECK (media_type IN ('Anime', 'Manga', 'Movie', 'Book', 'Game')),
        created_at TEXT NOT NULL,
        description TEXT NOT NULL,
        accent TEXT NOT NULL,
        icon TEXT NOT NULL
      );
      CREATE TABLE media_entries (
        id TEXT PRIMARY KEY NOT NULL, type TEXT NOT NULL, title TEXT NOT NULL,
        alternate_titles TEXT NOT NULL DEFAULT '[]', cover_uri TEXT NOT NULL DEFAULT '', summary TEXT NOT NULL DEFAULT '',
        creator TEXT NOT NULL DEFAULT '', creator_role TEXT NOT NULL DEFAULT '', release_year INTEGER,
        status TEXT NOT NULL DEFAULT 'Planned', note TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL
      );
      CREATE TABLE entry_lists (
        media_id TEXT NOT NULL REFERENCES media_entries(id) ON DELETE CASCADE,
        list_id TEXT NOT NULL REFERENCES custom_lists(id) ON DELETE CASCADE,
        sort_order INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (media_id, list_id)
      );
      CREATE TRIGGER media_entry_type_update BEFORE UPDATE OF type ON media_entries
      WHEN EXISTS (SELECT 1 FROM entry_lists JOIN custom_lists ON custom_lists.id = entry_lists.list_id
        WHERE entry_lists.media_id = OLD.id AND custom_lists.media_type <> NEW.type)
      BEGIN SELECT RAISE(ABORT, 'Remove incompatible list memberships before changing media type.'); END;
      INSERT INTO media_entries (id, type, title, note, updated_at) VALUES
        ('a', 'Movie', 'First movie', '', '2026-01-01T00:00:00.000Z'),
        ('b', 'Movie', 'Second movie', 'Keep this note', '2026-01-01T00:00:00.000Z');
      INSERT INTO custom_lists VALUES ('old', 'Movie list', 'Movie', '2026-01-01T00:00:00.000Z', 'Keep this description', 'Amber', 'star');
      INSERT INTO entry_lists VALUES ('b', 'old', 0), ('a', 'old', 0);
    `);
    const api = openDatabase(native);
    const lists = await api.listRepository.list();
    assert.equal(lists[0].type, "Movie");
    assert.equal(lists[0].icon, "star");
    assert.equal(lists[0].description, "Keep this description");
    assert.equal(lists[0].accent, "Amber");
    assert.deepEqual(Array.from(await api.listRepository.getEntryIds("old")), [
      "b",
      "a",
    ]);
    assert.equal(
      (await api.entryRepository.list()).find((entry) => entry.id === "b").note,
      "Keep this note",
    );
    assert.throws(
      () =>
        native.exec("UPDATE media_entries SET type = 'TV Show' WHERE id = 'b'"),
      /Remove incompatible list memberships/,
    );

    const show = await api.entryRepository.save({
      ...model.emptyDraft(),
      type: "TV Show",
      title: "Example series",
      duration: 3,
    });
    const list = await api.listRepository.create(
      "Shows",
      "TV Show",
      "",
      "Dusk",
      [show],
    );
    const exported = await api.backupRepository.exportSnapshot();
    await api.backupRepository.replaceLibrary(
      backup.parseBackup(JSON.stringify(exported)),
    );
    assert.deepEqual(Array.from(await api.listRepository.getEntryIds(list)), [
      show,
    ]);
    const restored = (await api.entryRepository.list()).find(
      (entry) => entry.id === show,
    );
    assert.equal(restored.type, "TV Show");
    assert.equal(restored.duration, 3);
    await api.listRepository.remove(list);
    assert.deepEqual(native.prepare("PRAGMA foreign_key_check").all(), []);
    assert.equal(
      (await api.entryRepository.list()).some((entry) => entry.id === show),
      true,
    );
  } finally {
    native.close();
  }
});

test("typed lists enforce homogeneous memberships across all media types and write paths", async () => {
  const native = new DatabaseSync(":memory:");
  const api = openDatabase(native);
  try {
    const entries = new Map();
    const lists = new Map();
    for (const type of model.MEDIA_TYPES) {
      entries.set(
        type,
        await api.entryRepository.save({
          ...model.emptyDraft(),
          type,
          title: `Test ${type}`,
        }),
      );
      lists.set(
        type,
        await api.listRepository.create(`${type} shelf`, type, "", "Dusk", []),
      );
    }
    for (const type of model.MEDIA_TYPES) {
      const listId = lists.get(type);
      assert.equal(
        (await api.listRepository.list()).find((list) => list.id === listId)
          .type,
        type,
      );
      for (const entryType of model.MEDIA_TYPES) {
        if (type === entryType) {
          await api.listRepository.setMembership(
            entries.get(type),
            listId,
            true,
          );
        } else {
          await assert.rejects(
            api.listRepository.setMembership(
              entries.get(entryType),
              listId,
              true,
            ),
            /Only .* titles/,
          );
        }
      }
      assert.deepEqual(
        Array.from(await api.listRepository.getEntryIds(listId)),
        [entries.get(type)],
      );
    }
    const bookId = entries.get("Book");
    const bookList = lists.get("Book");
    const movieList = lists.get("Movie");
    const book = (await api.entryRepository.list()).find(
      (entry) => entry.id === bookId,
    );
    await api.journalRepository.create(bookId, "Keep my journal");
    await assert.rejects(
      api.listRepository.create("Mixed shelf", "Book", "", "Dusk", [
        bookId,
        entries.get("Movie"),
      ]),
      /selected media type/,
    );
    assert.equal(
      (await api.listRepository.list()).some(
        (list) => list.name === "Mixed shelf",
      ),
      false,
    );
    await assert.rejects(
      api.listRepository.create("Invalid", "Music", "", "Dusk", []),
      /Invalid list media type/,
    );
    await assert.rejects(
      api.entryRepository.save({
        ...book,
        title: "Must not persist",
        listIds: [movieList],
      }),
      /Only Movie/,
    );
    await assert.rejects(
      api.entryRepository.save({ ...book, type: "Movie" }),
      /Only Book/,
    );
    assert.equal(
      (await api.entryRepository.list()).find((entry) => entry.id === bookId)
        .title,
      book.title,
    );
    assert.deepEqual(
      Array.from(await api.listRepository.getEntryIds(bookList)),
      [bookId],
    );

    // SQL constraints protect callers that bypass the persistence helpers too.
    assert.throws(
      () =>
        native
          .prepare("INSERT INTO entry_lists (media_id, list_id) VALUES (?, ?)")
          .run(bookId, movieList),
      /selected media type/,
    );
    assert.throws(
      () =>
        native
          .prepare(
            "UPDATE entry_lists SET list_id = ? WHERE media_id = ? AND list_id = ?",
          )
          .run(movieList, bookId, bookList),
      /selected media type/,
    );
    assert.throws(
      () =>
        native
          .prepare("UPDATE media_entries SET type = 'Movie' WHERE id = ?")
          .run(bookId),
      /incompatible/,
    );
    assert.throws(
      () =>
        native
          .prepare("UPDATE custom_lists SET media_type = 'Movie' WHERE id = ?")
          .run(bookList),
      /cannot be changed/,
    );

    const populated = await api.listRepository.create(
      "Populated books",
      "Book",
      "",
      "Dusk",
      [bookId],
    );
    assert.deepEqual(
      Array.from(await api.listRepository.getEntryIds(populated)),
      [bookId],
    );
    const movieOrder = Array.from(
      await api.listRepository.getEntryIds(movieList),
    );
    // An intentional type edit drops only the old memberships and appends to new ones.
    await api.entryRepository.save({
      ...book,
      type: "Movie",
      listIds: [movieList],
      note: "Keep my note",
      rating: 4,
    });
    assert.deepEqual(
      Array.from(await api.listRepository.getEntryIds(bookList)),
      [],
    );
    assert.deepEqual(
      Array.from(await api.listRepository.getEntryIds(populated)),
      [],
    );
    assert.deepEqual(
      Array.from(await api.listRepository.getEntryIds(movieList)),
      [...movieOrder, bookId],
    );
    await api.listRepository.remove(movieList);
    const saved = (await api.entryRepository.list()).find(
      (entry) => entry.id === bookId,
    );
    assert.equal(saved.type, "Movie");
    assert.equal(saved.note, "Keep my note");
    assert.equal(saved.rating, 4);
    assert.equal(
      (await api.journalRepository.listForEntry(bookId))[0].body,
      "Keep my journal",
    );
    assert.deepEqual(Array.from(saved.listIds), []);
    const remainingList = await api.listRepository.create(
      "Remaining movies",
      "Movie",
      "",
      "Dusk",
      [bookId],
    );
    await api.entryRepository.remove(bookId);
    assert.equal(
      (await api.entryRepository.list()).some((entry) => entry.id === bookId),
      false,
    );
    assert.deepEqual(
      Array.from(await api.journalRepository.listForEntry(bookId)),
      [],
    );
    assert.deepEqual(
      Array.from(await api.listRepository.getEntryIds(remainingList)),
      [],
    );
    assert.equal(
      (await api.entryRepository.list()).length,
      model.MEDIA_TYPES.length - 1,
    );
  } finally {
    native.close();
  }
});

test("changing draft type retains only compatible memberships without altering personal data", () => {
  const draft = {
    ...model.emptyDraft(),
    type: "Book",
    title: "Title",
    duration: 200,
    rating: 5,
    note: "Note",
    status: "Paused",
    listIds: ["books-b", "books-a"],
  };
  const lists = [
    { id: "books-a", type: "Book" },
    { id: "books-b", type: "Book" },
    { id: "movies", type: "Movie" },
  ];
  const sameType = model.changeDraftType(draft, "Book", lists);
  assert.deepEqual(Array.from(sameType.listIds), draft.listIds);
  assert.equal(sameType.duration, 200);
  const changed = model.changeDraftType(draft, "Movie", lists);
  assert.deepEqual(Array.from(changed.listIds), []);
  assert.equal(changed.duration, null);
  assert.equal(changed.creatorRole, "Director");
  for (const key of ["title", "rating", "note", "status"])
    assert.equal(changed[key], draft[key]);
  assert.deepEqual(draft.listIds, ["books-b", "books-a"]);
});

test("list accent and order updates persist independently of entry data", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    const { entryRepository, journalRepository, listRepository } =
      openDatabase(db);
    const first = await entryRepository.save({
      ...model.emptyDraft(),
      title: "First",
      note: "Keep this note",
    });
    const second = await entryRepository.save({
      ...model.emptyDraft(),
      title: "Second",
    });
    await journalRepository.create(first, "Keep this journal");
    const id = await listRepository.create(
      "My list",
      "Anime",
      "Keep this description",
      "Dusk",
      [first, second],
      "star",
    );
    await listRepository.setAccent(id, "Sunset");
    await listRepository.reorderEntries(id, [second, first]);
    await assert.rejects(
      listRepository.setAccent(id, "Invalid"),
      /Invalid list accent/,
    );
    await assert.rejects(
      listRepository.reorderEntries(id, [first, first]),
      /membership changed/,
    );
    await assert.rejects(
      listRepository.reorderEntries(id, [first]),
      /membership changed/,
    );
    db.exec(`
      CREATE TRIGGER fail_second_reorder_write
      BEFORE UPDATE OF sort_order ON entry_lists WHEN NEW.sort_order = 1
      BEGIN SELECT RAISE(ABORT, 'simulated reorder failure'); END;
    `);
    await assert.rejects(
      listRepository.reorderEntries(id, [first, second]),
      /simulated reorder failure/,
    );

    const reopened = openDatabase(db);
    const [list] = await reopened.listRepository.list();
    assert.equal(list.accent, "Sunset");
    assert.equal(list.icon, "star");
    assert.equal(list.description, "Keep this description");
    assert.deepEqual(
      Array.from(await reopened.listRepository.getEntryIds(id)),
      [second, first],
    );
    assert.equal(
      (await reopened.entryRepository.list()).find(
        (entry) => entry.id === first,
      ).note,
      "Keep this note",
    );
    assert.equal(
      (await reopened.journalRepository.listForEntry(first))[0].body,
      "Keep this journal",
    );
  } finally {
    db.close();
  }
});

test("duplicate list copies metadata and ordered memberships, never library entries or personal data", async () => {
  const native = new DatabaseSync(":memory:");
  const api = openDatabase(native);
  try {
    const first = await api.entryRepository.save({
      ...model.emptyDraft(),
      type: "Book",
      title: "First",
      note: "Keep note",
      rating: 5,
    });
    const second = await api.entryRepository.save({
      ...model.emptyDraft(),
      type: "Book",
      title: "Second",
    });
    await api.journalRepository.create(first, "Keep journal");
    const sourceId = await api.listRepository.create(
      "A".repeat(36),
      "Book",
      "Description",
      "Sunset",
      [first, second],
      "heart",
    );
    await api.listRepository.reorderEntries(sourceId, [second, first]);
    const before = await api.entryRepository.list();
    const copyId = await api.listRepository.duplicate(sourceId);
    const secondCopyId = await api.listRepository.duplicate(sourceId);
    const lists = await api.listRepository.list();
    const source = lists.find((list) => list.id === sourceId);
    const copy = lists.find((list) => list.id === copyId);
    const secondCopy = lists.find((list) => list.id === secondCopyId);
    assert.notEqual(copy.id, source.id);
    for (const key of ["type", "description", "accent", "icon"])
      assert.equal(copy[key], source[key]);
    assert.match(copy.name, / \(copy\)$/);
    assert.match(secondCopy.name, / \(copy 2\)$/);
    assert.ok(copy.name.length <= 36 && secondCopy.name.length <= 36);
    assert.deepEqual(Array.from(await api.listRepository.getEntryIds(copyId)), [
      second,
      first,
    ]);
    assert.deepEqual(
      Array.from(await api.listRepository.getEntryIds(sourceId)),
      [second, first],
    );
    const after = await api.entryRepository.list();
    assert.equal(after.length, before.length);
    for (const original of before) {
      const saved = after.find((entry) => entry.id === original.id);
      for (const key of ["title", "type", "note", "rating", "updatedAt"])
        assert.equal(saved[key], original[key]);
    }
    assert.equal((await api.journalRepository.listForEntry(first)).length, 1);
    await api.listRepository.setMembership(first, copyId, false);
    await api.listRepository.reorderEntries(secondCopyId, [first, second]);
    await api.listRepository.remove(copyId);
    assert.deepEqual(
      Array.from(await api.listRepository.getEntryIds(sourceId)),
      [second, first],
    );
    assert.deepEqual(
      Array.from(await api.listRepository.getEntryIds(secondCopyId)),
      [first, second],
    );
    const empty = await api.listRepository.create(
      "Empty",
      "Game",
      "",
      "Dusk",
      [],
    );
    const emptyCopy = await api.listRepository.duplicate(empty);
    assert.deepEqual(
      Array.from(await api.listRepository.getEntryIds(emptyCopy)),
      [],
    );
    assert.equal(
      (await api.listRepository.list()).find((list) => list.id === emptyCopy)
        .type,
      "Game",
    );
    const count = (await api.listRepository.list()).length;
    await assert.rejects(
      api.listRepository.duplicate("missing"),
      /no longer exists/,
    );
    assert.equal((await api.listRepository.list()).length, count);
    const caseSource = await api.listRepository.create(
      "Case",
      "Book",
      "",
      "Dusk",
      [],
    );
    await api.listRepository.create("CASE (COPY)", "Book", "", "Dusk", []);
    const caseCopy = await api.listRepository.duplicate(caseSource);
    assert.equal(
      (await api.listRepository.list()).find((list) => list.id === caseCopy)
        .name,
      "Case (copy 2)",
    );
    const beforeFailure = (await api.listRepository.list()).length;
    native.exec(
      "CREATE TRIGGER fail_copy BEFORE INSERT ON entry_lists BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;",
    );
    await assert.rejects(
      api.listRepository.duplicate(sourceId),
      /simulated failure/,
    );
    assert.equal((await api.listRepository.list()).length, beforeFailure);
    assert.deepEqual(
      Array.from(await api.listRepository.getEntryIds(sourceId)),
      [second, first],
    );
  } finally {
    native.close();
  }
});

test("a book edition round trips independently of the work and can be replaced or cleared", async () => {
  const native = new DatabaseSync(":memory:");
  try {
    const app = openDatabase(native);
    const id = await app.entryRepository.save({
      ...model.emptyDraft(),
      type: "Book",
      title: "My title",
      releaseYear: 1954,
      sourceUrl: "https://openlibrary.org/works/OL123W",
      coverUri: "https://example.com/my-cover.jpg",
      note: "My note",
      startDate: "2026-11-19",
    });
    const [original] = await app.entryRepository.list();
    assert.equal(original.bookEdition, undefined);
    const bookEdition = {
      id: "OL123M",
      title: "Translated title",
      summary: "Translated synopsis",
      publisher: "Publisher",
      language: "French",
      format: "Paperback",
      publicationYear: 1988,
      isbns: ["9780140328721"],
      coverUri: "https://covers.openlibrary.org/b/id/999-M.jpg?default=false",
    };
    await app.entryRepository.save({ ...original, bookEdition });
    const exported = await app.backupRepository.exportSnapshot();
    const v2 = backup.parseBackup(JSON.stringify({ ...exported, version: 2 }));
    const v3 = backup.parseBackup(
      JSON.stringify({ ...exported, version: 3, plans: undefined }),
    );
    assert.deepEqual(
      JSON.parse(JSON.stringify(v3.entries[0].bookEdition)),
      bookEdition,
    );
    assert.equal(v3.plans.length, 0);
    assert.equal(v2.entries[0].bookEdition, undefined);
    assert.equal(v2.entries[0].startDate, "2026-11-19");
    await app.backupRepository.replaceLibrary(
      backup.parseBackup(JSON.stringify(exported)),
    );
    const [restored] = await app.entryRepository.list();
    assert.deepEqual(
      JSON.parse(JSON.stringify(restored.bookEdition)),
      bookEdition,
    );
    await app.entryRepository.save({
      ...restored,
      bookEdition: { ...bookEdition, id: "OL124M" },
    });
    assert.equal(
      (await app.entryRepository.list())[0].bookEdition.id,
      "OL124M",
    );
    await app.entryRepository.save({ ...restored, bookEdition: undefined });
    const [cleared] = await app.entryRepository.list();
    assert.equal(cleared.id, id);
    assert.equal(cleared.bookEdition, undefined);
    assert.equal(cleared.title, original.title);
    assert.equal(cleared.releaseYear, original.releaseYear);
    assert.equal(cleared.coverUri, original.coverUri);
    assert.equal(cleared.note, original.note);
    assert.equal(model.openLibraryWorkId(cleared), "OL123W");
  } finally {
    native.close();
  }
});

test("date ranges cover leap days, year boundaries and clock changes", () => {
  for (const [first, middle, last] of [
    ["2024-02-28", "2024-02-29", "2024-03-01"],
    ["2026-12-31", "2027-01-01", "2027-01-02"],
    ["2026-03-07", "2026-03-08", "2026-03-09"],
    ["2026-10-31", "2026-11-01", "2026-11-02"],
  ]) {
    assert.deepEqual(
      [...model.planRangeDays(first, last)],
      [first, middle, last],
    );
  }
  assert.equal(model.planRangeDays("2024-01-01", "2024-12-31").length, 366);
  assert.equal(model.planRangeDays("2024-01-01", "2025-01-01").length, 0);
});

test("range plans save atomically, skip existing days and keep independent reminders and edits", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    const {
      entryRepository,
      calendarPlanRepository: plans,
      backupRepository,
    } = openDatabase(db);
    const mediaId = await entryRepository.save({
      ...model.emptyDraft(),
      title: "Range book",
      status: "Paused",
    });
    const before = JSON.stringify(await entryRepository.list());
    const draft = {
      mediaId,
      day: "2099-12-30",
      time: "18:30",
      reminder: true,
      label: " Evening reading ",
    };
    const old = await plans.save({
      ...draft,
      day: "2099-12-31",
      time: null,
      reminder: false,
      label: "Earlier plan",
    });
    db.exec(`CREATE TRIGGER stop_calendar BEFORE INSERT ON calendar_plans
      WHEN NEW.day='2100-01-01' BEGIN SELECT RAISE(ABORT, 'write failed'); END`);
    await assert.rejects(plans.saveRange(draft, "2100-01-02"), /write failed/);
    assert.deepEqual(
      Array.from(await plans.list(), (item) => item.id),
      [old.id],
    );
    db.exec("DROP TRIGGER stop_calendar");
    const saved = await plans.saveRange(draft, "2100-01-02");
    assert.deepEqual(
      Array.from(saved, (item) => item.day),
      ["2099-12-30", "2100-01-01", "2100-01-02"],
    );
    assert.equal(new Set(saved.map((item) => item.id)).size, 3);
    assert.ok(
      saved.every(
        (item) =>
          item.time === "18:30" &&
          item.reminder &&
          item.label === "Evening reading",
      ),
    );
    assert.equal((await plans.saveRange(draft, "2100-01-02")).length, 0);
    assert.deepEqual({ ...(await plans.list())[1] }, { ...old });
    const snapshot = backup.parseBackup(
      JSON.stringify(await backupRepository.exportSnapshot()),
    );
    assert.equal(snapshot.plans.length, 4);
    await plans.save({ ...saved[1], label: "One day only" });
    await plans.remove([saved[0]]);
    assert.deepEqual(
      Array.from(await plans.list(), (item) => item.label),
      ["Earlier plan", "One day only", "Evening reading"],
    );
    const past = await plans.saveRange(
      { ...draft, day: "2001-01-01" },
      "2001-01-03",
    );
    assert.ok(past.every((item) => !item.reminder));
    await assert.rejects(
      plans.saveRange(draft, "2099-01-01"),
      /Invalid calendar range/,
    );
    await assert.rejects(
      plans.saveRange(old, "2100-02-01"),
      /Invalid calendar range/,
    );
    assert.equal(JSON.stringify(await entryRepository.list()), before);
  } finally {
    db.close();
  }
});

test("range removal survives restore, protects separate sessions and rolls back a stale selection", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    const {
      entryRepository,
      calendarPlanRepository: repo,
      backupRepository,
    } = openDatabase(db);
    const mediaId = await entryRepository.save({
      ...model.emptyDraft(),
      title: "A book",
    });
    const draft = {
      mediaId,
      day: "2099-12-28",
      label: "Reading",
      time: "18:00",
      reminder: true,
    };
    const existing = await repo.save({ ...draft, day: "2099-12-31" });
    const scheduled = await repo.saveRange(draft, "2100-01-03");
    const extra = await repo.save(draft);
    const adjacent = await repo.saveRange(
      { ...draft, day: "2100-01-04" },
      "2100-01-05",
    );
    assert.ok(scheduled[0].rangeId);
    assert.ok(scheduled.every((item) => item.rangeId === scheduled[0].rangeId));
    assert.notEqual(adjacent[0].rangeId, scheduled[0].rangeId);
    const snapshot = backup.parseBackup(
      JSON.stringify(await backupRepository.exportSnapshot()),
    );
    const legacy = backup.validateBackup({
      ...snapshot,
      plans: [{ ...existing, rangeId: undefined }],
    });
    assert.equal(legacy.plans[0].rangeId, null);
    assert.throws(
      () =>
        backup.validateBackup({
          ...snapshot,
          plans: [{ ...existing, rangeId: "" }],
        }),
      { kind: "invalid" },
    );
    await backupRepository.replaceLibrary(snapshot);
    const restored = await repo.list();
    const anchor = restored.find((item) => item.id === scheduled[0].id);
    assert.equal(anchor.rangeId, scheduled[0].rangeId);
    const options = model.planRemovalOptions(anchor, restored);
    assert.deepEqual(
      Array.from(options, (item) => item.id),
      Array.from(scheduled, (item) => item.id),
    );
    const changed = await repo.save({
      ...options[3],
      label: "Later",
      time: "21:00",
    });
    assert.equal(changed.rangeId, anchor.rangeId);
    await assert.rejects(repo.remove(options), /has changed/);
    assert.equal((await repo.list()).length, restored.length);
    await assert.rejects(
      repo.remove([anchor, extra]),
      /Invalid plan selection/,
    );
    const moved = await repo.save({ ...options[4], day: "2100-03-01" });
    assert.equal(moved.rangeId, null);
    const selection = model.planRemovalOptions(anchor, await repo.list());
    assert.equal(selection.length, 5);
    await repo.remove(selection);
    assert.deepEqual(
      new Set((await repo.list()).map((item) => item.id)),
      new Set([
        existing.id,
        extra.id,
        moved.id,
        ...adjacent.map((item) => item.id),
      ]),
    );
    assert.equal((await entryRepository.list())[0].id, mediaId);
  } finally {
    db.close();
  }
});

test("calendar plans are independent all-day records and round trip through backups", async () => {
  const original = new DatabaseSync(":memory:");
  const target = new DatabaseSync(":memory:");
  try {
    const app = openDatabase(original);
    const copy = openDatabase(target);
    const mediaId = await app.entryRepository.save({
      ...model.emptyDraft(),
      title: "Calendar title",
      status: "Paused",
      rating: 4,
      startDate: "2020-01-01",
      endDate: "2020-01-31",
    });
    const originalTitle = JSON.stringify(await app.entryRepository.list());
    const first = await app.calendarPlanRepository.save({
      mediaId,
      day: "2020-02-29",
      label: " Read chapters 1–3 ",
    });
    const second = await app.calendarPlanRepository.save({
      mediaId,
      day: first.day,
      label: "",
    });
    assert.notEqual(first.id, second.id);
    assert.equal(first.label, "Read chapters 1–3");
    assert.equal((await app.calendarPlanRepository.list()).length, 2);
    await assert.rejects(
      app.calendarPlanRepository.save({ ...first, day: "2021-02-29" }),
      /Invalid calendar plan/,
    );
    await assert.rejects(
      app.calendarPlanRepository.save({
        mediaId: "missing",
        day: first.day,
        label: "",
      }),
      /FOREIGN KEY/,
    );

    const moved = await app.calendarPlanRepository.save({
      ...first,
      day: "2024-03-10",
    });
    assert.equal(moved.id, first.id);
    assert.equal((await app.calendarPlanRepository.list())[0].day, second.day);
    assert.equal(
      JSON.stringify(await app.entryRepository.list()),
      originalTitle,
    );

    const snapshot = backup.parseBackup(
      JSON.stringify(await app.backupRepository.exportSnapshot()),
    );
    assert.equal(snapshot.plans.length, 2);
    assert.equal(backup.snapshotCounts(snapshot).plans, 2);
    for (const plans of [
      undefined,
      [moved, moved],
      [{ ...moved, day: "2024-03-10T00:00:00Z" }],
      [{ ...moved, mediaId: "missing" }],
    ]) {
      assert.throws(() => backup.validateBackup({ ...snapshot, plans }), {
        kind: "invalid",
      });
    }
    await copy.backupRepository.replaceLibrary(snapshot);
    assert.equal(
      JSON.stringify(await copy.calendarPlanRepository.list()),
      JSON.stringify(snapshot.plans),
    );
    await copy.backupRepository.replaceLibrary(
      backup.validateBackup({ ...snapshot, version: 3, plans: undefined }),
    );
    assert.equal((await copy.calendarPlanRepository.list()).length, 0);
    assert.equal(
      JSON.stringify(await copy.entryRepository.list()),
      originalTitle,
    );

    await app.calendarPlanRepository.remove([moved]);
    assert.equal((await app.calendarPlanRepository.list())[0].id, second.id);
    assert.equal(
      JSON.stringify(await app.entryRepository.list()),
      originalTitle,
    );
    await app.entryRepository.remove(mediaId);
    assert.equal((await app.calendarPlanRepository.list()).length, 0);
  } finally {
    original.close();
    target.close();
  }
});

test("calendar migration keeps anytime plans and sorts local times through restore", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(`CREATE TABLE calendar_plans (
      id TEXT PRIMARY KEY, media_id TEXT, day TEXT, label TEXT
    );
    INSERT INTO calendar_plans VALUES ('old', 'title', '2026-12-23', '')`);
    const app = openDatabase(db);
    const repo = app.calendarPlanRepository;
    const [old] = await repo.list();
    assert.equal(old.time, null);
    assert.equal(old.reminder, false);
    assert.equal(old.rangeId, null);
    await repo.remove([old]);
    const mediaId = await app.entryRepository.save({
      ...model.emptyDraft(),
      title: "Timed",
    });
    const draft = { mediaId, day: old.day, label: "" };
    await repo.save(draft);
    const late = await repo.save({ ...draft, time: "23:59", reminder: true });
    await repo.save({ ...draft, time: "00:00" });
    await assert.rejects(repo.save({ ...draft, time: "24:00" }));
    await assert.rejects(repo.save({ ...draft, reminder: true }));
    const snapshot = await app.backupRepository.exportSnapshot();
    await app.backupRepository.replaceLibrary(snapshot);
    assert.deepEqual(
      Array.from(await repo.list(), (plan) => [plan.time, plan.reminder]),
      [
        ["00:00", false],
        ["23:59", true],
        [null, false],
      ],
    );
    for (const overrides of [
      { time: "9:00" },
      { time: null },
      { reminder: 1 },
    ]) {
      assert.throws(
        () =>
          backup.validateBackup({
            ...snapshot,
            plans: [{ ...late, ...overrides }],
          }),
        { kind: "invalid" },
      );
    }
    const legacy = backup.validateBackup({
      ...snapshot,
      version: 4,
      plans: [{ ...draft, id: "old" }],
    });
    assert.equal(legacy.plans[0].time, null);
    assert.equal(legacy.plans[0].reminder, false);
  } finally {
    db.close();
  }
});

test("today uses the device's local calendar date even when UTC is on another day", () => {
  const previousZone = process.env.TZ;
  const instant = new Date("2026-12-19T01:00:00Z");
  try {
    process.env.TZ = "America/Sao_Paulo";
    assert.equal(model.todayCalendarDate(instant), "2026-12-18");
    process.env.TZ = "Asia/Tokyo";
    assert.equal(model.todayCalendarDate(instant), "2026-12-19");
  } finally {
    if (previousZone === undefined) delete process.env.TZ;
    else process.env.TZ = previousZone;
  }
});
