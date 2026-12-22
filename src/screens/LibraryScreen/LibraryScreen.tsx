import {
  FlatList,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { Icon } from "../../components/Icon";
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
  totalCount: number;
  hasAnyEntries: boolean;
  layout: Layout;
  setLayout: (layout: Layout) => void;
  search: string;
  setSearch: (value: string) => void;
  typeFilter: MediaType | "All";
  setTypeFilter: (value: MediaType | "All") => void;
  statusFilter: MediaStatus | "All";
  setStatusFilter: (value: MediaStatus | "All") => void;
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
  totalCount,
  hasAnyEntries,
  layout,
  setLayout,
  search,
  setSearch,
  typeFilter,
  setTypeFilter,
  statusFilter,
  setStatusFilter,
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

  return (
    <>
      <View style={styles.libraryHeading}>
        <View style={styles.libraryTitleLine}>
          <Text style={styles.libraryTitle}>My library</Text>
          <Text style={styles.countText}>
            {totalCount} {totalCount === 1 ? "title" : "titles"}
          </Text>
        </View>
      </View>
      <View style={styles.searchBox}>
        <Icon name="search" size={20} color={palette.faint} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search titles, alternate titles, creators…"
          placeholderTextColor={palette.faint}
          style={styles.searchInput}
          returnKeyType="search"
          accessibilityLabel="Search titles, alternate titles, and creators"
        />
        {search ? (
          <Pressable
            onPress={() => setSearch("")}
            style={styles.iconTouch}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
          >
            <Icon name="x" size={18} color={palette.faint} />
          </Pressable>
        ) : null}
      </View>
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
        key={`${layout}-${columns}`}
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
        renderItem={({ item }) =>
          covers ? (
            <MediaCard
              entry={item}
              width={wideGrid?.cardWidth}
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
          )
        }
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
