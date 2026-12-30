const assert = require("node:assert/strict");
const { test } = require("node:test");
const { catalog, load } = require("./helpers/catalog-module.cjs");
const { mount, nodes, text } = require("./helpers/native-ui.cjs");

const books = load("providers/books.ts", { "../catalog": catalog });
const saved = {
  id: "OL10M",
  title: "Book",
  publisher: "Publisher",
  language: "English",
  format: "paperback",
  publicationYear: 2005,
  isbns: ["9780140328721"],
};

test("inline book preview opens the picker, displays the chosen edition and allows clearing it", () => {
  const changes = [];
  const ui = mount(
    "components/BookEditionControl/BookEditionControl.tsx",
    "BookEditionControl",
    {
      inline: true,
      workId: "OL123W",
      workTitle: "Book",
      lookupIsbn: saved.isbns[0],
      onChange: (edition) => changes.push(edition),
    },
    {
      "../../providers/registry": {},
      "../Icon": { Icon: "Icon" },
      "./EditionRow": {},
      "./EditionSearch": {},
    },
  );
  const inline = (props) => {
    const control = nodes(ui.render(props)).find((node) => node.props.onOpen);
    return control.type(control.props);
  };
  const picker = () =>
    nodes(ui.render()).find((node) => node.props.onClose)?.props;
  const choose = nodes(inline()).find((node) => node.type === "Pressable");
  assert.equal(text(choose).trim(), "Choose edition");
  choose.props.onPress();
  assert.equal(picker().workId, "OL123W");
  assert.equal(picker().lookupIsbn, saved.isbns[0]);
  picker().onChange(saved);
  picker().onClose();
  const selected = inline({ edition: saved });
  assert.match(
    text(selected),
    /English · Publisher\s+Paperback · 2005\s+ISBN\s+9780140328721/,
  );
  const action = (label) =>
    nodes(selected).find((node) => node.props.accessibilityLabel === label);
  action("Change edition").props.onPress();
  assert.equal(picker().edition, saved);
  picker().onClose();
  action("Clear edition").props.onPress();
  assert.deepEqual(changes, [saved, undefined]);
  assert.match(text(inline({ edition: undefined })), /Choose edition/);
});

function search(name, props, editionByIsbn) {
  const ui = mount(
    "components/BookEditionControl/EditionSearch.tsx",
    name,
    props,
    {
      "../../providers/books": books,
      "../../providers/registry": {
        catalogAdapters: { books: { editionByIsbn } },
      },
      "../Icon": { Icon: "Icon" },
      "../ActivityControls": { ActivitySheet: "Sheet", Action: "Action" },
      "./EditionRow": { EditionRow: "EditionRow" },
    },
  );
  const find = (type) =>
    nodes(ui.render()).find((node) => node.type === type)?.props;
  return {
    ...ui,
    edit: (value) => find("TextInput").onChangeText(value),
    submit: () => find("TextInput").onSubmitEditing(),
    match: () => find("EditionRow"),
  };
}

test("language search narrows choices and distinguishes unlisted from all languages", () => {
  const selected = [];
  const ui = search("LanguageSheet", {
    languages: ["English", "Portuguese", ""],
    language: "Portuguese",
    onLanguage: (name) => selected.push(name),
    onClose() {},
  });
  const choices = () =>
    nodes(ui.render()).filter((node) => node.type === "Pressable");
  ui.edit(" PORT ");
  assert.equal(choices().length, 1);
  assert.equal(choices()[0].props.accessibilityState.selected, true);
  ui.edit("unlisted");
  choices()[0].props.onPress();
  ui.edit("");
  choices()[0].props.onPress();
  assert.deepEqual(selected, ["", null]);
});

test("ISBN search validates input and lets the user choose a loaded match offline", async () => {
  const chosen = [];
  let requests = 0;
  const ui = search(
    "IsbnSheet",
    {
      editions: [saved],
      selectedId: saved.id,
      onChoose: (item) => chosen.push(item),
    },
    () => {
      requests++;
    },
  );
  ui.edit("123");
  await ui.submit();
  assert.match(text(ui.render()), /10- or 13-digit/);
  ui.edit("978-0-14-032872-1");
  await ui.submit();
  assert.equal(requests, 0);
  assert.equal(chosen.length, 0);
  assert.equal(ui.match().selected, true);
  ui.match().onPress();
  assert.deepEqual(chosen, [saved]);
});

test("changing an ISBN or closing the sheet cancels pending results", async () => {
  const pending = [];
  const ui = search(
    "IsbnSheet",
    { editions: [], workId: "OL123W" },
    (workId, isbn, signal) =>
      new Promise((resolve) => pending.push({ workId, isbn, signal, resolve })),
  );
  ui.edit("9780140328721");
  const first = ui.submit();
  ui.edit("080442957x");
  const second = ui.submit();
  assert.equal(pending[0].signal.aborted, true);
  assert.equal(pending[1].isbn, "080442957X");
  assert.equal(pending[1].workId, "OL123W");
  pending[1].resolve(undefined);
  await second;
  pending[0].resolve(saved);
  await first;
  assert.match(text(ui.render()), /No edition of this book/);
  assert.equal(ui.match(), undefined);
  const retry = ui.submit();
  ui.unmount();
  assert.equal(pending[2].signal.aborted, true);
  pending[2].resolve(saved);
  await retry;
});

test("rows lead with publisher, retain translated titles and fall back to the title", () => {
  const row = mount(
    "components/BookEditionControl/EditionRow.tsx",
    "EditionRow",
    {
      item: saved,
      workTitle: saved.title,
      selected: true,
      isbnMatch: true,
    },
    {
      "../Icon": { Icon: "Icon" },
      "../MediaUI": { Cover: "Cover" },
    },
  );
  const label = text(row.render());
  assert.match(label, /Publisher\s+2005\s+English · Paperback/);
  assert.match(label, /Selected\s+ISBN match/);
  assert.doesNotMatch(label, /Book/);
  assert.match(text(row.render({ workTitle: "Other title" })), /Book/);
  assert.match(
    text(row.render({ item: { ...saved, publisher: "" }, workTitle: "Book" })),
    /Book/,
  );
});
