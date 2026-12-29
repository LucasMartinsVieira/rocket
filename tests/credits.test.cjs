const assert = require("node:assert/strict");
const { test } = require("node:test");
const { load } = require("./helpers/catalog-module.cjs");
const { mount, nodes, text } = require("./helpers/native-ui.cjs");

const license = load("screens/CreditsScreen/lucideLicense.ts");
const screen = (openURL = () => assert.fail("Unexpected external link")) =>
  mount(
    "screens/CreditsScreen/CreditsScreen.tsx",
    "CreditsScreen",
    {},
    {
      "../../components/Icon": { Icon: "Icon" },
      "../../components/ActivityControls": {
        ActivitySheet: "ActivitySheet",
        Action: "Action",
      },
      "./lucideLicense": license,
    },
    { Linking: { openURL } },
  );

function press(tree, label) {
  const item = nodes(tree).find(
    (node) => node.props.onPress && text(node).includes(label),
  );
  assert.ok(item, `Missing control: ${label}`);
  item.props.onPress();
}
const sheet = (tree) =>
  nodes(tree).find((node) => node.type === "ActivitySheet");
const flush = () => new Promise((resolve) => setImmediate(resolve));

test("catalog credits identify each source and link directly to the right website", async () => {
  const opened = [];
  const ui = screen(async (url) => opened.push(url));
  const tree = ui.render();
  assert.equal(sheet(tree), undefined);
  assert.match(text(tree), /Anime and manga from MyAnimeList/);
  assert.match(text(tree), /Earlier movie and TV imports/);
  assert.doesNotMatch(text(tree), /https:|ISC License/);
  for (const [name, url] of [
    ["MDBList", "https://mdblist.com/"],
    ["IGDB", "https://www.igdb.com/"],
    ["Tenrai", "https://tenrai.org/"],
    ["OMDb", "https://www.omdbapi.com/"],
    ["Open Library", "https://openlibrary.org/"],
  ]) {
    const link = nodes(tree).find(
      (node) =>
        node.props.accessibilityRole === "link" && text(node).includes(name),
    );
    assert.ok(link.props.accessibilityLabel.includes(name));
    link.props.onPress();
    await flush();
    assert.equal(opened.at(-1), url);
  }
  assert.equal(opened.length, 5);
});

test("both notices are readable offline and dismiss without leaving Credits", () => {
  const ui = screen();
  press(ui.render(), "Catalog terms");
  const terms = sheet(ui.render());
  assert.match(text(terms), /IGDB partnership/);
  assert.match(text(terms), /CC BY-NC 4\.0/);
  assert.match(text(terms), /Neither service endorses Rocket/);
  terms.props.onClose();
  assert.equal(sheet(ui.render()), undefined);
  press(ui.render(), "Open-source licenses");
  const icons = sheet(ui.render());
  assert.ok(
    nodes(icons).some(
      (node) => node.props.selectable && text(node) === license.lucideLicense,
    ),
  );
  const done = nodes(icons.props.footer).find(
    (node) => node.props.label === "Done",
  );
  done.props.onPress();
  assert.equal(sheet(ui.render()), undefined);
  assert.match(text(ui.render()), /Data sources/);
});

test("a failed link is selectable and retry clears the error in place", async () => {
  let attempts = 0;
  const ui = screen(async () => {
    if (++attempts === 1) throw new Error("No browser");
  });
  press(ui.render(), "Catalog terms");
  press(sheet(ui.render()), "OMDb terms");
  await flush();
  const failed = sheet(ui.render());
  assert.match(text(failed), /Couldn’t open/);
  assert.ok(
    nodes(failed).some(
      (node) =>
        node.props.selectable &&
        text(node) === "https://www.omdbapi.com/legal.htm",
    ),
  );
  press(failed, "OMDb terms");
  await flush();
  assert.equal(attempts, 2);
  assert.doesNotMatch(text(sheet(ui.render())), /Couldn’t open|https:/);
});
