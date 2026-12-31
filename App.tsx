import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  BackHandler,
  Keyboard,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { useStyles } from "./App.styles";
import { AppearanceProvider } from "./src/AppearanceProvider";
import {
  type DatePreference,
  type DatePrompt,
  datesForStatus,
  type ActivityDates as EntryActivityDates,
  prepareActivity,
} from "./src/activity";
import { restoredLibrary } from "./src/backup";
import type { CatalogResult, CreatorCredit } from "./src/catalog";
import {
  DateQuestion,
  FinishDateEditor,
} from "./src/components/ActivityHistory";
import {
  ContextActionSheet,
  type ContextTarget,
} from "./src/components/ContextActionSheet";
import { DeleteConfirmationDialog } from "./src/components/DeleteConfirmationDialog";
import { Icon } from "./src/components/Icon";
import type { CollectionLayout } from "./src/components/LibraryControls";
import { BottomTab, isUsableImageUrl } from "./src/components/MediaUI";
import { useActionStyles } from "./src/components/shared/actions.styles";
import { useLayoutStyles } from "./src/components/shared/layout.styles";
import {
  completionIndex,
  DEFAULT_LIBRARY_SORT,
  DEFAULT_LIST_SORT,
  type FinishFilter,
  filterLibrary,
  type LibrarySort,
  type ListSort,
  sortLibrary,
} from "./src/library";
import {
  type CalendarPlan,
  CREATOR_ROLE,
  type CustomList,
  changeDraftType,
  comparePlans,
  type EntryDraft,
  editionEntryFields,
  emptyDraft,
  entryDateError,
  type Goal,
  type GoalPeriod,
  type JournalEntry,
  type ListAccent,
  type ListIcon,
  type MediaActivity,
  type MediaEntry,
  type MediaStatus,
  type MediaType,
  openLibraryWorkId,
  originalBookTitle,
  type PlanDraft,
} from "./src/model";
import { findSavedRelatedTitle } from "./src/relatedTitles";
import { activityPreferences } from "./src/repositories/activityPreferences";
import {
  type ActivityEdit,
  activityRepository,
} from "./src/repositories/activityRepository";
import { calendarPlanRepository } from "./src/repositories/calendarPlanRepository";
import { entryRepository } from "./src/repositories/entryRepository";
import {
  type GoalDraft,
  goalRepository,
} from "./src/repositories/goalRepository";
import { journalRepository } from "./src/repositories/journalRepository";
import {
  libraryPreferences,
  listPreferences,
} from "./src/repositories/libraryPreferences";
import { listRepository } from "./src/repositories/listRepository";
import {
  type SetupStep,
  setupRepository,
} from "./src/repositories/setupRepository";
import { AboutScreen } from "./src/screens/AboutScreen";
import {
  ActivityDates,
  ActivityTabs,
  Goals,
} from "./src/screens/ActivityScreen";
import { AppearanceScreen } from "./src/screens/AppearanceScreen";
import { BackupRestoreScreen } from "./src/screens/BackupRestoreScreen";
import { CalendarScreen } from "./src/screens/CalendarScreen";
import { CreateListScreen } from "./src/screens/CreateListScreen";
import { CreditsScreen } from "./src/screens/CreditsScreen";
import {
  CatalogDetailsPreview,
  CreatorGrid,
  DiscoveryScreen,
} from "./src/screens/DiscoveryScreen";
import { EntryDetails, EntryFormModal } from "./src/screens/EntryModals";
import { LibraryScreen, LibrarySkeleton } from "./src/screens/LibraryScreen";
import { ListsScreen } from "./src/screens/ListsScreen";
import { ListViewScreen } from "./src/screens/ListViewScreen";
import { NotificationsScreen } from "./src/screens/NotificationsScreen";
import { ProviderIntegrationsScreen } from "./src/screens/ProviderIntegrationsScreen";
import { SettingsScreen } from "./src/screens/SettingsScreen";
import { SetupScreen } from "./src/screens/SetupScreen";
import { usePalette } from "./src/themeContext";
import { useAppUpdates } from "./src/useAppUpdates";
import { useCalendarNotifications } from "./src/useCalendarNotifications";

type MainTab = "library" | "discovery" | "lists" | "activity";

type ImportTitle = (result: CatalogResult) => void;
type DetailRoute = (
  | { kind: "entry"; id: string }
  | { kind: "preview"; title: CatalogResult }
  | { kind: "creator"; credit: CreatorCredit }
) & { onImport?: ImportTitle };

const tabTitles: Record<MainTab, string> = {
  library: "Library",
  discovery: "Discovery",
  lists: "Lists",
  activity: "Activity",
};

const settingsTitles = {
  settings: "Settings",
  appearance: "Appearance",
  dates: "Activity dates",
  notifications: "Notifications",
  providers: "Provider Integrations",
  credits: "Credits",
  about: "About",
  libraryUpdate: "About",
};

// Temporary: keep the loading skeleton visible during development testing.
const DEV_LIBRARY_SKELETON_MIN_MS = 1000;

