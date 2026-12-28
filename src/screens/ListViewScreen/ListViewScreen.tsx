import { useMemo, useState } from "react";
import {
  type AccessibilityActionEvent,
  FlatList,
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon } from "../../components/Icon";
import { ListAccentPicker } from "../../components/ListAccentPicker";
import { ListIconPicker } from "../../components/ListIconPicker";
import { Cover } from "../../components/MediaUI";
import { useActionStyles } from "../../components/shared/actions.styles";
import { useDialogStyles } from "../../components/shared/dialog.styles";
import { useFormStyles } from "../../components/shared/form.styles";
import {
  getWideCoverGrid,
  useLayoutStyles,
} from "../../components/shared/layout.styles";
import { useMediaStyles } from "../../components/shared/mediaPresentation.styles";
import type {
  CustomList,
  ListAccent,
  ListIcon,
  MediaEntry,
  MediaType,
} from "../../model";
import { usePalette } from "../../themeContext";
import { usePickerStyles } from "../shared/listEntryPicker.styles";
import { ReorderTitles } from "./ReorderTitles";
import { useStyles } from "./styles";

type Props = {
  list: CustomList;
  entries: MediaEntry[];
  allEntries: MediaEntry[];
  wide: boolean;
  onOpenEntry: (entry: MediaEntry) => void;
  onShowEntryActions: (entry: MediaEntry) => void;
  onToggleMembership: (entry: MediaEntry, included: boolean) => void;
  onRemoveMembership: (entry: MediaEntry) => void;
  onDeleteList: () => void;
  onReorder: (entryIds: string[]) => Promise<void>;
  onChangeAccent: (accent: ListAccent) => Promise<void>;
  onChangeIcon: (icon: ListIcon) => Promise<void>;
};

type Layout = "covers" | "table";

const typeNames: Record<MediaType, string> = {
  Anime: "Anime",
  Manga: "Manga",
  Movie: "Movies",
  "TV Show": "TV Shows",
  Book: "Books",
  Game: "Games",
};

function CoverRowSeparator() {
  const styles = useStyles();
  return <View style={styles.listViewGridSeparator} />;
}

