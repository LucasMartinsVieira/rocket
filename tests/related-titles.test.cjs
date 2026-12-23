const assert = require("node:assert/strict");
const { test } = require("node:test");
const { catalog, load } = require("./helpers/catalog-module.cjs");
const { mount, nodes, text } = require("./helpers/native-ui.cjs");

const tenrai = load("providers/tenrai.ts", { "../catalog": catalog });
const records = {
  data: [
    {
      relation: "Prequel",
      entry: [
        {
          mal_id: 21,
          type: "anime",
          name: "Previous story",
          images: { jpg: { image_url: "https://example.com/prequel.jpg" } },
        },
      ],
    },
    {
      relation: "Sequel",
      entry: [{ mal_id: 23, type: "anime", name: "Next story" }],
    },
    {
      relation: "Adaptation",
      entry: [
        {
          mal_id: 21,
          type: "manga",
          name: "Original story",
          images: {
            webp: { image_url: "https://example.com/adaptation.webp" },
          },
        },
      ],
    },
    {
      relation: "Other",
      entry: [{ mal_id: 123, type: "person", name: "A person" }],
    },
    {
      relation: "Prequel",
      entry: [{ mal_id: 21, type: "anime", name: "Duplicate" }],
    },
  ],
};

test("related titles preserve Tenrai’s direction and match saved titles by type and MAL ID", async () => {
  const model = load("relatedTitles.ts", {
    "./catalog": catalog,
    "./providers/tenrai": tenrai,
    "./discovery": {
      loadDiscovery: async (path, parse) => {
        assert.equal(path, "anime/22/relations?sfw=true");
        return { data: parse(records) };
      },
    },
  });
  const root = {
    type: "Anime",
    sourceUrl: "https://myanimelist.net/anime/22/A_Title",
  };
  assert.equal(model.relatedTitlePath({ ...root, type: "Manga" }), "");
  assert.equal(
    model.relatedTitlePath({
      type: "Manga",
      sourceUrl: "https://myanimelist.net/manga/22",
    }),
    "manga/22/relations?sfw=true",
  );
  assert.equal(model.relatedTitlePath({ type: "Anime", sourceUrl: "" }), "");

  const { data } = await model.getRelatedTitles(
    model.relatedTitlePath(root),
    new AbortController().signal,
  );
  assert.equal(
    data.map(({ relation }) => relation).join(", "),
    "Prequel, Sequel, Adaptation",
  );
  assert.equal(data[0].titles.length, 1);
  const [prequel] = data[0].titles;
  const [adaptation] = data[2].titles;
  assert.equal(prequel.title, "Previous story");
  assert.equal(prequel.coverUri, "https://example.com/prequel.jpg");
  assert.equal(data[1].titles[0].coverUri, "");
  assert.equal(adaptation.coverUri, "https://example.com/adaptation.webp");
  assert.equal(adaptation.adapterId, "tenrai-manga");
  const saved = {
    ...adaptation,
    id: "saved-manga",
    sourceUrl: "https://www.myanimelist.net/manga/21/Edited_title",
  };
  assert.equal(model.findSavedRelatedTitle(prequel, [saved]), undefined);
  assert.equal(model.findSavedRelatedTitle(adaptation, [saved]), saved);

  assert.equal(tenrai.readRelatedTitles({ data: [] }).length, 0);
  assert.throws(
    () => tenrai.readRelatedTitles({ data: {} }),
    /invalid related titles/,
  );
});

test("related titles load on expansion, offer retry, and open the selected relation", () => {
  let request;
  let retryCount = 0;
  const opened = [];
  const ui = mount(
    "components/RelatedTitles/RelatedTitles.tsx",
    "RelatedTitles",
    {
      title: { type: "Anime", sourceUrl: "https://myanimelist.net/anime/22" },
      onOpen: (item) => opened.push(item),
    },
    {
      react: {
        useState: (() => {
          let expanded = "";
          return () => [
            expanded,
            (value) => {
              expanded = value;
            },
          ];
        })(),
        useCallback: (fn) => fn,
      },
      "../../relatedTitles": {
        relatedTitlePath: (title) =>
          title.sourceUrl ? "anime/22/relations?sfw=true" : "",
      },
      "../../screens/DiscoveryScreen/useDiscoveryRequest": {
        useDiscoveryRequest: (load) => (load ? request : {}),
      },
      "../Icon": { Icon: "Icon" },
      "../MediaUI": { Cover: "Cover" },
    },
  );
  const button = (tree, label) =>
    nodes(tree).find(
      (node) =>
        node.type === "Pressable" &&
        (node.props.accessibilityLabel ?? text(node).trim()) === label,
    );
  let tree = ui.render();
  assert.doesNotMatch(text(tree), /Could not load/);
  request = {
    error: "Offline",
    retry: () => {
      retryCount += 1;
    },
  };
  button(tree, "Related titles").props.onPress();
  tree = ui.render();
  assert.match(text(tree), /Could not load related titles/);
  button(tree, "Retry").props.onPress();
  assert.equal(retryCount, 1);
  request = {
    result: {
      data: tenrai.readRelatedTitles(records),
      cached: true,
      fetchedAt: 1,
    },
  };
  tree = ui.render();
  assert.match(text(tree), /MyAnimeList via Tenrai/);
  const adaptationRow = button(tree, "Original story, Manga, Adaptation");
  assert.equal(
    nodes(adaptationRow).find((node) => node.type === "Cover").props.uri,
    "https://example.com/adaptation.webp",
  );
  const sequelRow = button(tree, "Next story, Anime, Sequel");
  assert.equal(
    nodes(sequelRow).find((node) => node.type === "Cover").props.uri,
    "",
  );
  adaptationRow.props.onPress();
  assert.equal(opened[0].id, "tenrai:manga:21");
  button(tree, "Related titles").props.onPress();
  assert.doesNotMatch(text(ui.render()), /Original story/);
  assert.equal(ui.render({ title: { type: "Anime", sourceUrl: "" } }), null);
});