export function AppBody() {
  const palette = usePalette();
  const layoutStyles = useLayoutStyles();
  const styles = useStyles();
  const actionStyles = useActionStyles();
  const [ready, setReady] = useState(false);
  const [setup, setSetup] = useState<{
    step: SetupStep;
    replay: boolean;
  } | null>(null);
  const [activities, setActivities] = useState<MediaActivity[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [period, setPeriod] = useState<GoalPeriod>("Quarter");
  const [preference, setPreference] = useState<DatePreference>("Ask me");
  const [prompt, setPrompt] = useState<DatePrompt | null>(null);
  const [section, setSection] = useState<"Calendar" | "Goals">("Calendar");
  const [editingGoal, setEditingGoal] = useState(false);
  const [editingHistory, setEditingHistory] = useState(false);
  const [finishEntry, setFinishEntry] = useState<MediaEntry | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const changingStatus = useRef(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calendarStart, setCalendarStart] = useState<{
    day: string;
    key: number;
  } | null>(null);
  const [planning, setPlanning] = useState(false);
  const [plans, setPlans] = useState<CalendarPlan[]>([]);
  const [entries, setEntries] = useState<MediaEntry[]>([]);
  const [lists, setLists] = useState<CustomList[]>([]);
  const [listEntryOrder, setListEntryOrder] = useState<
    Record<string, string[]>
  >({});
  const [tab, setTab] = useState<MainTab>("library");
  const [discoveryNested, setDiscoveryNested] = useState(false);
  const [creatingList, setCreatingList] = useState(false);
  const [viewingListId, setViewingListId] = useState<string | null>(null);
  const [deletingList, setDeletingList] = useState<CustomList | null>(null);
  const [contextSelection, setContextSelection] = useState<{
    kind: "entry" | "list";
    id: string;
  } | null>(null);
  const [settingsPage, setSettingsPage] = useState<
    keyof typeof settingsTitles | "backup" | null
  >(null);
  const backToTab =
    settingsPage === "settings" || settingsPage === "libraryUpdate";
  useEffect(() => {
    if (!settingsPage || settingsPage === "backup" || calendarOpen) return;
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        setSettingsPage(backToTab ? null : "settings");
        return true;
      },
    );
    return () => subscription.remove();
  }, [settingsPage, backToTab, calendarOpen]);
  const [layout, setLayout] = useState<CollectionLayout>("covers");
  const [typeFilter, setTypeFilter] = useState<MediaType | "All">("All");
  const [listTypeFilter, setListTypeFilter] = useState<MediaType | "All">(
    "All",
  );
  const [listSearch, setListSearch] = useState("");
  const [listLayout, setListLayout] = useState<CollectionLayout>("covers");
  const [listSort, setListSort] = useState<ListSort>(DEFAULT_LIST_SORT);
  const [statusFilter, setStatusFilter] = useState<MediaStatus | "All">("All");
  const [finishFilter, setFinishFilter] = useState<FinishFilter>("Any");
  const [librarySort, setLibrarySort] =
    useState<LibrarySort>(DEFAULT_LIBRARY_SORT);
  const [search, setSearch] = useState("");
  const [editorVisible, setEditorVisible] = useState(false);
  const [detailRoutes, setDetailRoutes] = useState<DetailRoute[]>([]);
  const [detailJournals, setDetailJournals] = useState<
    Record<string, JournalEntry[]>
  >({});
  const [detailJournalDrafts, setDetailJournalDrafts] = useState<
    Record<string, string>
  >({});
  const [draft, setDraft] = useState<EntryDraft>(emptyDraft());
  const editedDates = useRef<Partial<EntryActivityDates>>({});
  const activityPrepared = useRef(false);
  const savingEntry = useRef(false);
  const [entryBusy, setEntryBusy] = useState(false);
  const [journal, setJournal] = useState<JournalEntry[]>([]);
  const [journalDraft, setJournalDraft] = useState("");
  const [databaseError, setDatabaseError] = useState("");
  const updates = useAppUpdates({
    libraryReady: ready && !databaseError && (!setup || setup.replay),
  });
  const [formError, setFormError] = useState("");
  const { width } = useWindowDimensions();
  const wide = width >= 720;

  const refresh = async () => {
    const [nextEntries, nextLists, nextActivities] = await Promise.all([
      entryRepository.list(),
      listRepository.list(),
      activityRepository.list(),
    ]);
    const orderPairs = await Promise.all(
      nextLists.map(
        async (list) =>
          [list.id, await listRepository.getEntryIds(list.id)] as const,
      ),
    );
    setEntries(nextEntries);
    setActivities(nextActivities);
    setLists(nextLists);
    setListEntryOrder(Object.fromEntries(orderPairs));
  };

  const initialize = async () => {
    setReady(false);
    setDatabaseError("");
    try {
      const [
        nextPlans,
        nextGoals,
        preferences,
        savedSort,
        savedListSort,
        step,
      ] = await Promise.all([
        calendarPlanRepository.list(),
        goalRepository.list(),
        activityPreferences.load().catch(() => null),
        libraryPreferences.loadSort().catch(() => DEFAULT_LIBRARY_SORT),
        listPreferences.loadSort().catch(() => DEFAULT_LIST_SORT),
        setupRepository.load(),
        refresh(),
        __DEV__
          ? new Promise<void>((resolve) =>
              setTimeout(resolve, DEV_LIBRARY_SKELETON_MIN_MS),
            )
          : undefined,
      ]);
      setSetup(step ? { step, replay: false } : null);
      setPlans(nextPlans);
      setGoals(nextGoals);
      setLibrarySort(savedSort);
      setListSort(savedListSort);
      if (preferences) {
        setPreference(preferences.dates);
        setPeriod(preferences.period);
      }
      setReady(true);
    } catch {
      setDatabaseError(
        "Rocket could not open its local library. Check device storage, then try again.",
      );
      setReady(true);
    }
  };

  useEffect(() => {
    void initialize();
  }, []);

  const matchingCompletions = useMemo(
    () => completionIndex(activities, finishFilter),
    [activities, finishFilter],
  );
  const sortedEntries = useMemo(
    () => sortLibrary(entries, librarySort),
    [entries, librarySort],
  );
  const shownEntries = useMemo(
    () =>
      filterLibrary(sortedEntries, {
        search,
        type: typeFilter,
        status: statusFilter,
        completions: matchingCompletions,
      }),
    [sortedEntries, typeFilter, statusFilter, search, matchingCompletions],
  );
  const sortSaveFailed = () => {
    Alert.alert(
      "Could not save sort order",
      "Your selection will apply for this session.",
    );
  };
  const changeLibrarySort = (sort: LibrarySort) => {
    setLibrarySort(sort);
    void libraryPreferences.saveSort(sort).catch(sortSaveFailed);
  };
  const changeListSort = (sort: ListSort) => {
    setListSort(sort);
    void listPreferences.saveSort(sort).catch(sortSaveFailed);
  };

  const viewingList = lists.find((list) => list.id === viewingListId);
  const contextEntry =
    contextSelection?.kind === "entry"
      ? entries.find((entry) => entry.id === contextSelection.id)
      : undefined;
  const contextList =
    contextSelection?.kind === "list"
      ? lists.find((list) => list.id === contextSelection.id)
      : undefined;
  const contextTarget: ContextTarget | null = contextEntry
    ? { kind: "entry", entry: contextEntry }
    : contextList
      ? {
          kind: "list",
          list: contextList,
          count: entries.filter((entry) =>
            entry.listIds.includes(contextList.id),
          ).length,
        }
      : null;

  const createCustomList = async (
    name: string,
    type: MediaType,
    description: string,
    accent: ListAccent,
    entryIds: string[],
    icon: ListIcon,
  ) => {
    try {
      await listRepository.create(
        name,
        type,
        description,
        accent,
        entryIds,
        icon,
      );
      await refresh();
      setListSearch("");
      if (listTypeFilter !== "All") setListTypeFilter(type);
      return null;
    } catch (error) {
      return error instanceof Error && /unique|constraint/i.test(error.message)
        ? "A list with this name already exists."
        : "Could not create the list. Try again.";
    }
  };

  const confirmDeleteList = (list: CustomList) => {
    setDeletingList(list);
  };

  const saveMembership = async (
    mediaId: string,
    listId: string,
    included: boolean,
  ) => {
    await listRepository.setMembership(mediaId, listId, included);
    await refresh();
  };

  const changeListMembership = async (
    mediaId: string,
    listId: string,
    included: boolean,
  ) => {
    try {
      await saveMembership(mediaId, listId, included);
    } catch (error) {
      Alert.alert(
        "Could not update list",
        error instanceof Error && error.message.startsWith("Only ")
          ? error.message
          : "Try changing this title’s list membership again.",
      );
    }
  };

  const confirmRemoveFromList = (list: CustomList, entry: MediaEntry) => {
    Alert.alert(
      `Remove “${entry.title}” from this list?`,
      "The title, note, and journal stay in your library.",
      [
        { text: "Keep title", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => void changeListMembership(entry.id, list.id, false),
        },
      ],
    );
  };

  const saveListOrder = async (listId: string, orderedIds: string[]) => {
    await listRepository.reorderEntries(listId, orderedIds);
    setListEntryOrder((current) => ({ ...current, [listId]: orderedIds }));
  };

  const openEditor = (entry?: MediaEntry) => {
    if ((entry && changingStatus.current) || savingEntry.current) return;
    setDetailRoutes([]);
    setFormError("");
    editedDates.current = {};
    activityPrepared.current = false;
    setDraft(entry ? { ...entry } : emptyDraft());
    setJournal([]);
    setJournalDraft("");
    if (entry) void journalRepository.listForEntry(entry.id).then(setJournal);
    setEditorVisible(true);
  };

  const openCatalogDraft = (result: CatalogResult) => {
    openEditor();
    const original = originalBookTitle(result);
    setDraft({
      ...emptyDraft(),
      type: result.type,
      creatorRole: CREATOR_ROLE[result.type],
      ...editionEntryFields(result, result.bookEdition),
      alternateTitles: original ? [original] : [],
      creator: result.creator,
      releaseYear: result.releaseYear,
      duration: result.duration ?? null,
      sourceUrl: result.sourceUrl,
      bookEdition: result.bookEdition,
    });
  };

  const savePlan = async (draft: PlanDraft, through?: string) => {
    const saved = through
      ? await calendarPlanRepository.saveRange(draft, through)
      : [await calendarPlanRepository.save(draft)];
    setPlans((current) =>
      [...current.filter((plan) => plan.id !== draft.id), ...saved].sort(
        comparePlans,
      ),
    );
  };

  const removePlans = async (selection: CalendarPlan[]) => {
    await calendarPlanRepository.remove(selection);
    const ids = new Set(selection.map((item) => item.id));
    setPlans((current) => current.filter((plan) => !ids.has(plan.id)));
  };

  const updateEntry = (
    id: string,
    change: { updatedAt: string } & (
      | (EntryActivityDates & { status?: MediaStatus })
      | { note: string }
    ),
  ) => {
    setEntries((current) =>
      current
        .map((item) => (item.id === id ? { ...item, ...change } : item))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    );
  };

  const openFinishDate = (entry: MediaEntry) => {
    Keyboard.dismiss();
    setFinishEntry(entry);
  };

  const saveActivity = async (edit: ActivityEdit, remove = false) => {
    const { activity, updatedAt } = await activityRepository.save(edit, remove);
    setActivities((current) => {
      const rest = current.filter((item) => item.id !== activity.id);
      return remove ? rest : [activity, ...rest];
    });
    if (activity.current) {
      updateEntry(activity.mediaId, {
        startDate: remove ? null : activity.startDate,
        endDate: remove ? null : activity.endDate,
        updatedAt,
      });
    }
  };

  const saveGoal = async (draft: GoalDraft) => {
    const saved = await goalRepository.save(draft);
    setGoals((current) =>
      draft.id
        ? current.map((goal) => (goal.id === saved.id ? saved : goal))
        : [...current, saved],
    );
    if (!draft.id) {
      setPeriod(saved.period);
      await activityPreferences
        .savePeriod(saved.period)
        .catch(() =>
          Alert.alert(
            "Goal saved",
            "Could not remember the preferred period on this device.",
          ),
        );
    }
    return saved;
  };

  const removeGoal = async (id: string) => {
    await goalRepository.remove(id);
    setGoals((current) => current.filter((goal) => goal.id !== id));
  };

  const popDetails = () => setDetailRoutes((routes) => routes.slice(0, -1));

  const loadDetailJournal = async (id: string) => {
    const items = await journalRepository.listForEntry(id);
    setDetailJournals((current) => ({ ...current, [id]: items }));
  };

  const openDetails = (entry: MediaEntry, onImport?: ImportTitle) => {
    setDetailRoutes((routes) => [
      ...routes,
      { kind: "entry", id: entry.id, onImport },
    ]);
    void loadDetailJournal(entry.id).catch(() => {
      Alert.alert("Could not load journal", "Open the title again to retry.");
    });
  };

  const notifications = useCalendarNotifications({
    ready: ready && !databaseError,
    plans,
    entries,
    canNavigate:
      !setup &&
      !editorVisible &&
      !creatingList &&
      !planning &&
      !editingGoal &&
      !editingHistory &&
      !finishEntry &&
      !statusBusy &&
      !prompt &&
      settingsPage !== "backup" &&
      settingsPage !== "providers",
    onOpen: ({ day, mediaId }) => {
      setSettingsPage(null);
      setContextSelection(null);
      setDeletingList(null);
      setViewingListId(null);
      setTab("activity");
      setSection("Calendar");
      setDetailRoutes([]);
      setCalendarStart((current) => ({ day, key: (current?.key ?? 0) + 1 }));
      setCalendarOpen(false);
      const entry = entries.find((item) => item.id === mediaId);
      if (entry) openDetails(entry);
    },
  });

  const openRelated = (title: CatalogResult, onImport?: ImportTitle) => {
    const saved = findSavedRelatedTitle(title, entries);
    if (saved) openDetails(saved, onImport);
    else
      setDetailRoutes((routes) => [
        ...routes,
        { kind: "preview", title, onImport },
      ]);
  };

  // Removing the current activity leaves the title's status unchanged.
  const hasCurrentCompletion = (entry?: MediaEntry) =>
    entry?.status === "Completed" &&
    activities.some(
      (item) =>
        item.mediaId === entry.id && item.current && item.state === "Completed",
    );

  const changeStatus = async (entry: MediaEntry, status: MediaStatus) => {
    if (changingStatus.current || savingEntry.current) return false;
    if (status === entry.status) return true;
    changingStatus.current = true;
    setStatusBusy(true);
    try {
      const canReopen = hasCurrentCompletion(entry);
      const change = await prepareActivity(
        entry.status,
        { ...entry, status, ...datesForStatus(entry, status) },
        preference,
        setPrompt,
        { canReopen },
      );
      if (!change) return false;
      const result = await entryRepository.setStatus(
        entry.id,
        change.status,
        change,
        canReopen && change.status === "In Progress",
      );
      if (result) {
        updateEntry(entry.id, {
          ...result.change,
          updatedAt: result.updatedAt,
        });
        setActivities((current) => [
          ...current.filter((item) => item.mediaId !== entry.id),
          ...result.activities,
        ]);
      }
      return true;
    } finally {
      changingStatus.current = false;
      setStatusBusy(false);
    }
  };

  const addJournalEntry = async (id: string) => {
    const body = detailJournalDrafts[id]?.trim();
    if (!body) return;
    await journalRepository.create(id, body);
    setDetailJournalDrafts((current) => ({ ...current, [id]: "" }));
    // A failed refresh must not invite a second insert.
    await loadDetailJournal(id).catch(() => {
      Alert.alert(
        "Journal entry saved",
        "Could not refresh the journal. Reopen this title to see your entry.",
      );
    });
  };

  const changeDetailRating = async (id: string, rating: number | null) => {
    try {
      await entryRepository.setRating(id, rating);
      await refresh();
    } catch {
      Alert.alert("Could not save rating", "Try again.");
    }
  };

  const setValue = <K extends keyof EntryDraft>(
    key: K,
    value: EntryDraft[K],
  ) => {
    if (savingEntry.current) return;
    setFormError("");
    if (key === "status" && value !== draft.status) {
      activityPrepared.current = false;
      if (!draft.id) editedDates.current = {};
    }
    if (key === "startDate" || key === "endDate") {
      editedDates.current = { ...editedDates.current, [key]: value };
    }
    const manualDates = editedDates.current;
    setDraft((current) => {
      const next = { ...current, [key]: value };
      if (key !== "status" || current.status === next.status) return next;
      const original = entries.find((entry) => entry.id === current.id);
      if (original)
        return {
          ...next,
          ...datesForStatus(original, next.status),
          ...manualDates,
        };
      if (current.status === "Completed" && next.status === "Revisiting") {
        const { startDate, endDate } = current;
        next.pastCompletions = [
          ...(current.pastCompletions ?? []),
          { startDate, endDate },
        ];
      }
      return { ...next, ...datesForStatus(current, next.status) };
    });
  };

  const resetLibraryFilters = () => {
    setSearch("");
    setTypeFilter("All");
    setStatusFilter("All");
    setFinishFilter("Any");
  };

  const saveCurrentEntry = async () => {
    if (savingEntry.current || changingStatus.current) return;
    if (!draft.title.trim()) {
      setFormError("Enter a title to save this entry.");
      return;
    }
    if (
      draft.releaseYear !== null &&
      (!Number.isInteger(draft.releaseYear) ||
        draft.releaseYear < 1 ||
        draft.releaseYear > 9999)
    ) {
      setFormError("Enter a year from 1 to 9999, or leave year blank.");
      return;
    }
    if (
      draft.duration !== null &&
      (!Number.isSafeInteger(draft.duration) || draft.duration <= 0)
    ) {
      setFormError(
        "Duration must be a positive whole number, or leave it blank.",
      );
      return;
    }
    if (draft.coverUri.trim() && !isUsableImageUrl(draft.coverUri.trim())) {
      setFormError("Cover URL must start with http:// or https://.");
      return;
    }
    const workId = openLibraryWorkId(draft);
    const original = entries.find((entry) => entry.id === draft.id);
    if (
      workId &&
      (!original || openLibraryWorkId(original) !== workId) &&
      entries.some((entry) => openLibraryWorkId(entry) === workId)
    ) {
      setFormError(
        "Already in your library. Edit that title to change its edition.",
      );
      return;
    }
    const dateError = entryDateError(draft.startDate, draft.endDate);
    if (dateError) {
      setFormError(dateError);
      return;
    }
    setFormError("");
    savingEntry.current = true;
    setEntryBusy(true);
    try {
      const canReopen = hasCurrentCompletion(original);
      const change = activityPrepared.current
        ? draft
        : await prepareActivity(
            original?.status,
            draft,
            preference,
            setPrompt,
            { canReopen, editedDates: editedDates.current },
          );
      if (!change) return;
      const saved = { ...draft, ...change };
      if (draft.startDate !== saved.startDate)
        editedDates.current.startDate = saved.startDate;
      if (draft.endDate !== saved.endDate)
        editedDates.current.endDate = saved.endDate;
      activityPrepared.current = true;
      setDraft(saved);
      const issue = entryDateError(saved.startDate, saved.endDate);
      if (issue) {
        setFormError(issue);
        return;
      }
      const entryId = await entryRepository.save(
        saved,
        canReopen && change.status === "In Progress",
      );
      setDraft({ ...saved, id: entryId, pastCompletions: undefined });
      if (journalDraft.trim())
        await journalRepository.create(entryId, journalDraft);
      await refresh();
      if (entries.length === 0) resetLibraryFilters();
      setEditorVisible(false);
    } catch {
      setFormError(
        "Could not save entry. Your edits are still here; try again.",
      );
    } finally {
      savingEntry.current = false;
      setEntryBusy(false);
    }
  };

  const removeTitle = async (id: string) => {
    await entryRepository.remove(id);
    setPlans((current) => current.filter((plan) => plan.mediaId !== id));
  };

  const deleteCurrentEntry = async () => {
    if (!draft.id) return;
    const entryId = draft.id;
    await removeTitle(entryId);
    await refresh();
    setEditorVisible(false);
  };

  const deleteDetailEntry = async (id: string) => {
    await removeTitle(id);
    await refresh();
    setDetailRoutes((routes) =>
      routes.filter((route) => route.kind !== "entry" || route.id !== id),
    );
  };

  if (!ready) {
    return (
      <SafeAreaView style={layoutStyles.screen} edges={["top", "bottom"]}>
        <View
          style={layoutStyles.fill}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Loading library"
          accessibilityState={{ busy: true }}
        >
          <View
            style={layoutStyles.fill}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <View style={styles.topBar}>
              <Text style={styles.screenTitle}>Library</Text>
              <View style={styles.skeletonSettings} />
            </View>
            <LibrarySkeleton wide={wide} width={width} />
            <View style={[styles.floatingAdd, styles.skeletonAdd]} />
            <View style={styles.bottomBar}>
              {Object.keys(tabTitles).map((name) => (
                <View key={name} style={styles.skeletonTab}>
                  <View style={styles.skeletonTabIcon} />
                  <View style={styles.skeletonTabLabel} />
                </View>
              ))}
            </View>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (databaseError)
    return (
      <SafeAreaView style={styles.loading}>
        <Text style={styles.wordmark}>rocket</Text>
        <Text style={layoutStyles.emptyTitle}>Library unavailable</Text>
        <Text style={layoutStyles.emptyBody}>{databaseError}</Text>
        <Pressable
          style={actionStyles.primaryButton}
          onPress={() => void initialize()}
          accessibilityRole="button"
        >
          <Text style={actionStyles.primaryButtonText}>Try again</Text>
        </Pressable>
      </SafeAreaView>
    );

  const openLibrary = () => {
    setTab("library");
    setSettingsPage(null);
  };

  if (settingsPage === "backup") {
    return (
      <BackupRestoreScreen
        goalCount={goals.length}
        entries={entries}
        listCount={lists.length}
        backLabel={setup ? "Back to setup" : "Back to settings"}
        onBack={() => setSettingsPage(setup ? null : "settings")}
        onLibrary={openLibrary}
        onRestored={(backup) => {
          const library = restoredLibrary(backup);
          setEntries(library.entries);
          setActivities(backup.activities);
          setGoals(backup.goals);
          setPlans(backup.plans);
          setLists(library.lists);
          setListEntryOrder(library.order);
          setListSearch("");
          setListTypeFilter("All");
          setDetailRoutes([]);
          setDetailJournals({});
          setDetailJournalDrafts({});
          setEditorVisible(false);
          setCreatingList(false);
          setViewingListId(null);
          setDeletingList(null);
          setContextSelection(null);
          setDraft(emptyDraft());
          setJournal([]);
          setJournalDraft("");
          setFormError("");
          resetLibraryFilters();
          setSetup(null);
        }}
      />
    );
  }

  if (setup) {
    return (
      <SetupScreen
        step={setup.step}
        onRestore={() => setSettingsPage("backup")}
        onExit={
          setup.replay
            ? () => {
                setSetup(null);
                setSettingsPage("settings");
              }
            : undefined
        }
        onNavigate={async (step, type) => {
          if (!setup.replay) await setupRepository.save(step);
          if (step) {
            setSetup({ ...setup, step });
            return;
          }
          setSetup(null);
          openLibrary();
          if (type) {
            openEditor();
            setDraft(changeDraftType(emptyDraft(), type, lists));
          }
        }}
      />
    );
  }

  const showMainChrome = tab !== "discovery" || !discoveryNested;
  return (
    <SafeAreaView style={layoutStyles.screen} edges={["top", "bottom"]}>
      <View
        style={
          !calendarOpen && (showMainChrome || settingsPage)
            ? styles.topBar
            : { display: "none" }
        }
      >
        <View style={settingsPage ? layoutStyles.fill : undefined}>
          {settingsPage ? (
            <View style={styles.createListTopRow}>
              <Pressable
                onPress={() => setSettingsPage(backToTab ? null : "settings")}
                style={styles.createListBack}
                accessibilityRole="button"
                accessibilityLabel={
                  backToTab
                    ? `Back to ${tabTitles[tab].toLowerCase()}`
                    : "Back to settings"
                }
              >
                <Icon name="chevronLeft" size={22} color={palette.ink} />
              </Pressable>
              <Text
                accessibilityRole="header"
                style={[styles.screenTitle, layoutStyles.fill]}
              >
                {settingsTitles[settingsPage]}
              </Text>
            </View>
          ) : (
            <>
              <Text style={styles.wordmark}>ROCKET</Text>
              {viewingList ? (
                <View style={styles.createListTopRow}>
                  <Pressable
                    onPress={() => setViewingListId(null)}
                    style={styles.createListBack}
                    accessibilityRole="button"
                    accessibilityLabel="Back to lists"
                  >
                    <Icon name="chevronLeft" size={22} color={palette.ink} />
                  </Pressable>
                  <Text style={styles.screenTitle}>Lists</Text>
                </View>
              ) : creatingList ? (
                <View style={styles.createListTopRow}>
                  <Pressable
                    onPress={() => setCreatingList(false)}
                    style={styles.createListBack}
                    accessibilityRole="button"
                    accessibilityLabel="Back to lists"
                  >
                    <Icon name="chevronLeft" size={22} color={palette.ink} />
                  </Pressable>
                  <Text style={styles.screenTitle}>New list</Text>
                </View>
              ) : (
                <Text style={styles.screenTitle}>{tabTitles[tab]}</Text>
              )}
            </>
          )}
        </View>
        {!settingsPage && !creatingList && !viewingList ? (
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => setSettingsPage("settings")}
              style={styles.settingsHeaderButton}
              accessibilityRole="button"
              accessibilityLabel="Settings"
            >
              <Icon
                name="settingsAlt"
                size={22}
                color={palette.headerActionInk}
              />
            </Pressable>
          </View>
        ) : null}
      </View>
      {settingsPage !== "providers" && settingsPage !== "credits" ? (
        <View
          style={
            settingsPage || calendarOpen ? styles.hidden : layoutStyles.fill
          }
          accessibilityElementsHidden={!!settingsPage}
          importantForAccessibility={
            settingsPage ? "no-hide-descendants" : "auto"
          }
        >
          {tab === "activity" ? (
            settingsPage ? null : section === "Calendar" ? (
              <CalendarScreen
                key={calendarStart?.key}
                initialDay={calendarStart?.day}
                renderTabs={(onToday) => (
                  <ActivityTabs
                    section={section}
                    onChange={setSection}
                    onToday={onToday}
                  />
                )}
                notificationWarning={
                  notifications.warning || notifications.error
                }
                onPlanningChange={setPlanning}
                plans={plans}
                entries={entries}
                onOpenEntry={(entry) => openDetails(entry)}
                onSavePlan={savePlan}
                onRemovePlans={removePlans}
              />
            ) : (
              <>
                <ActivityTabs section={section} onChange={setSection} />
                <Goals
                  entries={entries}
                  activities={activities}
                  onAddFinishDate={openFinishDate}
                  goals={goals}
                  period={period}
                  onOpen={(entry) => openDetails(entry)}
                  onEditing={setEditingGoal}
                  onSave={saveGoal}
                  onRemove={removeGoal}
                />
              </>
            )
          ) : tab === "discovery" ? (
            <DiscoveryScreen
              active={!settingsPage}
              entries={entries}
              onAdd={openCatalogDraft}
              onOpenSaved={openDetails}
              onRelated={openRelated}
              onNested={setDiscoveryNested}
              onConfigure={() => setSettingsPage("providers")}
            />
          ) : tab === "library" ? (
            <LibraryScreen
              updateVersion={updates.noticeVersion}
              onOpenUpdate={() => setSettingsPage("libraryUpdate")}
              onDismissUpdate={updates.dismiss}
              entries={shownEntries}
              hasAnyEntries={entries.length > 0}
              onAddFirst={() => openEditor()}
              onDiscover={() => setTab("discovery")}
              layout={layout}
              setLayout={setLayout}
              search={search}
              setSearch={setSearch}
              typeFilter={typeFilter}
              setTypeFilter={setTypeFilter}
              statusFilter={statusFilter}
              setStatusFilter={setStatusFilter}
              finishFilter={finishFilter}
              setFinishFilter={setFinishFilter}
              librarySort={librarySort}
              setLibrarySort={changeLibrarySort}
              onAddFinishDate={openFinishDate}
              wide={wide}
              width={width}
              onOpen={(entry) => void openDetails(entry)}
              onShowActions={(entry) =>
                setContextSelection({ kind: "entry", id: entry.id })
              }
            />
          ) : creatingList ? (
            <CreateListScreen
              initialType={listTypeFilter === "All" ? "Anime" : listTypeFilter}
              entries={entries}
              lists={lists}
              onCreate={createCustomList}
              onCancel={() => setCreatingList(false)}
            />
          ) : viewingList ? (
            <ListViewScreen
              list={viewingList}
              entries={(() => {
                const members = entries.filter((entry) =>
                  entry.listIds.includes(viewingList.id),
                );
                const positions = new Map(
                  (listEntryOrder[viewingList.id] ?? []).map((id, index) => [
                    id,
                    index,
                  ]),
                );
                return members.sort(
                  (a, b) =>
                    (positions.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
                    (positions.get(b.id) ?? Number.MAX_SAFE_INTEGER),
                );
              })()}
              allEntries={entries}
              wide={wide}
              onOpenEntry={(entry) => void openDetails(entry)}
              onShowEntryActions={(entry) =>
                setContextSelection({ kind: "entry", id: entry.id })
              }
              onToggleMembership={(entry, included) =>
                void changeListMembership(entry.id, viewingList.id, included)
              }
              onRemoveMembership={(entry) =>
                confirmRemoveFromList(viewingList, entry)
              }
              onDeleteList={() => confirmDeleteList(viewingList)}
              onReorder={(orderedIds) =>
                saveListOrder(viewingList.id, orderedIds)
              }
              onChangeAccent={async (accent) => {
                await listRepository.setAccent(viewingList.id, accent);
                setLists((current) =>
                  current.map((list) =>
                    list.id === viewingList.id ? { ...list, accent } : list,
                  ),
                );
              }}
              onChangeIcon={async (icon) => {
                try {
                  await listRepository.setIcon(viewingList.id, icon);
                  await refresh();
                } catch {
                  Alert.alert("Could not change icon", "Try again.");
                }
              }}
            />
          ) : (
            <ListsScreen
              lists={lists}
              entries={entries}
              order={listEntryOrder}
              search={listSearch}
              setSearch={setListSearch}
              layout={listLayout}
              setLayout={setListLayout}
              sort={listSort}
              setSort={changeListSort}
              typeFilter={listTypeFilter}
              setTypeFilter={setListTypeFilter}
              onOpen={(list) => {
                setViewingListId(list.id);
              }}
              onShowActions={(list) =>
                setContextSelection({ kind: "list", id: list.id })
              }
            />
          )}
        </View>
      ) : null}
      {settingsPage === "providers" ? (
        <ProviderIntegrationsScreen />
      ) : settingsPage === "credits" ? (
        <CreditsScreen />
      ) : settingsPage === "notifications" ? (
        !calendarOpen && (
          <NotificationsScreen
            {...notifications}
            onOpenCalendar={() => setCalendarOpen(true)}
          />
        )
      ) : settingsPage === "dates" ? (
        <ActivityDates
          preference={preference}
          onChange={async (value) => {
            await activityPreferences.saveDates(value);
            setPreference(value);
          }}
        />
      ) : settingsPage === "appearance" ? (
        <AppearanceScreen />
      ) : settingsPage === "about" || settingsPage === "libraryUpdate" ? (
        <AboutScreen updates={updates} />
      ) : settingsPage === "settings" ? (
        <SettingsScreen
          activityDates={preference}
          onOpenActivityDates={() => setSettingsPage("dates")}
          installedVersion={updates.installedVersion}
          onOpenAbout={() => setSettingsPage("about")}
          onOpenAppearance={() => setSettingsPage("appearance")}
          onOpenSetup={() => {
            setSettingsPage(null);
            setSetup({ step: "welcome", replay: true });
          }}
          onOpenNotifications={() => setSettingsPage("notifications")}
          onOpenProviderIntegrations={() => setSettingsPage("providers")}
          onOpenCredits={() => setSettingsPage("credits")}
          onOpenBackup={() => setSettingsPage("backup")}
        />
      ) : null}
      {calendarOpen ? (
        <CalendarScreen
          key={calendarStart?.key}
          initialDay={calendarStart?.day}
          backLabel={
            settingsPage === "notifications"
              ? "Back to notifications"
              : undefined
          }
          notificationWarning={notifications.warning || notifications.error}
          onPlanningChange={setPlanning}
          plans={plans}
          entries={entries}
          onBack={() => {
            setCalendarOpen(false);
            setCalendarStart(null);
          }}
          onOpenEntry={(entry) => void openDetails(entry)}
          onSavePlan={savePlan}
          onRemovePlans={removePlans}
        />
      ) : null}
      {!calendarOpen &&
      !creatingList &&
      !viewingList &&
      !settingsPage &&
      showMainChrome ? (
        <View style={styles.bottomBar}>
          <BottomTab
            label="LIBRARY"
            icon="library"
            active={tab === "library"}
            onPress={() => setTab("library")}
          />
          <BottomTab
            label="DISCOVERY"
            icon="telescope"
            active={tab === "discovery"}
            onPress={() => setTab("discovery")}
          />
          <BottomTab
            label="LISTS"
            icon="list"
            active={tab === "lists"}
            onPress={() => setTab("lists")}
          />
          <BottomTab
            label="ACTIVITY"
            icon="calendar"
            active={tab === "activity"}
            onPress={() => {
              setCalendarStart(null);
              setTab("activity");
            }}
          />
        </View>
      ) : null}

      {((tab === "library" && entries.length > 0) || tab === "lists") &&
      !creatingList &&
      !viewingList &&
      !calendarOpen &&
      !settingsPage ? (
        <Pressable
          onPress={() => {
            if (tab === "library") openEditor();
            else {
              Keyboard.dismiss();
              setCreatingList(true);
            }
          }}
          style={styles.floatingAdd}
          accessibilityRole="button"
          accessibilityLabel={tab === "library" ? "Add title" : "New list"}
        >
          <Text style={styles.floatingAddText}>
            {tab === "library" ? "＋ Add title" : "＋ New list"}
          </Text>
        </Pressable>
      ) : null}

      <EntryFormModal
        visible={editorVisible}
        saving={entryBusy}
        saveDisabled={statusBusy}
        onRelated={openRelated}
        entries={entries}
        onClose={() => {
          if (!savingEntry.current) setEditorVisible(false);
        }}
        onSave={() => void saveCurrentEntry()}
        onDelete={deleteCurrentEntry}
        draft={draft}
        setValue={setValue}
        onChangeType={(type) => {
          if (savingEntry.current) return;
          setFormError("");
          setDraft((current) => changeDraftType(current, type, lists));
        }}
        journal={journal}
        journalDraft={journalDraft}
        setJournalDraft={setJournalDraft}
        formError={formError}
      />
      <Modal
        visible={detailRoutes.length > 0}
        animationType="slide"
        onRequestClose={popDetails}
      >
        <SafeAreaView style={layoutStyles.screen} edges={["top", "bottom"]}>
          <View style={layoutStyles.fill}>
            {detailRoutes.map((route, index) => {
              const active = index === detailRoutes.length - 1;
              const entry =
                route.kind === "entry"
                  ? entries.find(({ id }) => id === route.id)
                  : undefined;
              const openTitle = (title: CatalogResult) =>
                openRelated(title, route.onImport);
              const openCreator = (credit: CreatorCredit) =>
                setDetailRoutes((routes) => [
                  ...routes,
                  { kind: "creator", credit, onImport: route.onImport },
                ]);
              return (
                <View
                  // biome-ignore lint/suspicious/noArrayIndexKey: Layers retain their position until popped.
                  key={`${index}-${route.kind}-${entry?.id ?? ""}`}
                  style={[StyleSheet.absoluteFill, layoutStyles.screen]}
                  pointerEvents={active ? "auto" : "none"}
                  accessibilityElementsHidden={!active}
                  importantForAccessibility={
                    active ? "auto" : "no-hide-descendants"
                  }
                >
                  {entry ? (
                    <EntryDetails
                      detailEntry={entry}
                      activities={activities.filter(
                        (a) => a.mediaId === entry.id,
                      )}
                      onHistoryEditing={setEditingHistory}
                      onActivity={saveActivity}
                      backLabel={
                        index > 0
                          ? "Back to previous title"
                          : editorVisible
                            ? "Back to lookup"
                            : calendarOpen ||
                                (tab === "activity" && section === "Calendar")
                              ? "Back to calendar"
                              : tab === "activity"
                                ? "Back to goal"
                                : tab === "discovery"
                                  ? "Back to Discovery"
                                  : undefined
                      }
                      plans={plans.filter((plan) => plan.mediaId === entry.id)}
                      onPlanningChange={setPlanning}
                      onSavePlan={savePlan}
                      onRemovePlans={removePlans}
                      onClose={popDetails}
                      statusBusy={statusBusy || entryBusy}
                      onEdit={openEditor}
                      journal={detailJournals[entry.id] ?? []}
                      journalDraft={detailJournalDrafts[entry.id] ?? ""}
                      setJournalDraft={(value) =>
                        setDetailJournalDrafts((current) => ({
                          ...current,
                          [entry.id]: value,
                        }))
                      }
                      onChangeStatus={(status) => {
                        void changeStatus(entry, status).catch(() =>
                          Alert.alert(
                            "Could not update status",
                            "Try changing the status again.",
                          ),
                        );
                      }}
                      onChangeRating={(rating) =>
                        changeDetailRating(entry.id, rating)
                      }
                      lists={lists}
                      onToggleList={(listId, included) =>
                        saveMembership(entry.id, listId, included)
                      }
                      onOpenLists={() => {
                        setDetailRoutes([]);
                        setSettingsPage(null);
                        setCalendarOpen(false);
                        setCalendarStart(null);
                        setEditorVisible(false);
                        setCreatingList(false);
                        setViewingListId(null);
                        setTab("lists");
                      }}
                      onSaveNote={async (note) => {
                        updateEntry(
                          entry.id,
                          await entryRepository.setNote(entry.id, note),
                        );
                      }}
                      onAddJournal={() => addJournalEntry(entry.id)}
                      onRemove={() => deleteDetailEntry(entry.id)}
                      onCreator={openCreator}
                      onRelated={openTitle}
                    />
                  ) : route.kind === "creator" ? (
                    <CreatorGrid
                      credit={route.credit}
                      entries={entries}
                      onBack={popDetails}
                      onTitle={openTitle}
                    />
                  ) : route.kind === "preview" ? (
                    <CatalogDetailsPreview
                      title={route.title}
                      entries={entries}
                      saved={findSavedRelatedTitle(route.title, entries)}
                      onBack={popDetails}
                      onAdd={(result) => {
                        setDetailRoutes([]);
                        (route.onImport ?? openCatalogDraft)(result);
                      }}
                      onOpenSaved={(saved) =>
                        openDetails(saved, route.onImport)
                      }
                      onCreator={openCreator}
                      onRelated={openTitle}
                    />
                  ) : null}
                </View>
              );
            })}
          </View>
        </SafeAreaView>
      </Modal>
      {deletingList ? (
        <DeleteConfirmationDialog
          visible
          target={{
            kind: "list",
            list: deletingList,
            count: entries.filter((entry) =>
              entry.listIds.includes(deletingList.id),
            ).length,
          }}
          onCancel={() => setDeletingList(null)}
          onConfirm={async () => {
            await listRepository.remove(deletingList.id);
            await refresh();
            if (viewingListId === deletingList.id) setViewingListId(null);
          }}
        />
      ) : null}
      {contextTarget ? (
        <ContextActionSheet
          key={`${contextSelection!.kind}:${contextSelection!.id}`}
          target={contextTarget}
          statusBusy={statusBusy || entryBusy}
          lists={lists}
          onClose={() => setContextSelection(null)}
          onOpen={() => {
            setContextSelection(null);
            if (contextEntry) void openDetails(contextEntry);
            else if (contextList) setViewingListId(contextList.id);
          }}
          onChangeStatus={(status) =>
            contextEntry
              ? changeStatus(contextEntry, status)
              : Promise.resolve(false)
          }
          onToggleMembership={async (listId, included) => {
            if (!contextEntry) return;
            await saveMembership(contextEntry.id, listId, included);
          }}
          onDuplicate={async () => {
            if (!contextList) return;
            await listRepository.duplicate(contextList.id);
            await refresh();
          }}
          onDelete={async () => {
            if (contextEntry) await removeTitle(contextEntry.id);
            else if (contextList) await listRepository.remove(contextList.id);
            await refresh();
          }}
        />
      ) : null}
      {finishEntry ? (
        <FinishDateEditor
          entry={finishEntry}
          activities={activities.filter(
            (activity) => activity.mediaId === finishEntry.id,
          )}
          onActivity={saveActivity}
          close={() => setFinishEntry(null)}
        />
      ) : null}
      {prompt ? (
        <DateQuestion
          key={prompt.kind}
          prompt={prompt}
          onAnswer={(answer) => {
            setPrompt(null);
            prompt.resolve(answer);
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppearanceProvider>
          <AppBody />
        </AppearanceProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
