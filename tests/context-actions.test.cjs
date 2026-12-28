const assert = require("node:assert/strict");
const { test } = require("node:test");
const { mount, nodes, text } = require("./helpers/native-ui.cjs");

const statuses = [
  "Planned",
  "In Progress",
  "Completed",
  "Paused",
  "Dropped",
  "Revisiting",
];
const bookList = { id: "books", name: "Reading", type: "Book", icon: "book" };
const movieList = {
  id: "movies",
  name: "Watching",
  type: "Movie",
  icon: "film",
};
const entry = {
  id: "entry",
  title: "My title",
  type: "Book",
  creator: "Author",
  releaseYear: 2026,
  duration: 200,
  summary: "My synopsis",
  coverUri: "",
  status: "Planned",
  listIds: [],
};
function sheet(target = { kind: "entry", entry }, handlers = {}) {
  return mount(
    "components/ContextActionSheet/ContextActionSheet.tsx",
    "ContextActionSheet",
    {
      target,
      lists: [bookList, movieList],
      onClose: () => {},
      onOpen: () => {},
      onChangeStatus: async () => true,
      onToggleMembership: async () => {},
      onDuplicate: async () => {},
      onDelete: async () => {},
      ...handlers,
    },
    {
      "../../model": { STATUSES: statuses, formatDuration: () => "200 pages" },
      "../Icon": { Icon: "Icon" },
      "../MediaUI": { Cover: "Cover", statusColor: () => "#fff" },
      "../DeleteConfirmationDialog": {
        DeleteConfirmationDialog: "DeleteConfirmationDialog",
      },
    },
  );
}
const byLabel = (tree, label) =>
  nodes(tree).find((node) => node.props.accessibilityLabel === label);
const button = (tree, label) =>
  nodes(tree).find(
    (node) => node.type === "Pressable" && text(node).trim() === label,
  );
async function settle() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

test("media summary is real, details open explicitly, and backdrop/Back close without navigation", () => {
  let opened = 0;
  let closed = 0;
  const ui = sheet(undefined, {
    onOpen: () => {
      opened += 1;
    },
    onClose: () => {
      closed += 1;
    },
  });
  const tree = ui.render();
  for (const content of [
    "My title",
    "Author",
    "2026",
    "200 pages",
    "My synopsis",
  ])
    assert.ok(text(tree).includes(content));
  byLabel(tree, "Open media item details").props.onPress();
  assert.equal(opened, 1);
  const backdrop = byLabel(tree, "Close context menu");
  backdrop.props.onPress();
  tree.props.onRequestClose();
  assert.equal(closed, 2);
  assert.equal(opened, 1);
});

test("sheet entrance animates only after modal presentation and honors system reduced motion", () => {
  for (const target of [
    { kind: "entry", entry },
    { kind: "list", list: bookList, count: 0 },
  ]) {
    const ui = sheet(target);
    let tree = ui.render();
    const panel = () =>
      nodes(tree).find((node) => node.type === "AnimatedScrollView");
    assert.equal(panel().props.style[1].opacity, 0);
    assert.equal(panel().props.style[1].transform[0].translateY, 24);
    assert.equal(ui.animations.length, 0);
    tree.props.onShow();
    assert.equal(ui.animations[0].config.duration, 140);
    assert.equal(ui.animations[0].config.reduceMotion, "system");
    tree = ui.render();
    assert.equal(panel().props.style[1].opacity, 1);
    assert.equal(panel().props.style[1].transform[0].translateY, 0);
    assert.equal(
      nodes(tree).find((node) => node.type === "AnimatedView").props
        .pointerEvents,
      "none",
    );
    ui.render();
    assert.equal(ui.animations.length, 1);
    ui.unmount();
    assert.ok(ui.animations.at(-1).cancelled);
  }
});

test("status selector offers all six explicit statuses and waits for persistence", async () => {
  let selected;
  const ui = sheet(undefined, {
    onChangeStatus: async (status) => {
      selected = status;
      return true;
    },
  });
  byLabel(ui.render(), "Status: Planned").props.onPress();
  const tree = ui.render();
  for (const status of statuses) assert.ok(byLabel(tree, status));
  byLabel(tree, "Paused").props.onPress();
  assert.equal(selected, "Paused");
  assert.equal(byLabel(ui.render(), "Status: Planned").props.disabled, true);
  await settle();
  const updated = ui.render({
    target: { kind: "entry", entry: { ...entry, status: "Paused" } },
  });
  assert.ok(byLabel(updated, "Status: Paused"));
  assert.equal(byLabel(updated, "Planned"), undefined);
});