export function ListViewScreen({
  list,
  entries,
  allEntries,
  wide,
  onOpenEntry,
  onShowEntryActions,
  onToggleMembership,
  onRemoveMembership,
  onDeleteList,
  onReorder,
  onChangeAccent,
  onChangeIcon,
}: Props) {
  const palette = usePalette();
  const layoutStyles = useLayoutStyles();
  const styles = useStyles();
  const actionStyles = useActionStyles();
  const mediaStyles = useMediaStyles();
  const dialogStyles = useDialogStyles();
  const formStyles = useFormStyles();
  const pickerStyles = usePickerStyles();
  const [appearancePicker, setAppearancePicker] = useState<
    "icon" | "accent" | null
  >(null);
  const [savingIcon, setSavingIcon] = useState(false);
  const [savingAccent, setSavingAccent] = useState(false);
  const [accentError, setAccentError] = useState("");
  const [layout, setLayout] = useState<Layout>("covers");
  const [reordering, setReordering] = useState(false);
  const [pressedEntryId, setPressedEntryId] = useState<string | null>(null);
  const reducedMotion = useReducedMotion();
  const [search, setSearch] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState("");
  const { width } = useWindowDimensions();
  const memberIds = useMemo(
    () => new Set(entries.map((entry) => entry.id)),
    [entries],
  );
  const shownEntries = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return entries.filter(
      (entry) =>
        entry.type === list.type &&
        (!term ||
          [entry.title, ...entry.alternateTitles, entry.creator]
            .join(" ")
            .toLocaleLowerCase()
            .includes(term)),
    );
  }, [entries, search, list.type]);
  const pickerEntries = useMemo(() => {
    const term = pickerSearch.trim().toLocaleLowerCase();
    return allEntries.filter(
      (entry) =>
        entry.type === list.type &&
        (!term ||
          [entry.title, ...entry.alternateTitles, entry.creator]
            .join(" ")
            .toLocaleLowerCase()
            .includes(term)),
    );
  }, [allEntries, pickerSearch, list.type]);
  const covers = layout === "covers";
  const wideGrid = wide ? getWideCoverGrid(width) : undefined;
  const columns = covers ? (wideGrid?.columns ?? 2) : 1;
  const columnStyle = wide ? layoutStyles.wideGrid : styles.listViewGridRow;

  const openPicker = () => {
    setPickerSearch("");
    setPickerOpen(true);
  };

  const openReorder = () => {
    Keyboard.dismiss();
    setPressedEntryId(null);
    setReordering(true);
  };

  const entryPressProps = (entry: MediaEntry) => ({
    onPressIn: () => setPressedEntryId(entry.id),
    onPressOut: () => setPressedEntryId(null),
    onPress: () => onOpenEntry(entry),
    onLongPress: () => {
      setPressedEntryId(null);
      onShowEntryActions(entry);
    },
    delayLongPress: 200,
    accessibilityRole: "button" as const,
    accessibilityLabel: `Open ${entry.title}`,
    accessibilityActions: [{ name: "showMenu", label: "Show title actions" }],
    onAccessibilityAction: (event: AccessibilityActionEvent) => {
      if (event.nativeEvent.actionName === "showMenu")
        onShowEntryActions(entry);
    },
  });

  const changeAccent = async (accent: ListAccent) => {
    if (savingAccent || accent === list.accent) return;
    setSavingAccent(true);
    setAccentError("");
    try {
      await onChangeAccent(accent);
    } catch {
      setAccentError("Could not change the accent. Try again.");
    } finally {
      setSavingAccent(false);
    }
  };

  return (
    <>
      <FlatList
        key={`${list.id}-${layout}-${columns}`}
        data={shownEntries}
        keyExtractor={(entry) => entry.id}
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? columnStyle : undefined}
        ItemSeparatorComponent={covers ? CoverRowSeparator : undefined}
        initialNumToRender={covers ? 4 : 12}
        maxToRenderPerBatch={covers ? 4 : 12}
        windowSize={7}
        style={layoutStyles.fill}
        contentContainerStyle={styles.listViewBody}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={styles.listViewHeader}>
            <View style={styles.listViewIntro}>
              <View style={styles.listViewTags}>
                <View style={styles.localListTag}>
                  <View
                    style={[
                      styles.localListDot,
                      { backgroundColor: palette.listAccents[list.accent] },
                    ]}
                  />
                  <Text style={styles.localListTagText}>LOCAL LIST</Text>
                </View>
                <Pressable
                  onPress={() =>
                    setAppearancePicker(
                      appearancePicker === "accent" ? null : "accent",
                    )
                  }
                  style={[actionStyles.quietAction, styles.accentButton]}
                  accessibilityRole="button"
                  accessibilityLabel="Change list accent"
                  accessibilityValue={{ text: list.accent }}
                  accessibilityState={{
                    expanded: appearancePicker === "accent",
                  }}
                >
                  <Text style={actionStyles.quietActionText}>
                    Accent: {list.accent}
                  </Text>
                  <Icon
                    name="chevronDown"
                    size={16}
                    color={palette.violetText}
                  />
                </Pressable>
                <View style={styles.listViewTagSpacer} />
                <Pressable
                  onPress={onDeleteList}
                  style={actionStyles.quietAction}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${list.name}`}
                >
                  <View style={mediaStyles.mediaTypeFact}>
                    <Icon name="trash" size={18} color={palette.error} />
                    <Text style={dialogStyles.contextRemoveText}>
                      Remove list
                    </Text>
                  </View>
                </Pressable>
              </View>
              <View style={formStyles.sectionHeader}>
                <View style={styles.listIdentity}>
                  <Icon
                    name={list.icon}
                    size={24}
                    color={palette.listAccents[list.accent]}
                  />
                  <Text
                    style={[styles.listViewTitle, styles.listIdentityTitle]}
                  >
                    {list.name}
                  </Text>
                </View>
                <Pressable
                  onPress={() =>
                    setAppearancePicker(
                      appearancePicker === "icon" ? null : "icon",
                    )
                  }
                  style={actionStyles.quietAction}
                  accessibilityRole="button"
                  accessibilityLabel="Change list icon"
                  accessibilityState={{ expanded: appearancePicker === "icon" }}
                >
                  <Icon
                    name="pencil"
                    size={18}
                    color={palette.listAccents[list.accent]}
                  />
                </Pressable>
              </View>
              {appearancePicker === "icon" ? (
                <ListIconPicker
                  value={list.icon}
                  disabled={savingIcon}
                  onChange={(icon) => {
                    setSavingIcon(true);
                    void onChangeIcon(icon).finally(() => setSavingIcon(false));
                  }}
                />
              ) : null}
              {appearancePicker === "accent" ? (
                <>
                  <ListAccentPicker
                    value={list.accent}
                    disabled={savingAccent}
                    onChange={(accent) => void changeAccent(accent)}
                  />
                  {accentError ? (
                    <Text style={styles.inlineError} accessibilityRole="alert">
                      {accentError}
                    </Text>
                  ) : null}
                </>
              ) : null}
              {list.description ? (
                <Text style={styles.listViewDescription}>
                  {list.description}
                </Text>
              ) : null}
              <View style={styles.listMetrics}>
                <Text style={styles.listMetricCount}>
                  {entries.length} {entries.length === 1 ? "title" : "titles"}
                </Text>
                <View style={styles.listMetricDivider} />
                <Text style={styles.listMetricTypes} numberOfLines={1}>
                  {list.type} list
                </Text>
              </View>
            </View>

            <View style={styles.listViewToolbar}>
              <View style={styles.listViewSearch}>
                <Icon name="search" size={20} color={palette.faint} />
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Filter this list…"
                  placeholderTextColor={palette.faint}
                  style={pickerStyles.entrySearchInput}
                  returnKeyType="search"
                  accessibilityLabel="Filter titles in this list"
                />
                {search ? (
                  <Pressable
                    onPress={() => setSearch("")}
                    style={pickerStyles.clearEntrySearch}
                    accessibilityRole="button"
                    accessibilityLabel="Clear list filter"
                  >
                    <Icon name="x" size={18} color={palette.faint} />
                  </Pressable>
                ) : null}
              </View>
              <View style={styles.listViewLayoutToggle}>
                <Pressable
                  onPress={() => setLayout("covers")}
                  style={[
                    styles.listViewLayoutButton,
                    layout === "covers" && styles.listViewLayoutButtonSelected,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Cover view"
                  accessibilityState={{ selected: layout === "covers" }}
                >
                  <Icon
                    name="grid"
                    size={18}
                    color={layout === "covers" ? palette.ink : palette.faint}
                  />
                </Pressable>
                <Pressable
                  onPress={() => setLayout("table")}
                  style={[
                    styles.listViewLayoutButton,
                    layout === "table" && styles.listViewLayoutButtonSelected,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="List view"
                  accessibilityState={{ selected: layout === "table" }}
                >
                  <Icon
                    name="list"
                    size={18}
                    color={layout === "table" ? palette.ink : palette.faint}
                  />
                </Pressable>
              </View>
              <Pressable
                onPress={openPicker}
                style={styles.listViewAddButton}
                accessibilityRole="button"
                accessibilityLabel="Add titles to list"
              >
                <Icon name="plus" size={21} color={palette.violetText} />
              </Pressable>
            </View>

            {entries.length > 1 ? (
              <Pressable
                onPress={openReorder}
                style={actionStyles.quietAction}
                accessibilityRole="button"
                accessibilityLabel="Reorder titles"
              >
                <View style={mediaStyles.mediaTypeFact}>
                  <Icon name="grip" size={18} color={palette.violetText} />
                  <Text style={actionStyles.quietActionText}>
                    Reorder titles
                  </Text>
                </View>
              </Pressable>
            ) : null}
            <View style={styles.listIntegrityNote}>
              <Icon name="list" size={18} color={palette.faint} />
              <Text style={styles.listIntegrityText}>
                Touch and hold a title for actions. The minus button removes it
                from this list only; the title stays in your library.
              </Text>
            </View>
          </View>
        }
        renderItem={({ item: entry, index }) =>
          covers ? (
            <View
              style={[
                styles.listViewGridItem,
                wideGrid && { width: wideGrid.cardWidth },
              ]}
            >
              <View
                style={[
                  styles.listViewCard,
                  pressedEntryId === entry.id && mediaStyles.entryPressed,
                  pressedEntryId === entry.id &&
                    !reducedMotion &&
                    mediaStyles.entryPressedMotion,
                ]}
              >
                <View style={styles.listViewPoster}>
                  <Pressable
                    {...entryPressProps(entry)}
                    style={styles.listViewPosterPress}
                  >
                    <Cover
                      uri={entry.coverUri}
                      type={entry.type}
                      title={entry.title}
                    />
                  </Pressable>
                  <View style={styles.listViewStatus} pointerEvents="none">
                    <View
                      style={[
                        mediaStyles.statusDot,
                        { backgroundColor: palette.statuses[entry.status] },
                      ]}
                    />
                    <Text
                      style={[
                        styles.listViewStatusText,
                        {
                          color:
                            palette.statusText[entry.status] ??
                            palette.statuses[entry.status],
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {entry.status}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => onRemoveMembership(entry)}
                    style={styles.listViewRemove}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${entry.title} from ${list.name}`}
                  >
                    <Icon name="minus" size={20} color={palette.muted} />
                  </Pressable>
                </View>
                <Pressable
                  {...entryPressProps(entry)}
                  style={styles.listViewCaption}
                >
                  <Text style={styles.listViewEntryTitle} numberOfLines={1}>
                    {entry.title}
                  </Text>
                  <Text style={styles.listViewEntryCreator} numberOfLines={1}>
                    {[entry.creator, entry.releaseYear]
                      .filter(Boolean)
                      .join(" · ") || entry.type}
                  </Text>
                  <Text style={styles.listViewEntryType}>
                    {entry.type.toUpperCase()}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View
              style={[
                styles.listViewRow,
                index === 0 && styles.listViewRowFirst,
                index === shownEntries.length - 1 && styles.listViewRowLast,
                pressedEntryId === entry.id && mediaStyles.entryPressed,
                pressedEntryId === entry.id &&
                  !reducedMotion &&
                  mediaStyles.entryPressedMotion,
              ]}
            >
              <Pressable
                {...entryPressProps(entry)}
                style={styles.listViewRowMain}
              >
                <View style={styles.listViewRowPoster}>
                  <Cover
                    uri={entry.coverUri}
                    type={entry.type}
                    title={entry.title}
                  />
                </View>
                <View style={styles.listViewRowInfo}>
                  <Text style={styles.listViewEntryTitle} numberOfLines={1}>
                    {entry.title}
                  </Text>
                  <Text style={styles.listViewEntryCreator} numberOfLines={1}>
                    {[entry.creator, entry.releaseYear]
                      .filter(Boolean)
                      .join(" · ") || entry.type}
                  </Text>
                  <Text style={styles.listViewRowStatus}>{entry.status}</Text>
                </View>
              </Pressable>
              <Pressable
                onPress={() => onRemoveMembership(entry)}
                style={styles.listViewRowRemove}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${entry.title} from ${list.name}`}
              >
                <Icon name="minus" size={20} color={palette.muted} />
              </Pressable>
            </View>
          )
        }
        ListEmptyComponent={
          <View style={styles.listViewEmpty}>
            <Text style={styles.listViewEmptyTitle}>
              {entries.length ? "No matching titles" : "This list is empty"}
            </Text>
            <Text style={styles.listViewEmptyText}>
              {entries.length
                ? "Try another search."
                : `Add ${typeNames[list.type]} from your library to build this shelf.`}
            </Text>
            {!entries.length ? (
              <Pressable
                onPress={openPicker}
                style={styles.listViewEmptyAdd}
                accessibilityRole="button"
              >
                <Icon name="plus" size={16} color={palette.onViolet} />
                <Text style={styles.listViewEmptyAddText}>Add titles</Text>
              </Pressable>
            ) : null}
          </View>
        }
        ListFooterComponent={
          <View style={styles.listViewFooter}>
            <Text style={styles.listViewFooterTitle}>
              Stored on this device
            </Text>
            <Text style={styles.listViewFooterText}>
              {entries.length} linked{" "}
              {entries.length === 1 ? "title" : "titles"} · Removing a list
              never deletes library entries.
            </Text>
          </View>
        }
      />

      {reordering ? (
        <ReorderTitles
          list={list}
          entries={entries}
          onSave={onReorder}
          onClose={() => setReordering(false)}
        />
      ) : null}

      <Modal
        visible={pickerOpen}
        animationType="slide"
        onRequestClose={() => setPickerOpen(false)}
      >
        <SafeAreaView style={layoutStyles.screen} edges={["top", "bottom"]}>
          <View style={layoutStyles.modalHeader}>
            <Pressable
              onPress={() => setPickerOpen(false)}
              style={actionStyles.closeButton}
              accessibilityRole="button"
              accessibilityLabel="Close title picker"
            >
              <Icon name="x" size={22} color={palette.ink} />
            </Pressable>
            <Text style={layoutStyles.modalTitle}>
              Add {typeNames[list.type]}
            </Text>
            <Text style={styles.pickerSelectedCount}>
              {entries.length} added
            </Text>
          </View>
          <View style={styles.pickerSearchBox}>
            <Icon name="search" size={20} color={palette.faint} />
            <TextInput
              value={pickerSearch}
              onChangeText={setPickerSearch}
              placeholder={`Filter ${list.type} titles…`}
              placeholderTextColor={palette.faint}
              style={pickerStyles.entrySearchInput}
              accessibilityLabel="Search library titles"
            />
          </View>
          <ScrollView
            contentContainerStyle={styles.pickerRows}
            keyboardShouldPersistTaps="handled"
          >
            {pickerEntries.length ? (
              pickerEntries.map((entry) => {
                const included = memberIds.has(entry.id);
                return (
                  <Pressable
                    key={entry.id}
                    onPress={() => onToggleMembership(entry, !included)}
                    style={[
                      pickerStyles.createEntryRow,
                      !included && pickerStyles.createEntryRowUnselected,
                    ]}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: included }}
                    accessibilityLabel={`${included ? "Remove" : "Add"} ${entry.title} ${included ? "from" : "to"} ${list.name}`}
                  >
                    <View style={pickerStyles.createEntryPoster}>
                      <Cover
                        uri={entry.coverUri}
                        type={entry.type}
                        title={entry.title}
                      />
                    </View>
                    <View style={pickerStyles.createEntryInfo}>
                      <Text
                        style={pickerStyles.createEntryTitle}
                        numberOfLines={1}
                      >
                        {entry.title}
                      </Text>
                      <Text
                        style={pickerStyles.createEntryFacts}
                        numberOfLines={1}
                      >
                        {entry.type}
                        {entry.releaseYear ? `  ·  ${entry.releaseYear}` : ""}
                        {entry.creator ? `  ·  ${entry.creator}` : ""}
                      </Text>
                    </View>
                    <View
                      style={[
                        pickerStyles.entryCheckbox,
                        included && pickerStyles.entryCheckboxSelected,
                      ]}
                    >
                      {included ? (
                        <Icon name="check" size={18} color={palette.onViolet} />
                      ) : null}
                    </View>
                  </Pressable>
                );
              })
            ) : (
              <View style={pickerStyles.noMatchingEntries}>
                <Text style={pickerStyles.noMatchingEntriesText}>
                  No matching {list.type} titles in your library.
                </Text>
              </View>
            )}
          </ScrollView>
          <View style={styles.pickerFooter}>
            <Pressable
              onPress={() => setPickerOpen(false)}
              style={pickerStyles.createListSubmit}
              accessibilityRole="button"
            >
              <Text style={pickerStyles.createListSubmitText}>Done</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </Modal>
    </>
  );
}