test("related navigation keeps the source mounted and only fills a draft on explicit import", async () => {
  const model = load("model.ts");
  const related = load("relatedTitles.ts", {
    "./catalog": catalog,
    "./providers/tenrai": tenrai,
    "./discovery": {},
  });
  const root = {
    ...model.emptyDraft(),
    id: "first",
    type: "Anime",
    sourceUrl: "https://myanimelist.net/anime/22",
  };
  const saved = {
    ...model.emptyDraft(),
    id: "second",
    type: "Anime",
    sourceUrl: "https://myanimelist.net/anime/21",
  };
  const data = tenrai.readRelatedTitles(records);
  const prequel = data[0].titles[0];
  const adaptation = data[2].titles[0];
  const ui = mount(
    "../App.tsx",
    "AppBody",
    {},
    {
      "./src/AppearanceProvider": {},
      "./src/screens/AboutScreen": {},
      "./src/useAppUpdates": { useAppUpdates: () => ({}) },
      "./src/useCalendarNotifications": {
        useCalendarNotifications: () => ({}),
      },
      "./src/screens/AppearanceScreen": {},
      "react-native": {
        View: "View",
        Pressable: "Pressable",
        Text: "Text",
        Modal: "Modal",
        StyleSheet: { absoluteFill: {} },
        useWindowDimensions: () => ({ width: 400 }),
      },
      "react-native-gesture-handler": {},
      "./src/backup": {},
      "./src/components/ContextActionSheet": {},
      "./src/components/DeleteConfirmationDialog": {},
      "./src/components/Icon": { Icon: "Icon" },
      "./src/components/MediaUI": { BottomTab: "BottomTab" },
      "./src/model": model,
      "./src/relatedTitles": related,
      "./src/repositories/calendarPlanRepository": {
        calendarPlanRepository: { list: async () => [] },
      },
      "./src/repositories/entryRepository": {
        entryRepository: { list: async () => [root, saved] },
      },
      "./src/repositories/journalRepository": {
        journalRepository: { listForEntry: async () => [] },
      },
      "./src/repositories/listRepository": {
        listRepository: { list: async () => [] },
      },
      "./src/screens/BackupRestoreScreen": {},
      "./src/screens/CalendarScreen": {},
      "./src/screens/CreateListScreen": {},
      "./src/screens/CreditsScreen": {},
      "./src/screens/DiscoveryScreen": {
        CatalogDetailsPreview: "CatalogDetailsPreview",
      },
      "./src/screens/EntryModals": {
        EntryDetails: "EntryDetails",
        EntryFormModal: "EntryFormModal",
      },
      "./src/screens/LibraryScreen": { LibraryScreen: "LibraryScreen" },
      "./src/screens/ListsScreen": {},
      "./src/screens/ListViewScreen": {},
      "./src/screens/ProviderIntegrationsScreen": {},
      "./src/screens/SettingsScreen": {},
      "./src/screens/NotificationsScreen": {},
    },
  );
  const all = (type) => nodes(ui.render()).filter((node) => node.type === type);
  ui.render();
  await new Promise(setImmediate);
  all("LibraryScreen")[0].props.onOpen(root);
  all("EntryDetails")[0].props.onRelated(prequel);
  assert.deepEqual(
    all("EntryDetails").map((node) => node.props.detailEntry.id),
    ["first", "second"],
  );
  all("EntryDetails")[1].props.onRelated(adaptation);
  assert.equal(all("CatalogDetailsPreview")[0].props.title.id, adaptation.id);
  assert.equal(all("EntryDetails").length, 2);
  assert.equal(all("CatalogDetailsPreview")[0].props.saved, undefined);
  all("CatalogDetailsPreview")[0].props.onBack();
  assert.equal(all("CatalogDetailsPreview").length, 0);
  all("Modal")[0].props.onRequestClose();
  assert.equal(all("EntryDetails")[0].props.detailEntry.id, root.id);
  all("EntryDetails")[0].props.onClose();
  assert.equal(all("Modal")[0].props.visible, false);

  const imported = [];
  all("EntryFormModal")[0].props.onRelated(adaptation, (item) =>
    imported.push(item),
  );
  assert.equal(imported.length, 0);
  all("CatalogDetailsPreview")[0].props.onAdd(adaptation);
  assert.deepEqual(imported, [adaptation]);
  assert.equal(all("Modal")[0].props.visible, false);
});