test("cancelled and failed status changes keep the selector open", async () => {
  let fail = false;
  const ui = sheet(undefined, {
    onChangeStatus: async () => {
      if (fail) throw new Error("Database unavailable");
      return false;
    },
  });
  byLabel(ui.render(), "Status: Planned").props.onPress();
  byLabel(ui.render(), "Completed").props.onPress();
  await settle();
  assert.equal(byLabel(ui.render(), "Completed").props.disabled, false);
  assert.doesNotMatch(text(ui.render()), /Could not update status/);
  fail = true;
  byLabel(ui.render(), "Completed").props.onPress();
  await settle();
  assert.ok(byLabel(ui.render(), "Completed"));
  assert.match(text(ui.render()), /Could not update status/);
});

test("list picker filters incompatible lists and uses live membership counts", async () => {
  let membership;
  const ui = sheet(undefined, {
    onToggleMembership: async (...args) => {
      membership = args;
    },
  });
  byLabel(ui.render(), "Add to list, in 0 lists").props.onPress();
  const tree = ui.render();
  assert.equal(byLabel(tree, "Watching"), undefined);
  assert.equal(
    byLabel(tree, "Reading").props.accessibilityState.checked,
    false,
  );
  byLabel(tree, "Reading").props.onPress();
  assert.deepEqual(membership, ["books", true]);
  await settle();
  const updated = ui.render({
    target: { kind: "entry", entry: { ...entry, listIds: ["books"] } },
  });
  assert.ok(byLabel(updated, "Add to list, in 1 list"));
  assert.equal(
    byLabel(updated, "Reading").props.accessibilityState.checked,
    true,
  );
  byLabel(updated, "Reading").props.onPress();
  assert.deepEqual(membership, ["books", false]);
  await settle();
});

test("cancelling removal closes the entire context flow without opening details or deleting", () => {
  for (const target of [
    { kind: "entry", entry },
    { kind: "list", list: bookList, count: 0 },
  ]) {
    let closed = 0;
    let opened = 0;
    let deleted = 0;
    const ui = sheet(target, {
      onClose: () => {
        closed += 1;
      },
      onOpen: () => {
        opened += 1;
      },
      onDelete: async () => {
        deleted += 1;
      },
    });
    button(
      ui.render(),
      target.kind === "entry" ? "Remove title" : "Remove list",
    ).props.onPress();
    const tree = ui.render();
    const confirmation = nodes(tree).find(
      (node) => node.type === "DeleteConfirmationDialog",
    );
    assert.equal(confirmation.props.embedded, true);
    assert.equal(
      nodes(tree).some((node) => node.props.style === "contextSheet"),
      false,
    );
    confirmation.props.onCancel();
    assert.equal(closed, 1);
    assert.equal(opened, 0);
    assert.equal(deleted, 0);
  }
});

test("deletion Back cannot dismiss during the actual operation", async () => {
  let finish;
  let closed = 0;
  const ui = sheet(undefined, {
    onClose: () => {
      closed += 1;
    },
    onDelete: () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  });
  button(ui.render(), "Remove title").props.onPress();
  const tree = ui.render();
  const confirmation = nodes(tree).find(
    (node) => node.type === "DeleteConfirmationDialog",
  );
  const pending = confirmation.props.onConfirm();
  tree.props.onRequestClose();
  assert.equal(closed, 0);
  finish();
  await pending;
  confirmation.props.onCancel();
  assert.equal(closed, 1);
});

test("duplicate is guarded against repeat taps and failures stay retryable", async () => {
  let copies = 0;
  let closed = 0;
  const ui = sheet(
    { kind: "list", list: bookList, count: 3 },
    {
      onClose: () => {
        closed += 1;
      },
      onDuplicate: async () => {
        copies += 1;
        if (copies === 1) throw new Error("disk full");
      },
    },
  );
  let tree = ui.render();
  assert.match(text(tree), /Reading/);
  assert.ok(byLabel(tree, "Open list details"));
  const duplicate = button(tree, "Duplicate list").props.onPress;
  duplicate();
  duplicate();
  await settle();
  tree = ui.render();
  assert.equal(copies, 1);
  assert.equal(closed, 0);
  assert.match(text(tree), /Could not duplicate list/);
  button(tree, "Duplicate list").props.onPress();
  await settle();
  assert.equal(copies, 2);
  assert.equal(closed, 1);
});

