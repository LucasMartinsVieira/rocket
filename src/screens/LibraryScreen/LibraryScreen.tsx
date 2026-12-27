import { FlatList, Pressable, ScrollView, Text, View } from "react-native";
import { Icon } from "../../components/Icon";
import {
  CompletionOrder,
  FinishDateFilter,
  LibrarySearch,
} from "../../components/LibraryControls";
import { MediaTypeFilter } from "../../components/MediaTypeFilter";
import {
  MediaCard,
  MediaRow,
  StatusChip,
  ToggleButton,
} from "../../components/MediaUI";
import {
  getWideCoverGrid,
  useLayoutStyles,
} from "../../components/shared/layout.styles";
import type { CompletionSort, FinishFilter } from "../../library";
import {
  type MediaEntry,
  type MediaStatus,
  type MediaType,
  STATUSES,
} from "../../model";
import { usePalette } from "../../themeContext";
import { useStyles } from "./styles";

type Layout = "covers" | "table";

type Props = {
  updateVersion: string | null;
  onOpenUpdate: () => void;
  onDismissUpdate: () => void;
  entries: MediaEntry[];
  hasAnyEntries: boolean;
  layout: Layout;
  setLayout: (layout: Layout) => void;
  search: string;
  setSearch: (value: string) => void;
  typeFilter: MediaType | "All";
  setTypeFilter: (value: MediaType | "All") => void;
  statusFilter: MediaStatus | "All";
  setStatusFilter: (value: MediaStatus | "All") => void;
  finishFilter: FinishFilter;
  setFinishFilter: (value: FinishFilter) => void;
  completionSort: CompletionSort;
  setCompletionSort: (value: CompletionSort) => void;
  onAddFinishDate: (entry: MediaEntry) => void;
  wide: boolean;
  width: number;
  onOpen: (entry: MediaEntry) => void;
  onShowActions: (entry: MediaEntry) => void;
};

const statusLabels: Record<MediaStatus | "All", string> = {
  All: "All statuses",
  Planned: "Planned",
  "In Progress": "In Progress",
  Completed: "Completed",
  Paused: "Paused",
  Dropped: "Dropped",
  Revisiting: "Revisiting",
};

function CardRowSeparator() {
  const styles = useStyles();
  return <View style={styles.cardRowSeparator} />;
}

