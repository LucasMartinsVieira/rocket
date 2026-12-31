import { type ComponentRef, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { CatalogResult, CreatorCredit } from "../../catalog";
import {
  type CatalogFilter,
  type CatalogSearchSession,
  getCatalogDetails,
  loadMoreCatalogResults,
  searchCatalog,
} from "../../catalogSearch";
import { Icon, type IconName } from "../../components/Icon";
import { Cover } from "../../components/MediaUI";
import { useActionStyles } from "../../components/shared/actions.styles";
import { useFormStyles } from "../../components/shared/form.styles";
import { useLayoutStyles } from "../../components/shared/layout.styles";
import type { MediaEntry, MediaType } from "../../model";
import { usePalette } from "../../themeContext";
import { CreatorBrowser } from "../DiscoveryScreen";
import { LookupPreview } from "./LookupPreview";
import { useStyles } from "./styles";

type Filter = {
  id: CatalogFilter;
  label: string;
  provider: string;
  icon: IconName;
};

const filtersByType: Record<MediaType | "all", Filter> = {
  all: {
    id: "all",
    label: "All media",
    provider: "All providers",
    icon: "layers",
  },
  Movie: {
    id: "mdblist-movie",
    label: "Movies",
    provider: "MDBList",
    icon: "clapperboard",
  },
  "TV Show": {
    id: "mdblist-show",
    label: "TV shows",
    provider: "MDBList",
    icon: "tv",
  },
  Book: { id: "books", label: "Books", provider: "Open Library", icon: "book" },
  Anime: {
    id: "tenrai-anime",
    label: "Anime",
    provider: "Tenrai",
    icon: "sparkles",
  },
  Manga: {
    id: "tenrai-manga",
    label: "Manga",
    provider: "Tenrai",
    icon: "bookImage",
  },
  Game: { id: "igdb", label: "Games", provider: "IGDB", icon: "gamepad" },
};
const filters = Object.values(filtersByType);

type Selection =
  | { id: string; status: "loading" }
  | { id: string; status: "failed"; error: string }
  | {
      id: string;
      status: "ready";
      details: CatalogResult;
      collapsed?: boolean;
    };

type Props = {
  visible: boolean;
  mediaType?: MediaType;
  entries: readonly MediaEntry[];
  editingEntryId?: string;
  onClose: () => void;
  onImport: (result: CatalogResult) => void;
  onRelated: (
    result: CatalogResult,
    onImport: (result: CatalogResult) => void,
  ) => void;
};

export function LookupImportScreen({
  visible,
  mediaType,
  entries,
  editingEntryId,
  onClose,
  onImport,
  onRelated,
}: Props) {
  const palette = usePalette();
  const layoutStyles = useLayoutStyles();
  const styles = useStyles();
  const actionStyles = useActionStyles();
  const formStyles = useFormStyles();
  const { width, fontScale } = useWindowDimensions();
  const compactHeader = width / fontScale < 370;
  const [creator, setCreator] = useState<CreatorCredit>();
  const [query, setQuery] = useState("");
  const draftFilter = filtersByType[mediaType ?? "all"];
  const [filter, setFilter] = useState(draftFilter);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [session, setSession] = useState<CatalogSearchSession | null>(null);
  const [selection, setSelection] = useState<Selection>();
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const requestRef = useRef<AbortController | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const viewport = useRef({ top: 0, height: 0 });
  const revealPreview = useRef(false);
  const results = session?.results ?? [];
  const attempted = Boolean(session || searching || error);
  const searchDisabled = !query.trim() || searching;

  useEffect(() => {
    if (!visible) {
      setSearching(false);
      setSelection((current) =>
        current?.status === "loading" ? undefined : current,
      );
    }
    return () => requestRef.current?.abort();
  }, [visible]);

  // Keep the query, but never reopen with another catalog's results or preview.
  useEffect(() => {
    if (visible || filter === draftFilter) return;
    setFilter(draftFilter);
    setFiltersOpen(false);
    setSession(null);
    setSelection(undefined);
    setCreator(undefined);
    setError("");
  }, [visible, filter, draftFilter]);

  const updateQuery = (value: string) => {
    requestRef.current?.abort();
    setSearching(false);
    setSession(null);
    setSelection(undefined);
    setError("");
    setQuery(value);
    setFiltersOpen(false);
  };

  const runSearch = async (target: Filter, previous?: CatalogSearchSession) => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setSearching(true);
    setFiltersOpen(false);
    setError("");
    if (!previous) {
      setSession(null);
      setSelection(undefined);
      scroll.current?.scrollTo({ y: 0, animated: false });
    }
    try {
      const next = previous
        ? await loadMoreCatalogResults(previous, controller.signal)
        : await searchCatalog(query, target.id, controller.signal);
      if (controller.signal.aborted) return;
      setSession(next);
      setError(next.errors.join("\n"));
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(
          cause instanceof Error
            ? cause.message
            : "Could not search providers.",
        );
    } finally {
      if (!controller.signal.aborted) setSearching(false);
    }
  };

  const submitQuery = () => {
    if (searchDisabled) return;
    Keyboard.dismiss();
    void runSearch(filter);
  };

  const select = async (result: CatalogResult) => {
    const { id } = result;
    revealPreview.current = true;
    if (selection?.id === id && selection.status === "ready") {
      setSelection({ ...selection, collapsed: false });
      return;
    }
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setSelection({ id, status: "loading" });
    try {
      const details = await getCatalogDetails(result, controller.signal);
      if (!controller.signal.aborted)
        setSelection({ id, status: "ready", details });
    } catch (cause) {
      if (!controller.signal.aborted)
        setSelection({
          id,
          status: "failed",
          error:
            cause instanceof Error
              ? cause.message
              : "Could not load title details.",
        });
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={layoutStyles.screen} edges={["top", "bottom"]}>
        <KeyboardAvoidingView
          style={layoutStyles.fill}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <View style={styles.header}>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                actionStyles.closeButton,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Back to add title"
            >
              <Icon name="chevronLeft" size={24} color={palette.ink} />
            </Pressable>
            <Text style={styles.heading} accessibilityRole="header">
              Lookup &amp; import
            </Text>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                styles.manual,
                pressed && styles.pressed,
              ]}
              accessibilityLabel="Manual entry"
              accessibilityRole="button"
            >
              {compactHeader ? (
                <Text style={styles.link}>Manual</Text>
              ) : (
                <>
                  <Icon name="pencil" size={16} color={palette.violetText} />
                  <Text style={styles.link}>Manual entry</Text>
                </>
              )}
            </Pressable>
          </View>
          <ScrollView
            ref={scroll}
            style={layoutStyles.fill}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            onLayout={({ nativeEvent }) => {
              viewport.current.height = nativeEvent.layout.height;
            }}
            onScroll={({ nativeEvent }) => {
              viewport.current.top = nativeEvent.contentOffset.y;
            }}
            scrollEventThrottle={32}
          >
            <View style={styles.searchBar}>
              <View style={styles.field}>
                <Icon name="search" size={20} color={palette.muted} />
                <TextInput
                  value={query}
                  onChangeText={updateQuery}
                  placeholder={
                    filter.id === "books"
                      ? "Title, author or ISBN"
                      : filter.provider === "MDBList"
                        ? "Title or IMDb ID"
                        : filter.id === "all"
                          ? "Title, author or ID"
                          : "Search by title"
                  }
                  placeholderTextColor={palette.quiet}
                  style={styles.input}
                  accessibilityLabel="Media query"
                  returnKeyType="search"
                  onSubmitEditing={submitQuery}
                />
                {query ? (
                  <Pressable
                    onPress={() => updateQuery("")}
                    style={({ pressed }) => [
                      actionStyles.quietAction,
                      pressed && styles.pressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Clear search"
                  >
                    <Icon name="x" size={18} color={palette.muted} />
                  </Pressable>
                ) : null}
              </View>
              <Pressable
                onPress={submitQuery}
                disabled={searchDisabled}
                style={({ pressed }) => [
                  styles.submit,
                  searchDisabled && styles.disabled,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Search catalog"
                accessibilityState={{ disabled: searchDisabled }}
              >
                <Icon
                  name="arrowRight"
                  size={22}
                  color={searchDisabled ? palette.muted : palette.onAccent}
                />
              </Pressable>
            </View>
            {attempted ? (
              <View style={styles.toolbar}>
                <Pressable
                  onPress={() => setFiltersOpen(!filtersOpen)}
                  style={({ pressed }) => [
                    styles.filterButton,
                    pressed && styles.pressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`Search in ${filter.label}`}
                  accessibilityState={{ expanded: filtersOpen }}
                >
                  <Icon name={filter.icon} size={17} color={palette.muted} />
                  <Text style={styles.filterText}>{filter.label}</Text>
                  <Icon
                    name={filtersOpen ? "chevronUp" : "chevronDown"}
                    size={16}
                    color={palette.muted}
                  />
                </Pressable>
                {!searching || results.length ? (
                  <Text style={styles.count} accessibilityLiveRegion="polite">
                    {`${results.length} ${results.length === 1 ? "result" : "results"}${filter.id === "all" ? "" : ` from ${filter.provider}`}`}
                  </Text>
                ) : null}
              </View>
            ) : null}
            {!attempted || filtersOpen ? (
              <View style={styles.filters}>
                {!attempted ? (
                  <Text style={styles.section} accessibilityRole="header">
                    Search in
                  </Text>
                ) : null}
                {filters.map((item) => {
                  const active = filter.id === item.id;
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => {
                        setFiltersOpen(false);
                        setFilter(item);
                        if (attempted && !active) void runSearch(item);
                        if (!attempted)
                          scroll.current?.scrollTo({ y: 0, animated: false });
                      }}
                      style={({ pressed }) => [
                        styles.filter,
                        active && styles.active,
                        pressed && styles.pressed,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`${item.label} (${item.provider})`}
                      accessibilityState={{ selected: active }}
                    >
                      <Icon
                        name={item.icon}
                        size={20}
                        color={active ? palette.violetText : palette.muted}
                      />
                      <Text style={[styles.label, active && styles.highlight]}>
                        {item.label}
                      </Text>
                      <Text
                        style={[styles.provider, active && styles.highlight]}
                      >
                        {item.provider}
                      </Text>
                      {active ? (
                        <Icon
                          name="circleCheck"
                          size={20}
                          color={palette.violetText}
                        />
                      ) : (
                        <View style={styles.radio} />
                      )}
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            {error ? (
              <Text style={formStyles.errorText} accessibilityRole="alert">
                {error}
              </Text>
            ) : null}
            {results.map((result) => {
              const current =
                selection?.id === result.id ? selection : undefined;
              if (
                visible &&
                current?.status === "ready" &&
                !current.collapsed
              ) {
                return (
                  <View
                    key={`preview:${result.id}`}
                    onLayout={({ nativeEvent }) => {
                      // Reveal the new preview once. Later changes, such as
                      // expanding related titles, should not move the reader.
                      if (!revealPreview.current || filtersOpen) return;
                      revealPreview.current = false;
                      const { y, height } = nativeEvent.layout;
                      const { top, height: available } = viewport.current;
                      if (
                        available &&
                        (y < top || y + height > top + available)
                      ) {
                        scroll.current?.scrollTo({ y, animated: false });
                      }
                    }}
                  >
                    <LookupPreview
                      result={current.details}
                      entries={entries}
                      editingEntryId={editingEntryId}
                      onCollapse={() =>
                        setSelection({ ...current, collapsed: true })
                      }
                      onEdition={(bookEdition) => {
                        revealPreview.current = true;
                        setSelection({
                          ...current,
                          details: { ...current.details, bookEdition },
                        });
                      }}
                      onCreator={setCreator}
                      onRelated={(related) => onRelated(related, onImport)}
                      onImport={onImport}
                    />
                  </View>
                );
              }
              const busy = current?.status === "loading";
              const meta = [
                filter.id === "all" && result.type,
                result.releaseYear ?? "Year unknown",
                filter.id === "all" && result.provider,
              ]
                .filter(Boolean)
                .join(" · ");
              return (
                <View key={result.id}>
                  <Pressable
                    onPress={() => void select(result)}
                    disabled={searching || busy}
                    style={({ pressed }) => [
                      styles.row,
                      pressed && styles.pressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`Preview ${result.title}`}
                    accessibilityHint={[result.creator, meta]
                      .filter(Boolean)
                      .join(", ")}
                    accessibilityState={{
                      expanded: false,
                      busy,
                      disabled: searching || busy,
                    }}
                  >
                    <View style={styles.cover}>
                      <Cover
                        uri={result.coverUri}
                        title={result.title}
                        type={result.type}
                        thumbnail
                      />
                    </View>
                    <View style={styles.copy}>
                      <Text style={styles.rowTitle} numberOfLines={2}>
                        {result.title}
                      </Text>
                      {result.creator ? (
                        <Text style={styles.creator} numberOfLines={1}>
                          {result.creator}
                        </Text>
                      ) : null}
                      <Text style={styles.meta}>{meta}</Text>
                    </View>
                    {busy ? (
                      <ActivityIndicator color={palette.violetText} />
                    ) : (
                      <Icon
                        name="chevronRight"
                        size={19}
                        color={palette.quiet}
                      />
                    )}
                  </Pressable>
                  {current?.status === "failed" ? (
                    <Text
                      style={formStyles.errorText}
                      accessibilityRole="alert"
                    >
                      {current.error} Tap the title to retry.
                    </Text>
                  ) : null}
                </View>
              );
            })}
            {searching ? (
              <ActivityIndicator
                color={palette.violetText}
                accessibilityLabel="Loading catalog results"
              />
            ) : null}
            {session?.continuation &&
            results.length > 0 &&
            !searching &&
            selection?.status !== "loading" ? (
              <Pressable
                onPress={() => void runSearch(filter, session)}
                style={({ pressed }) => [
                  actionStyles.quietAction,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
              >
                <Text style={styles.link}>Load more titles</Text>
              </Pressable>
            ) : null}
            {attempted && !results.length && !searching ? (
              <View style={layoutStyles.emptyState}>
                <Text
                  style={layoutStyles.emptyTitle}
                  accessibilityLiveRegion="polite"
                >
                  {error ? "Lookup could not complete" : "No matching titles"}
                </Text>
                <Text style={styles.emptyCopy}>
                  {error
                    ? "Try again or use manual entry."
                    : "Try another title or change the media type."}
                </Text>
              </View>
            ) : null}
            {attempted &&
            (filter.id === "all" || filter.provider === "MDBList") ? (
              <Pressable
                onPress={() =>
                  void Linking.openURL("https://mdblist.com/").catch(
                    () => undefined,
                  )
                }
                accessibilityRole="link"
                style={actionStyles.quietAction}
              >
                <Text style={styles.meta}>Movie and TV data from MDBList</Text>
              </Pressable>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
        {visible && creator ? (
          <CreatorBrowser
            credit={creator}
            entries={entries.filter(({ id }) => id !== editingEntryId)}
            onClose={() => setCreator(undefined)}
            onRelated={(result) =>
              onRelated(result, (related) => {
                setCreator(undefined);
                onImport(related);
              })
            }
            onAdd={(result) => {
              setCreator(undefined);
              onImport(result);
            }}
          />
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}