test("outside tap dismisses during duplication and late completion cannot close a newer menu", async () => {
  let finish;
  let closed = 0;
  const ui = sheet(
    { kind: "list", list: bookList, count: 0 },
    {
      onClose: () => {
        closed += 1;
      },
      onDuplicate: () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    },
  );
  const tree = ui.render();
  button(tree, "Duplicate list").props.onPress();
  byLabel(tree, "Close context menu").props.onPress();
  assert.equal(closed, 1);
  ui.unmount();
  finish();
  await settle();
  assert.equal(closed, 1);
});

function mountReorder(props, reducedMotion = false) {
  let frame;
  const offsets = [];
  const pendingRN = [];
  const pendingUI = [];
  let pauseUI = false;
  let listRef;
  const sharedValues = [];
  let sharedIndex = 0;
  const nativeGesture = () => ({});
  const pan = () => {
    const gesture = {
      enabled: (enabled) => {
        gesture.isEnabled = enabled;
        return gesture;
      },
      maxPointers: () => gesture,
      activateAfterLongPress: (delay) => {
        gesture.delay = delay;
        return gesture;
      },
      blocksExternalGesture: () => gesture,
      runOnJS: () => assert.fail("Drag must stay on the UI thread"),
      onStart: (start) => {
        gesture.start = start;
        return gesture;
      },
      onUpdate: (update) => {
        gesture.update = update;
        return gesture;
      },
      onFinalize: (finalize) => {
        gesture.finalize = finalize;
        return gesture;
      },
    };
    return gesture;
  };
  const editor = mount(
    "screens/ListViewScreen/ReorderTitles.tsx",
    "ReorderTitles",
    props,
    {
      "react-native-gesture-handler": {
        Gesture: { Native: nativeGesture, Pan: pan },
        GestureDetector: "GestureDetector",
        GestureHandlerRootView: "GestureHandlerRootView",
      },
      "../../components/ActivityControls": {
        Action: "Action",
        ActivitySheet: "ActivitySheet",
      },
      "../../components/Icon": { Icon: "Icon" },
      "../../components/MediaUI": { Cover: "Cover" },
      "react-native-reanimated": {
        __esModule: true,
        default: { View: "AnimatedView", Text: "Text", FlatList: "FlatList" },
        useSharedValue: (value) => (sharedValues[sharedIndex++] ??= { value }),
        useAnimatedRef: () => (listRef ??= {}),
        useAnimatedScrollHandler: (handler) => (listRef.onScroll = handler),
        useAnimatedStyle: (fn) => {
          const style = fn();
          for (const key of Object.keys(style)) {
            Object.defineProperty(style, key, { get: () => fn()[key] });
          }
          return style;
        },
        useDerivedValue: (fn) => ({
          get value() {
            return fn();
          },
        }),
        scrollTo: (ref, _x, y) => {
          offsets.push(y);
          ref.onScroll({ contentOffset: { y } });
        },
        useReducedMotion: () => reducedMotion,
      },
      "react-native-worklets": {
        scheduleOnRN: (fn, ...args) => pendingRN.push(() => fn(...args)),
        scheduleOnUI: (fn) => {
          if (pauseUI) pendingUI.push(fn);
          else fn();
        },
      },
    },
    {},
    {
      requestAnimationFrame: (fn) => {
        frame = fn;
        return 1;
      },
      cancelAnimationFrame: () => {
        frame = null;
      },
    },
  );
  return {
    ...editor,
    render: (props) => {
      sharedIndex = 0;
      return editor.render(props);
    },
    pendingRN,
    flushRN: () => {
      for (const call of pendingRN.splice(0)) call();
    },
    pauseUI: () => {
      pauseUI = true;
    },
    resumeUI: () => {
      pauseUI = false;
      for (const call of pendingUI.splice(0)) call();
    },
    offsets,
    tick: (time) => {
      const callback = frame;
      frame = null;
      callback?.(time);
    },
    hasFrame: () => !!frame,
  };
}

const reorderFeed = (modal) =>
  nodes(modal).find((n) => n.type === "FlatList").props;
const panFor = (modal) =>
  nodes(modal).find(
    (n) => n.type === "GestureDetector" && n.props.gesture.start,
  ).props.gesture;
const order = (modal) =>
  Array.from(reorderFeed(modal).data, (item) => item.title);
