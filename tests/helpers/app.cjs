const { load } = require("./catalog-module.cjs");
const { mount } = require("./native-ui.cjs");

// Exercise AppBody's navigation callbacks with screen boundaries left visible.
exports.mountApp = async function mountApp({
  entries,
  setupRepository = { load: async () => null },
  useAppUpdates = () => ({}),
  related = {},
  BackHandler,
  activityPreferences = {
    load: async () => ({ dates: "Ask me", period: "Quarter" }),
  },
  entryRepository = { list: async () => entries },
  listRepository = { list: async () => [] },
  listPreferences = {
    loadSort: async () => "Name A–Z",
    saveSort: async () => {},
  },
  libraryPreferences = {
    loadSort: async () => "Recently updated",
    saveSort: async () => {},
  },
  activityRepository = { list: async () => [] },
  calendarPlanRepository = { list: async () => [] },
  goalRepository = { list: async () => [] },
}) {
  const ui = mount(
    "../App.tsx",
    "AppBody",
    {},
    {
      "./src/AppearanceProvider": {},
      "./src/repositories/setupRepository": { setupRepository },
      "./src/screens/SetupScreen": { SetupScreen: "SetupScreen" },
      "./src/activity": load("activity.ts", { "./model": load("model.ts") }),
      "./src/components/ActivityHistory": {
        DateQuestion: "DateQuestion",
        FinishDateEditor: "FinishDateEditor",
      },
      "./src/library": load("library.ts"),
      "./src/repositories/activityPreferences": { activityPreferences },
      "./src/repositories/libraryPreferences": {
        libraryPreferences,
        listPreferences,
      },
      "./src/repositories/activityRepository": {
        activityRepository,
      },
      "./src/repositories/goalRepository": { goalRepository },
      "./src/screens/ActivityScreen": {
        ActivityTabs: "ActivityTabs",
        Goals: "Goals",
        ActivityDates: "ActivityDates",
      },
      "./src/screens/AboutScreen": {},
      "./src/useAppUpdates": { useAppUpdates },
      "./src/useCalendarNotifications": {
        useCalendarNotifications: () => ({}),
      },
      "./src/screens/AppearanceScreen": {},
      "react-native-gesture-handler": {},
      "./src/backup": {
        restoredLibrary: (backup) => ({ ...backup, order: {} }),
      },
      "./src/components/ContextActionSheet": {
        ContextActionSheet: "ContextActionSheet",
      },
      "./src/components/DeleteConfirmationDialog": {},
      "./src/components/Icon": { Icon: "Icon" },
      "./src/components/MediaUI": { BottomTab: "BottomTab" },
      "./src/model": load("model.ts"),
      "./src/relatedTitles": related,
      "./src/repositories/calendarPlanRepository": { calendarPlanRepository },
      "./src/repositories/entryRepository": {
        entryRepository,
      },
      "./src/repositories/journalRepository": {
        journalRepository: { listForEntry: async () => [] },
      },
      "./src/repositories/listRepository": {
        listRepository,
      },
      "./src/screens/BackupRestoreScreen": {
        BackupRestoreScreen: "BackupRestoreScreen",
      },
      "./src/screens/CalendarScreen": { CalendarScreen: "CalendarScreen" },
      "./src/screens/CreateListScreen": {
        CreateListScreen: "CreateListScreen",
      },
      "./src/screens/CreditsScreen": {},
      "./src/screens/DiscoveryScreen": {
        DiscoveryScreen: "DiscoveryScreen",
        CatalogDetailsPreview: "CatalogDetailsPreview",
        CreatorGrid: "CreatorGrid",
      },
      "./src/screens/EntryModals": {
        EntryDetails: "EntryDetails",
        EntryFormModal: "EntryFormModal",
      },
      "./src/screens/LibraryScreen": { LibraryScreen: "LibraryScreen" },
      "./src/screens/ListsScreen": { ListsScreen: "ListsScreen" },
      "./src/screens/ListViewScreen": { ListViewScreen: "ListViewScreen" },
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
