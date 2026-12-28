import { useMemo } from "react";
import {
  FlatList,
  Keyboard,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { Icon } from "../../components/Icon";
import {
  CollectionFilters,
  type CollectionLayout,
  CollectionToolbar,
  type SearchFilters,
} from "../../components/LibraryControls";
import { Cover } from "../../components/MediaUI";
import { useActionStyles } from "../../components/shared/actions.styles";
import {
  getWideCoverGrid,
  useLayoutStyles,
} from "../../components/shared/layout.styles";
import { useMediaStyles } from "../../components/shared/mediaPresentation.styles";
import { filterLists, LIST_SORTS, type ListSort } from "../../library";
import type { CustomList, MediaEntry } from "../../model";
import { usePalette } from "../../themeContext";
import { useStyles } from "./styles";

type Props = SearchFilters & {
  lists: CustomList[];
  entries: MediaEntry[];
  order: Record<string, string[]>;
  sort: ListSort;
  setSort: (sort: ListSort) => void;
  layout: CollectionLayout;
  setLayout: (layout: CollectionLayout) => void;
  onOpen: (list: CustomList) => void;
  onShowActions: (list: CustomList) => void;
};

export function ListsScreen({
  lists,
  entries,
  order,
  layout,
  setLayout,
  onOpen,
  onShowActions,
  ...filters
}: Props) {
  const styles = useStyles();
  const layoutStyles = useLayoutStyles();
  const actions = useActionStyles();
  const { width, fontScale = 1 } = useWindowDimensions();
  const grid = layout === "covers";
  const { cardWidth, columns } = getWideCoverGrid(
    width,
    (width < 480 ? 136 : 160) * Math.max(1, fontScale),
  );
  const { typeFilter, search, sort } = filters;
  const entriesById = useMemo(
    () => new Map(entries.map((entry) => [entry.id, entry])),
    [entries],
  );
  const visibleLists = useMemo(
    () =>
      filterLists(lists, entries, order, { type: typeFilter, search, sort }),
    [lists, entries, order, typeFilter, search, sort],
  );
  const clearType = () => filters.setTypeFilter("All");
  const hasQuery = typeFilter !== "All" || !!search.trim();

  return (
    <>
      <CollectionFilters
        {...filters}
        scope="lists"
        count={visibleLists.length}
        sortOptions={LIST_SORTS}
        onClear={clearType}
      />
      <CollectionToolbar
        noun="list"
        count={visibleLists.length}
        layout={layout}
        setLayout={setLayout}
      />
      <FlatList
        key={`${layout}-${grid ? columns : 1}-${typeFilter}-${sort}`}
        data={visibleLists}
        keyExtractor={(list) => list.id}
        numColumns={grid ? columns : 1}
        columnWrapperStyle={
          grid && columns > 1 ? layoutStyles.wideGrid : undefined
        }
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        style={layoutStyles.fill}
        contentContainerStyle={layoutStyles.collectionBody}
        windowSize={7}
        renderItem={({ item }) => {
          const ids = order[item.id] ?? [];
          const previews = ids
            .slice(0, 3)
            .map((id) => entriesById.get(id))
            .filter((entry) => entry !== undefined);
          return (
            <ListCard
              list={item}
              previews={previews}
              count={ids.length}
              cardWidth={grid ? cardWidth : undefined}
              onOpen={onOpen}
              onShowActions={onShowActions}
            />
          );
        }}
        ListEmptyComponent={
          <View style={layoutStyles.emptyState}>
            <Text style={layoutStyles.emptyTitle}>
              {hasQuery ? "No matching lists" : "No lists yet"}
            </Text>
            <Text style={layoutStyles.emptyBody}>
              {hasQuery
                ? "Try another search or media type."
                : "Create a list, then add titles here or from their details."}
            </Text>
            {hasQuery ? (
              <Pressable
                accessibilityRole="button"
                style={[actions.quietAction, styles.clear]}
                onPress={() => {
                  filters.setSearch("");
                  clearType();
                }}
              >
                <Text style={actions.quietActionText}>
                  {search.trim() ? "Clear search and filters" : "Clear filters"}
                </Text>
              </Pressable>
            ) : null}
          </View>
        }
      />
    </>
  );
}

function ListCard({
  list,
  count,
  previews,
  cardWidth,
  onOpen,
  onShowActions,
}: Pick<Props, "onOpen" | "onShowActions"> & {
  list: CustomList;
  count: number;
  previews: MediaEntry[];
  cardWidth?: number;
}) {
  const palette = usePalette();
  const styles = useStyles();
  const media = useMediaStyles();
  const reducedMotion = useReducedMotion();
  const grid = cardWidth !== undefined;
  const previewWidth = grid ? Math.min(cardWidth, 240) : 76;
  const previewHeight = previewWidth * 0.84;
  const accent = palette.listAccents[list.accent];
  const quantity = `${count} ${count === 1 ? "title" : "titles"}`;
  const showActions = () => {
    Keyboard.dismiss();
    onShowActions(list);
  };

  return (
    <View style={grid ? [styles.card, { width: cardWidth }] : styles.row}>
      <Pressable
        onPress={() => onOpen(list)}
        onLongPress={showActions}
        delayLongPress={200}
        accessibilityRole="button"
        accessibilityLabel={`Open ${list.name}, ${list.type} list, ${quantity}${list.description ? `, ${list.description}` : ""}`}
        accessibilityHint="Touch and hold for list actions"
        accessibilityActions={[
          { name: "showMenu", label: "Show list actions" },
        ]}
        onAccessibilityAction={({ nativeEvent }) => {
          if (nativeEvent.actionName === "showMenu") showActions();
        }}
        style={({ pressed }) => [
          grid ? styles.openGrid : styles.openRow,
          pressed && media.entryPressed,
          pressed && !reducedMotion && media.entryPressedMotion,
        ]}
      >
        <View
          style={[
            styles.preview,
            { width: previewWidth, height: previewHeight },
          ]}
        >
          {previews.length ? (
            <>
              {previews.map((entry, index) => (
                <View
                  key={entry.id}
                  style={[
                    styles.poster,
                    index === 0 ? styles.front : styles.back,
                    previews.length === 2 &&
                      (index === 0 ? styles.pairFront : styles.pairBack),
                    previews.length === 3 && index === 1 && styles.left,
                    previews.length === 3 && index === 2 && styles.right,
                  ]}
                >
                  <Cover
                    uri={entry.coverUri}
                    type={entry.type}
                    title={entry.title}
                    thumbnail={!grid || index > 0}
                  />
                </View>
              ))}
              <View
                style={[
                  styles.iconBadge,
                  previews.length === 1 && styles.singleBadge,
                  !grid && styles.smallBadge,
                ]}
              >
                <Icon name={list.icon} size={grid ? 18 : 14} color={accent} />
              </View>
            </>
          ) : (
            <View
              style={[styles.emptyCover, { backgroundColor: `${accent}18` }]}
            >
              <Icon name={list.icon} size={grid ? 32 : 20} color={accent} />
            </View>
          )}
        </View>
        <View style={grid ? styles.caption : styles.rowCaption}>
          <View style={grid && styles.cardHeading}>
            <Text style={styles.name} numberOfLines={2}>
              {list.name}
            </Text>
            <Text style={styles.metadata}>
              {list.type} · {quantity}
            </Text>
          </View>
          {list.description ? (
            <Text style={styles.description} numberOfLines={grid ? 2 : 1}>
              {list.description}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Actions for ${list.name}`}
        onPress={showActions}
        style={({ pressed }) => [
          styles.menu,
          grid && { top: previewHeight },
          pressed && media.entryPressed,
        ]}
      >
        <Icon name="ellipsis" size={21} color={palette.muted} />
      </Pressable>
    </View>
  );
}