const expand = (node) => {
  if (Array.isArray(node)) return node.map(expand);
  if (!node?.props) return node;
  if (typeof node.type === "function") return expand(node.type(node.props));
  return {
    ...node,
    props: { ...node.props, children: expand(node.props.children) },
  };
};
const rawRow = (modal, title) => {
  const { data, renderItem } = reorderFeed(modal);
  const index = data.findIndex((item) => item.title === title);
  return byLabel(renderItem({ item: data[index], index }), `Reorder ${title}`);
};
const row = (modal, title) => expand(rawRow(modal, title));
const lifted = (modal) =>
  nodes(modal).find(
    (n) => n.props.importantForAccessibility === "no-hide-descendants",
  );
const rowMotion = (modal, title) =>
  nodes(row(modal, title))
    .flatMap((n) => (Array.isArray(n.props.style) ? n.props.style : []))
    .find((style) => style?.transform);

function longList(reducedMotion = false) {
  const entries = Array.from({ length: 100 }, (_, i) => ({
    ...entry,
    id: `e${i + 1}`,
    title: `Book ${i + 1}`,
  }));
  const saves = [];
  const editor = mountReorder(
    {
      list: { ...bookList, accent: "Dusk" },
      entries,
      onSave: async (ids) => saves.push(Array.from(ids)),
      onClose: () => {},
    },
    reducedMotion,
  );
  const modal = editor.render();
  const viewport = nodes(modal).find((n) => n.props.onLayout);
  const feed = reorderFeed(modal);
  const { length } = feed.getItemLayout(entries, 0);
  viewport.props.onLayout({ nativeEvent: { layout: { height: length * 4 } } });
  return { editor, saves, length };
}

test("dragging at either edge scrolls a long list, updates the preview and stops on drop or interruption", async (t) => {
  const { editor, saves, length } = longList();
  const { offsets, pendingRN } = editor;
  t.after(() => editor.unmount());
  row(editor.render(), "Book 3").props.onAccessibilityAction({
    nativeEvent: { actionName: "decrement" },
  });
  const modal = editor.render();
  const save = (modal) => byLabel(modal, "Save list order").props;
  const undo = (modal) => byLabel(modal, "Undo last move").props;
  assert.equal(save(modal).disabled, false);
  assert.equal(undo(modal).disabled, false);
  const assertActionsBlocked = async () => {
    await save(modal).onPress();
    undo(modal).onPress();
    assert.deepEqual(saves, []);
    assert.equal(reorderFeed(editor.render()).data, reorderFeed(modal).data);
  };
  const gesture = panFor(modal);
  const bottom = 4 * length - 1;
  const data = reorderFeed(modal).data;
  gesture.start({ y: length / 2 });
  assert.equal(pendingRN.length, 1);
  await assertActionsBlocked();
  editor.flushRN();
  const active = editor.render();
  assert.equal(save(active).disabled, true);
  assert.equal(undo(active).disabled, true);
  gesture.update({ y: bottom });
  for (let i = 1; i <= 60; i++) editor.tick(i * 16);
  assert.ok(offsets.at(-1) > 4 * length);
  assert.equal(pendingRN.length, 0);
  assert.equal(reorderFeed(editor.render()).data, data);
  gesture.finalize({ y: bottom }, true);
  assert.equal(editor.hasFrame(), false);
  assert.equal(pendingRN.length, 1);
  await assertActionsBlocked();
  editor.pauseUI();
  editor.flushRN();
  const committed = editor.render();
  assert.equal(lifted(committed), undefined);
  assert.notEqual(
    rawRow(committed, "Book 1").props.children[1].key,
    rawRow(active, "Book 1").props.children[1].key,
  );
  assert.equal(rowMotion(committed, "Book 1").opacity, 1);
  assert.equal(rowMotion(committed, "Book 1").transform[0].translateY, 0);
  await save(committed).onPress();
  undo(committed).onPress();
  assert.deepEqual(saves, []);
  assert.equal(reorderFeed(editor.render()).data, reorderFeed(committed).data);
  editor.resumeUI();
  const after = order(committed);
  const first = after.indexOf("Book 1");
  assert.ok(first > 6);
  const up = panFor(editor.render());
  up.start({ y: length / 2 });
  up.update({ y: 0 });
  for (let i = 1; i <= 85; i++) editor.tick(i * 16);
  assert.equal(offsets.at(-1), 0);
  assert.equal(editor.hasFrame(), false);
  up.finalize({ y: 0 }, false);
  editor.flushRN();
  assert.deepEqual(order(editor.render()), after);
  await byLabel(editor.render(), "Save list order").props.onPress();
  assert.equal(saves[0].length, 100);
  assert.equal(new Set(saves[0]).size, 100);
  assert.equal(saves[0][first], "e1");
});