export function LibraryScreen({
  updateVersion,
  onOpenUpdate,
  onDismissUpdate,
  entries,
  hasAnyEntries,
  layout,
  setLayout,
  search,
  setSearch,
  typeFilter,
  setTypeFilter,
  statusFilter,
  setStatusFilter,
  finishFilter,
  setFinishFilter,
  completionSort,
  setCompletionSort,
  onAddFinishDate,
  wide,
  width,
  onOpen,
  onShowActions,
}: Props) {
  const palette = usePalette();
  const layoutStyles = useLayoutStyles();
  const styles = useStyles();
  const covers = layout === "covers";
  const wideGrid = wide ? getWideCoverGrid(width) : undefined;
  const columns = covers ? (wideGrid?.columns ?? 2) : 1;
  const columnStyle = wide ? layoutStyles.wideGrid : styles.cardRow;
  const showTableHeader = !covers && wide && entries.length > 0;
  const undated = finishFilter === "Not recorded";

  return (
    <>
      <View style={styles.libraryHeading}>
        <View style={styles.libraryTitleLine}>
          <Text style={styles.libraryTitle}>My library</Text>
          <Text style={styles.countText}>
            {entries.length} {entries.length === 1 ? "title" : "titles"}
          </Text>
        </View>
        {undated ? (
          <CompletionOrder
            value={completionSort}
            onChange={setCompletionSort}
          />
        ) : null}
      </View>
      <LibrarySearch value={search} onChange={setSearch} />
      <View style={styles.libraryTools}>
        <View style={styles.viewToggle}>
          <ToggleButton
            label="Covers"
            mark="grid"
            active={layout === "covers"}
            onPress={() => setLayout("covers")}
          />
          <ToggleButton
            label="Table"
            mark="list"
            active={layout === "table"}
            onPress={() => setLayout("table")}
          />
        </View>
        <FinishDateFilter value={finishFilter} onChange={setFinishFilter} />
      </View>
      <MediaTypeFilter value={typeFilter} onChange={setTypeFilter} />
      <ScrollView
        horizontal
        style={layoutStyles.horizontalFilterRail}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={layoutStyles.chipRail}
      >
        {(["All", ...STATUSES] as const).map((status) => (
          <StatusChip
            key={status}
            label={statusLabels[status]}
            status={status === "All" ? null : status}
            selected={statusFilter === status}
            onPress={() => setStatusFilter(status)}
          />
        ))}
      </ScrollView>
      <FlatList
        key={`${layout}-${columns}-${finishFilter}-${undated ? completionSort : ""}`}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        data={entries}
        keyExtractor={(entry) => entry.id}
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? columnStyle : undefined}
        ItemSeparatorComponent={covers ? CardRowSeparator : undefined}
        initialNumToRender={covers ? 4 : 12}
        maxToRenderPerBatch={covers ? 4 : 12}
        windowSize={7}
        style={layoutStyles.fill}
        contentContainerStyle={styles.libraryBody}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => {
          const title = covers ? (
            <MediaCard
              entry={item}
              width={undated ? "100%" : wideGrid?.cardWidth}
              onPress={() => onOpen(item)}
              onLongPress={() => onShowActions(item)}
            />
          ) : (
            <MediaRow
              entry={item}
              wide={wide}
              onPress={() => onOpen(item)}
              onLongPress={() => onShowActions(item)}
            />
          );
          if (!undated) return title;
          return (
            <View
              style={
                covers
                  ? { width: wideGrid?.cardWidth ?? "48.3%" }
                  : styles.dateRow
              }
            >
              <View style={!covers && layoutStyles.fill}>{title}</View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Add finish date for ${item.title}`}
                onPress={() => onAddFinishDate(item)}
                style={({ pressed }) => [
                  styles.addDate,
                  !covers && (wide ? styles.wideDate : styles.narrowDate),
                  pressed && styles.pressed,
                ]}
              >
                <Icon name="plus" size={16} color={palette.violetText} />
                <Text style={styles.addDateText}>Add finish date</Text>
              </Pressable>
            </View>
          );
        }}
        ListHeaderComponent={
          updateVersion || showTableHeader ? (
            <>
              {updateVersion ? (
                <View style={styles.updateNotice}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityHint="View release notes in About"
                    onPress={onOpenUpdate}
                    style={({ pressed }) => [
                      styles.updateDetails,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={styles.updateText}>
                      Rocket {updateVersion} is available
                    </Text>
                    <Icon
                      name="chevronRight"
                      size={18}
                      color={palette.violetText}
                    />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Dismiss update notice for Rocket ${updateVersion}`}
                    style={({ pressed }) => [
                      styles.iconTouch,
                      pressed && styles.pressed,
                    ]}
                    onPress={onDismissUpdate}
                  >
                    <Icon name="x" size={18} color={palette.muted} />
                  </Pressable>
                </View>
              ) : null}
              {showTableHeader ? (
                <View style={styles.tableHeader}>
                  <Text style={[styles.tableHeading, styles.tableTitle]}>
                    Title
                  </Text>
                  <Text style={styles.tableHeading}>Type</Text>
                  <Text style={styles.tableHeading}>Year</Text>
                  <Text style={styles.tableHeading}>Status</Text>
                  {undated ? (
                    <Text style={[styles.tableHeading, styles.wideDate]}>
                      Finish date
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </>
          ) : undefined
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={layoutStyles.emptyTitle}>
              {hasAnyEntries
                ? "No titles in this view"
                : "Your library starts here"}
            </Text>
            <Text style={layoutStyles.emptyBody}>
              {hasAnyEntries
                ? "Try another search or filter."
                : "Add a title to start your personal shelf."}
            </Text>
            {hasAnyEntries ? (
              <Pressable
                style={styles.secondaryButton}
                onPress={() => {
                  setSearch("");
                  setTypeFilter("All");
                  setStatusFilter("All");
                  setFinishFilter("Any");
                  setCompletionSort("Recently added");
                }}
                accessibilityRole="button"
              >
                <Text style={styles.secondaryButtonText}>Clear filters</Text>
              </Pressable>
            ) : null}
          </View>
        }
      />
    </>
  );
}
