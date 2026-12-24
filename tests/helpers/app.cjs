const { load } = require("./catalog-module.cjs");
const { mount } = require("./native-ui.cjs");

// Exercise AppBody's navigation callbacks with screen boundaries left visible.
exports.mountApp = async function mountApp({
  entries,
  related = {},
  BackHandler,
}) {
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
      "react-native-gesture-handler": {},
      "./src/backup": {},
      "./src/components/ContextActionSheet": {},
      "./src/components/DeleteConfirmationDialog": {},
      "./src/components/Icon": { Icon: "Icon" },
      "./src/components/MediaUI": { BottomTab: "BottomTab" },
      "./src/model": load("model.ts"),
      "./src/relatedTitles": related,
      "./src/repositories/calendarPlanRepository": {
        calendarPlanRepository: { list: async () => [] },
      },
      "./src/repositories/entryRepository": {
        entryRepository: { list: async () => entries },
      },
      "./src/repositories/journalRepository": {
        journalRepository: { listForEntry: async () => [] },
      },
      "./src/repositories/listRepository": {
        listRepository: { list: async () => [] },
      },
      "./src/screens/BackupRestoreScreen": {},
      "./src/screens/CalendarScreen": { CalendarScreen: "CalendarScreen" },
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
      "./src/screens/ListsScreen": { ListsScreen: "ListsScreen" },
      "./src/screens/ListViewScreen": {},
      "./src/screens/ProviderIntegrationsScreen": {},
      "./src/screens/SettingsScreen": { SettingsScreen: "SettingsScreen" },
      "./src/screens/NotificationsScreen": {
        NotificationsScreen: "NotificationsScreen",
      },
    },
    { BackHandler, StyleSheet: { absoluteFill: {} } },
  );
  ui.render();
  await new Promise(setImmediate);
  return ui;
};