test("a cancelled or unchanged drag hides its preview immediately and cannot clear the next drag", (t) => {
  const { editor, length } = longList();
  t.after(() => editor.unmount());
  for (const success of [false, true]) {
    const gesture = panFor(editor.render());
    const start = length * 0.5;
    gesture.start({ y: start });
    editor.flushRN();
    const preview = editor.render();
    const overlayStyle = lifted(preview).props.style.at(-1);
    gesture.update({ y: start + length });
    assert.equal(overlayStyle.opacity, 1);
    assert.equal(rowMotion(preview, "Book 1").opacity, 0);
    assert.equal(rowMotion(preview, "Book 2").transform[0].translateY, -length);
    gesture.finalize({ y: start }, success);
    assert.equal(overlayStyle.opacity, 0);
    assert.equal(rowMotion(preview, "Book 1").opacity, 1);
    assert.equal(rowMotion(preview, "Book 2").transform[0].translateY, 0);
    assert.equal(editor.pendingRN.length, 1);

    // Another pickup can't get ahead of the React commit or its UI acknowledgement.
    const attempt = panFor(editor.render());
    attempt.start({ y: start + length });
    attempt.finalize({ y: start + length * 2 }, true);
    assert.equal(editor.pendingRN.length, 1);
    editor.pauseUI();
    editor.flushRN();
    const settled = editor.render();
    assert.equal(lifted(settled), undefined);
    assert.deepEqual(order(settled).slice(0, 3), [
      "Book 1",
      "Book 2",
      "Book 3",
    ]);
    attempt.start({ y: start + length });
    assert.equal(editor.pendingRN.length, 0);
    attempt.finalize({ y: start + length * 2 }, true);
    editor.resumeUI();
  }

  const next = panFor(editor.render());
  next.start({ y: length * 1.5 });
  editor.flushRN();
  assert.ok(lifted(editor.render()));
  next.finalize({ y: length * 0.5 }, true);
  editor.flushRN();
  const settled = editor.render();
  assert.deepEqual(order(settled).slice(0, 3), ["Book 2", "Book 1", "Book 3"]);
  assert.equal(row(settled, "Book 2").props.disabled, false);
});

test("tap to move validates positions, reveals the destination and supports repeated Undo", (t) => {
  const { editor, length, saves } = longList(true);
  t.after(() => editor.unmount());
  const modal = () => editor.render();
  const choose = (title) => row(modal(), title).props.onPress();
  const sheet = () =>
    nodes(modal()).find((n) => n.type === "ActivitySheet")?.props;
  const field = () => byLabel(modal(), "Position from 1 to 100").props;
  const action = (label) =>
    nodes(modal()).find((n) => n.props.label === label).props;
  assert.equal(modal().props.animationType, "none");
  choose("Book 2");
  assert.equal(sheet().subtitle, "Book 2");
  assert.equal(action("Move").disabled, true);
  for (const value of ["", "0", "-5", "1.5", "2e1", "101"]) {
    field().onChangeText(value);
    assert.equal(action("Move").disabled, true);
    field().onSubmitEditing();
    assert.equal(order(modal())[1], "Book 2");
  }
  field().onChangeText("80");
  assert.equal(action("Move").disabled, false);
  action("Move").onPress();
  assert.equal(sheet(), undefined);
  assert.equal(order(modal())[79], "Book 2");
  assert.equal(editor.offsets.at(-1), 77.5 * length);
  choose("Book 2");
  action("Move to bottom").onPress();
  assert.equal(order(modal()).at(-1), "Book 2");
  row(modal(), "Book 2").props.onAccessibilityAction({
    nativeEvent: { actionName: "activate" },
  });
  assert.equal(action("Move to bottom").disabled, true);
  action("Move to top").onPress();
  assert.equal(order(modal())[0], "Book 2");
  choose("Book 2");
  assert.equal(action("Move to top").disabled, true);
  sheet().onClose();
  for (const index of [99, 79, 1]) {
    byLabel(modal(), "Undo last move").props.onPress();
    assert.equal(order(modal())[index], "Book 2");
  }
  assert.equal(byLabel(modal(), "Save list order").props.disabled, true);
  assert.equal(byLabel(modal(), "Undo last move").props.disabled, true);
  assert.deepEqual(saves, []);
});

test("list details retain title actions and save a separate, unfiltered reorder draft", async () => {
  const members = [
    { ...entry, alternateTitles: [] },
    { ...entry, alternateTitles: [], id: "second", title: "Second" },
  ];
  const changes = [];
  const accents = [];
  let finishSave;
  let menus = 0;
  let removed = 0;
  let opened = 0;
  const ui = mount(
    "screens/ListViewScreen/ListViewScreen.tsx",
    "ListViewScreen",
    {
      list: { ...bookList, accent: "Dusk" },
      entries: members,
      allEntries: members,
      wide: false,
      onOpenEntry: () => {
        opened += 1;
      },
      onShowEntryActions: () => {
        menus += 1;
      },
      onToggleMembership: () => {},
      onRemoveMembership: () => {},
      onDeleteList: () => {
        removed += 1;
      },
      onReorder: async (ids) => {
        changes.push(Array.from(ids));
        if (changes.length === 1) throw new Error("Write failed");
        await new Promise((resolve) => {
          finishSave = resolve;
        });
      },
      onChangeAccent: async (accent) => {
        accents.push(accent);
      },
      onChangeIcon: async () => {},
    },
    {
      "./ReorderTitles": { ReorderTitles: "ReorderTitles" },
      "react-native-reanimated": {
        useReducedMotion: () => false,
      },
      "../../components/Icon": { Icon: "Icon" },
      "../../components/ListAccentPicker": {
        ListAccentPicker: "ListAccentPicker",
      },
      "../../components/ListIconPicker": { ListIconPicker: "ListIconPicker" },
      "../../components/MediaUI": {
        Cover: "Cover",
        statusColor: () => "#fff",
        WIDE_MEDIA_CARD_WIDTH: 190,
      },
      "../../theme": { palette: {}, SPACING: { lg: 16 } },
      "../../model": {
        LIST_ACCENT_COLOR: { Dusk: "#7C3AED", Sunset: "#FF7A17" },
      },
    },
  );
  const browseList = (tree) =>
    nodes(tree).find((node) => node.type === "FlatList");
  const renderBrowse = (tree = ui.render()) => {
    const { data, renderItem, ListHeaderComponent } = browseList(tree).props;
    return [
      ListHeaderComponent,
      ...data.map((item, index) => renderItem({ item, index })),
    ];
  };
  const { data, numColumns } = browseList(ui.render()).props;
  assert.deepEqual(Array.from(data), members);
  assert.equal(numColumns, 2);
  let tree = renderBrowse();
  let editor;
  const reorderModal = (tree) => {
    const dialog = nodes(tree).find((node) => node.type === "ReorderTitles");
    if (!dialog) {
      editor?.unmount();
      editor = null;
      return;
    }
    editor ??= mountReorder(dialog.props);
    return editor.render(dialog.props);
  };
  byLabel(tree, "Open My title").props.onPressIn();
  tree = renderBrowse();
  const heldCard = nodes(tree).find(
    (node) =>
      Array.isArray(node.props.style) &&
      node.props.style.includes("listViewCard") &&
      node.props.style.includes("entryPressed"),
  );
  assert.ok(heldCard);
  assert.ok(heldCard.props.style.includes("entryPressedMotion"));
  byLabel(tree, "Open My title").props.onPressOut();
  tree = renderBrowse();
  assert.equal(
    nodes(tree).some(
      (node) =>
        Array.isArray(node.props.style) &&
        node.props.style.includes("entryPressed"),
    ),
    false,
  );
  assert.match(text(byLabel(tree, "Delete Reading")), /Remove list/);
  byLabel(tree, "Delete Reading").props.onPress();
  assert.equal(removed, 1);
  byLabel(tree, "Open My title").props.onLongPress();
  assert.equal(menus, 1);
  assert.equal(opened, 0);
  byLabel(tree, "List view").props.onPress();
  assert.equal(browseList(ui.render()).props.numColumns, 1);
  tree = renderBrowse();
  byLabel(tree, "Open My title").props.onLongPress();
  assert.equal(menus, 2);
  byLabel(tree, "Filter titles in this list").props.onChangeText("My title");
  tree = renderBrowse();
  assert.equal(byLabel(tree, "Open Second"), undefined);
  byLabel(tree, "Reorder titles").props.onPress();
  let modal = reorderModal(ui.render());
  assert.equal(byLabel(modal, "Open My title"), undefined);
  assert.equal(row(modal, "My title").props.onLongPress, undefined);
  assert.deepEqual(
    Array.from(
      row(modal, "My title").props.accessibilityActions,
      (action) => action.name,
    ),
    ["activate", "increment"],
  );
  assert.match(text(modal), /Reading.*2.*titles/s);
  assert.match(text(row(modal, "My title")), /2026 · Author/);
  assert.ok(
    nodes(row(modal, "My title")).some(
      (n) => n.type === "Cover" && n.props.title === "My title",
    ),
  );
  assert.equal(byLabel(modal, "Save list order").props.disabled, true);
  assert.equal(byLabel(modal, "Undo last move").props.disabled, true);
  const gesture = panFor(modal);
  assert.equal(gesture.delay, 250);
  gesture.start({ y: 115 });
  editor.flushRN();
  gesture.update({ y: 38 });
  modal = reorderModal(ui.render());
  assert.deepEqual(order(modal), ["My title", "Second"]);
  assert.equal(rowMotion(modal, "My title").transform[0].translateY, 78);
  assert.equal(byLabel(modal, "Save list order").props.disabled, true);
  assert.match(text(expand(modal)), /Second.*2026/);
  gesture.update({ y: 95 });
  modal = reorderModal(ui.render());
  assert.equal(rowMotion(modal, "My title").transform[0].translateY, 0);
  gesture.update({ y: 35 });
  gesture.finalize({ y: 35 }, false);
  editor.flushRN();
  modal = reorderModal(ui.render());
  assert.deepEqual(order(modal), ["My title", "Second"]);
  assert.equal(editor.hasFrame(), false);

  // Screen-reader users can still move the title without a drag or visible arrows.
  row(modal, "Second").props.onAccessibilityAction({
    nativeEvent: { actionName: "decrement" },
  });
  modal = reorderModal(ui.render());
  assert.deepEqual(order(modal), ["Second", "My title"]);
  byLabel(modal, "Cancel reordering").props.onPress();
  assert.equal(reorderModal(ui.render()), undefined);
  assert.equal(changes.length, 0);
  assert.equal(opened, 0);

  byLabel(renderBrowse(), "Reorder titles").props.onPress();
  modal = reorderModal(ui.render());
  const drop = panFor(modal);
  drop.start({ y: 115 });
  drop.finalize({ y: 35 }, true);
  editor.flushRN();
  byLabel(reorderModal(ui.render()), "Save list order").props.onPress();
  await settle();
  modal = reorderModal(ui.render());
  assert.match(text(modal), /Could not save the new order/);
  byLabel(modal, "Save list order").props.onPress();
  modal = reorderModal(ui.render());
  assert.equal(byLabel(modal, "Save list order").props.disabled, true);
  modal.props.onRequestClose();
  assert.ok(reorderModal(ui.render()));
  finishSave();
  await settle();
  assert.deepEqual(changes, [
    ["second", entry.id],
    ["second", entry.id],
  ]);
  tree = ui.render({ entries: [members[1], members[0]] });
  assert.equal(reorderModal(tree), undefined);
  tree = renderBrowse(tree);
  assert.equal(
    byLabel(tree, "Filter titles in this list").props.value,
    "My title",
  );
  byLabel(tree, "Open My title").props.onLongPress();
  assert.equal(menus, 3);
  byLabel(tree, "Clear list filter").props.onPress();
  assert.deepEqual(Array.from(browseList(ui.render()).props.data), [
    members[1],
    members[0],
  ]);

  byLabel(tree, "Change list accent").props.onPress();
  tree = renderBrowse();
  const picker = nodes(tree).find((node) => node.type === "ListAccentPicker");
  assert.equal(picker.props.value, "Dusk");
  picker.props.onChange("Sunset");
  assert.equal(
    nodes(renderBrowse()).find((node) => node.type === "ListAccentPicker").props
      .disabled,
    true,
  );
  await settle();
  assert.deepEqual(accents, ["Sunset"]);
  tree = renderBrowse(ui.render({ list: { ...bookList, accent: "Sunset" } }));
  assert.equal(
    byLabel(tree, "Change list accent").props.accessibilityValue.text,
    "Sunset",
  );
});
