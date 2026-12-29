import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  SectionList,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  type CatalogResult,
  type CatalogSearchPage,
  type CreatorCredit,
  discoverySourceKey,
  matchesMdblistEntry,
  mergeCreatorCredits,
} from "../../catalog";
import { getCatalogDetails } from "../../catalogSearch";
import { BookEditionControl } from "../../components/BookEditionControl";
import { CatalogScores } from "../../components/CatalogScores";
import { CreatorCredits } from "../../components/CreatorCredits";
import { Icon, type IconName } from "../../components/Icon";
import { Cover } from "../../components/MediaUI";
import { RelatedTitles } from "../../components/RelatedTitles";
import { useActionStyles } from "../../components/shared/actions.styles";
import { useLayoutStyles } from "../../components/shared/layout.styles";
import { getCreatorWorks } from "../../creatorWorks";
import {
  currentAnimeSeason,
  type DiscoveryResponse,
  getMostWatched,
  getPopularGames,
  getSeasonArchive,
  getSeasonLineup,
  getTopManga,
  getTrendingBooks,
  type MangaChart,
  nearbyAnimeSeasons,
} from "../../discovery";
import {
  type BookEdition,
  formatDuration,
  type MediaEntry,
  openLibraryWorkId,
} from "../../model";
import type { GameChart, GameRelease } from "../../providers/igdb";
import type {
  AnimeSeason,
  SeasonSelection,
  TenraiDiscoveryTitle,
} from "../../providers/tenrai";
import { SPACING } from "../../theme";
import { usePalette } from "../../themeContext";
import { useStyles } from "./styles";
import { groupUpcomingReleases } from "./upcomingReleases";
import { useDiscoveryRequest } from "./useDiscoveryRequest";

const seasonNames = {
  winter: "Winter",
  spring: "Spring",
  summer: "Summer",
  fall: "Fall",
} satisfies Record<AnimeSeason, string>;
const seasonMonths = {
  winter: "Jan – Mar",
  spring: "Apr – Jun",
  summer: "Jul – Sep",
  fall: "Oct – Dec",
} satisfies Record<AnimeSeason, string>;

type Route =
  | {
      kind: "lineup";
      selection: SeasonSelection;
      current: boolean;
      archiveSeasons?: readonly AnimeSeason[];
    }
  | { kind: "archive" }
  | { kind: "manga" }
  | { kind: "games" }
  | { kind: "movies" }
  | { kind: "tv" }
  | { kind: "books" }
  | { kind: "creator"; credit: CreatorCredit }
  | { kind: "preview"; title: DiscoveryTitle };
type DiscoveryTitle = CatalogResult &
  Partial<
    Pick<
      TenraiDiscoveryTitle,
      "format" | "japaneseTitle" | "season" | "score" | "genres" | "themes"
    >
  > & { platforms?: readonly string[]; release?: GameRelease | null };
type DiscoveryPage = {
  results: DiscoveryTitle[];
  nextPage: number | string | null;
};
type OpenTitle = (title: DiscoveryTitle) => void;

const seasonLabel = ({ year, season }: SeasonSelection) =>
  `${seasonNames[season]} ${year}`;
const loadCurrent = (signal: AbortSignal) => getSeasonLineup(null, 1, signal);
const loadMovies = (signal: AbortSignal) => getMostWatched("movie", signal);
const loadTv = (signal: AbortSignal) => getMostWatched("show", signal);
const loadBooks = (signal: AbortSignal) => getTrendingBooks(1, signal);
const bookChart = {
  heading: "Trending books",
  attribution: "Spikes in Open Library activity",
  empty: "No trending books found.",
};
const weeklyCharts = {
  movies: {
    kind: "movie",
    heading: "Most watched movies",
    empty: "No movies found on this week’s chart.",
  },
  tv: {
    kind: "show",
    heading: "Most watched TV shows",
    empty: "No TV shows found on this week’s chart.",
  },
} as const;
const weeklyAttribution = "This week · Via MDBList";
const gamesAttribution: Record<GameChart, string> = {
  visits: "Ranked by IGDB visits",
  "want-to-play": "IGDB Want to Play",
  upcoming: "First releases · Via IGDB",
};
const gameCharts = [
  { id: "visits", label: "Most visited" },
  { id: "want-to-play", label: "Want to play" },
  { id: "upcoming", label: "Upcoming" },
] as const satisfies readonly { id: GameChart; label: string }[];
const mangaCharts = [
  { id: "top", label: "Top ranked" },
  { id: "bypopularity", label: "Most popular" },
  { id: "publishing", label: "Currently publishing" },
] as const satisfies readonly { id: MangaChart; label: string }[];
const archivePageSize = 5;
function Action({
  label,
  accessibilityLabel,
  icon,
  onPress,
}: {
  label: string;
  accessibilityLabel?: string;
  icon: IconName;
  onPress: () => void;
}) {
  const palette = usePalette();
  const actionStyles = useActionStyles();
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        actionStyles.quietAction,
        styles.action,
        pressed && styles.pressed,
      ]}
    >
      <Icon name={icon} size={17} color={palette.violetText} />
      <Text style={actionStyles.quietActionText}>{label}</Text>
    </Pressable>
  );
}

function Header({
  title,
  attribution = "Via Tenrai",
  onBack,
  onArchive,
}: {
  title: string;
  attribution?: string;
  onBack: () => void;
  onArchive?: () => void;
}) {
  const palette = usePalette();
  const styles = useStyles();
  const actionStyles = useActionStyles();
  return (
    <View style={styles.header}>
      <Pressable
        style={actionStyles.closeButton}
        onPress={onBack}
        accessibilityRole="button"
        accessibilityLabel="Back"
      >
        <Icon name="chevronLeft" size={24} color={palette.ink} />
      </Pressable>
      <View style={styles.headerCopy}>
        <Text accessibilityRole="header" style={styles.heading}>
          {title}
        </Text>
        <Text style={styles.meta}>{attribution}</Text>
      </View>
      {onArchive ? (
        <Action label="Archive" icon="history" onPress={onArchive} />
      ) : null}
    </View>
  );
}

function Notice({
  error,
  loading,
  cachedAt,
  retry,
  onConfigure,
}: {
  error: string | null;
  loading: boolean;
  cachedAt?: number;
  retry: () => void;
  onConfigure?: () => void;
}) {
  const palette = usePalette();
  const styles = useStyles();
  if (!error && cachedAt === undefined) return null;
  return (
    <>
      <View style={styles.notice}>
        <Text accessibilityLiveRegion="polite" style={styles.noticeText}>
          {cachedAt === undefined
            ? (onConfigure && error) ||
              "Couldn’t load results. Check your connection and try again."
            : `Showing cached results from ${new Date(cachedAt).toLocaleDateString()}.`}
        </Text>
        {loading ? (
          <ActivityIndicator
            color={palette.violetText}
            accessibilityLabel="Refreshing"
          />
        ) : (
          <Action label="Retry" icon="refresh" onPress={retry} />
        )}
      </View>
      {onConfigure && error && cachedAt === undefined ? (
        <Action
          label="Provider integrations"
          icon="settingsAlt"
          onPress={onConfigure}
        />
      ) : null}
    </>
  );
}

function Loading() {
  const palette = usePalette();
  const styles = useStyles();
  return (
    <ActivityIndicator
      style={styles.loading}
      color={palette.violetText}
      accessibilityLabel="Loading Discovery titles"
    />
  );
}

function Empty({ text }: { text: string }) {
  const styles = useStyles();
  return (
    <View style={styles.empty}>
      <Text style={styles.meta}>{text}</Text>
    </View>
  );
}

function RowGap() {
  const styles = useStyles();
  return <View style={styles.rowGap} />;
}

function ChartPicker<Chart extends string>({
  charts,
  value,
  onChange,
}: {
  charts: readonly { id: Chart; label: string }[];
  value: Chart;
  onChange: (chart: Chart) => void;
}) {
  const styles = useStyles();
  return (
    <ScrollView
      horizontal
      style={styles.seasonRail}
      contentContainerStyle={styles.seasonRailContent}
      showsHorizontalScrollIndicator={false}
    >
      {charts.map(({ id, label }) => (
        <Pressable
          key={id}
          accessibilityRole="button"
          accessibilityState={{ selected: value === id }}
          onPress={() => onChange(id)}
          style={[styles.seasonChip, value === id && styles.selected]}
        >
          <Text style={styles.meta}>{label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const cardTitleLines = 2;
const cardTitleLineHeight = 21;

function TitleCard({
  title,
  width,
  saved,
  onOpen,
}: {
  title: DiscoveryTitle;
  width: number;
  saved: boolean;
  onOpen: OpenTitle;
}) {
  const palette = usePalette();
  const styles = useStyles();
  const { fontScale = 1, scale = 1 } = useWindowDimensions();
  // Android rounds each scaled line up to a whole device pixel.
  const linePixels = Math.ceil(cardTitleLineHeight * fontScale * scale);
  const titleHeight = (cardTitleLines * linePixels) / scale;
  const facts =
    title.release?.label ??
    [
      title.creatorWorkRoles?.join(" · ") || title.creator || title.format,
      formatDuration(title.type, title.duration ?? null),
    ]
      .filter(Boolean)
      .join(" · ");
  return (
    <Pressable
      onPress={() => onOpen(title)}
      accessibilityRole="button"
      accessibilityLabel={[
        `Preview ${title.title}`,
        title.release?.label,
        typeof title.score === "number"
          ? `MyAnimeList score ${title.score.toFixed(2)} out of 10`
          : null,
        saved ? "in your library" : null,
      ]
        .filter(Boolean)
        .join(", ")}
      style={({ pressed }) => [
        styles.card,
        { width },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.poster}>
        <Cover uri={title.coverUri} type={title.type} title={title.title} />
        {typeof title.score === "number" ? (
          <View style={styles.scoreBadge} pointerEvents="none">
            <Icon name="star" size={12} color={palette.secondary} />
            <Text style={styles.scoreText}>{title.score.toFixed(2)}</Text>
          </View>
        ) : null}
      </View>
      <Text
        numberOfLines={cardTitleLines}
        style={[
          styles.title,
          { lineHeight: cardTitleLineHeight, minHeight: titleHeight },
        ]}
      >
        {title.title}
      </Text>
      {facts ? (
        <Text style={styles.meta} numberOfLines={1}>
          {facts}
        </Text>
      ) : null}
      {saved ? (
        <Text style={[styles.saved, styles.cardSaved]}>In your library</Text>
      ) : null}
    </Pressable>
  );
}

function TitleGrid({
  route,
  sharedFirstPage,
  mangaChart,
  onMangaChart,
  gameChart,
  onGameChart,
  nearby,
  active,
  saved,
  onSeason,
  onTitle,
  onArchive,
  onConfigure,
  onBack,
}: {
  route: Extract<
    Route,
    { kind: "lineup" | "manga" | "games" | "movies" | "tv" | "books" }
  >;
  sharedFirstPage?: ReturnType<typeof useDiscoveryRequest<DiscoveryPage>>;
  mangaChart: MangaChart;
  onMangaChart: (chart: MangaChart) => void;
  gameChart: GameChart;
  onGameChart: (chart: GameChart) => void;
  nearby: SeasonSelection;
  active: boolean;
  saved: ReadonlyMap<string, MediaEntry>;
  onSeason: (selection: SeasonSelection) => void;
  onTitle: OpenTitle;
  onArchive: () => void;
  onConfigure: () => void;
  onBack: () => void;
}) {
  const styles = useStyles();
  const layoutStyles = useLayoutStyles();
  const { width } = useWindowDimensions();
  const columns = width >= 720 ? 4 : 2;
  const cardWidth =
    (width - SPACING.lg * 2 - SPACING.md * (columns - 1)) / columns;
  const chart = route.kind === "manga" ? mangaChart : null;
  const manga = chart !== null;
  const games = route.kind === "games";
  const books = route.kind === "books";
  const weeklyChart =
    route.kind === "movies" || route.kind === "tv"
      ? weeklyCharts[route.kind]
      : null;
  const fixedChart = books ? bookChart : weeklyChart;
  const upcoming = games && gameChart === "upcoming";
  const lineup = route.kind === "lineup" ? route : null;
  const current = lineup?.current ?? false;
  const selectedYear = lineup?.selection.year ?? nearby.year;
  const selectedSeason = lineup?.selection.season ?? nearby.season;
  const load = useCallback(
    (position: number | string, signal: AbortSignal) => {
      if (weeklyChart)
        return getMostWatched(
          weeklyChart.kind,
          signal,
          typeof position === "string" ? position : undefined,
        );
      const page = Number(position);
      if (books) return getTrendingBooks(page, signal);
      if (games) return getPopularGames(page, signal, gameChart);
      if (chart) return getTopManga(page, signal, chart);
      return getSeasonLineup(
        current ? null : { year: selectedYear, season: selectedSeason },
        page,
        signal,
      );
    },
    [
      books,
      games,
      weeklyChart,
      gameChart,
      chart,
      current,
      selectedYear,
      selectedSeason,
    ],
  );
  const loadFirst = useCallback(
    (signal: AbortSignal) => load(1, signal),
    [load],
  );
  const gridRequest = useDiscoveryRequest<DiscoveryPage>(
    sharedFirstPage ? null : loadFirst,
  );
  const request = sharedFirstPage ?? gridRequest;
  const selection =
    current && request.result
      ? currentAnimeSeason(request.result.fetchedAt)
      : { year: selectedYear, season: selectedSeason };
  const { year, season } = selection;
  const choices = lineup?.archiveSeasons
    ? lineup.archiveSeasons.map((choice) => ({ year, season: choice }))
    : nearbyAnimeSeasons(current ? selection : nearby);
  const [more, setMore] = useState<DiscoveryTitle[]>([]);
  const [next, setNext] = useState<DiscoveryPage["nextPage"]>();
  const [moreError, setMoreError] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [cachedPageAt, setCachedPageAt] = useState<number>();
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const nextPage = next === undefined ? request.result?.data.nextPage : next;
  const entries = [
    ...new Map(
      [...(request.result?.data.results ?? []), ...more].map((title) => [
        title.id,
        title,
      ]),
    ).values(),
  ];
  const loadMore = async () => {
    if (!active || !nextPage || pending.current || request.loading) return;
    const controller = new AbortController();
    pending.current = controller;
    setLoadingMore(true);
    setMoreError(false);
    try {
      const page = await load(nextPage, controller.signal);
      if (controller.signal.aborted) return;
      setMore((existing) => [...existing, ...page.data.results]);
      setNext(page.data.nextPage);
      if (page.cached) setCachedPageAt(page.fetchedAt);
    } catch {
      if (!controller.signal.aborted) setMoreError(true);
    } finally {
      if (!controller.signal.aborted) setLoadingMore(false);
      if (pending.current === controller) pending.current = null;
    }
  };
  const retry = () => {
    pending.current?.abort();
    pending.current = null;
    setLoadingMore(false);
    setMore([]);
    setNext(undefined);
    setMoreError(false);
    setCachedPageAt(undefined);
    request.retry();
  };
  const pagination = {
    onEndReached: () => {
      if (!moreError) void loadMore();
    },
    onEndReachedThreshold: 0.5,
    ListFooterComponent: loadingMore ? (
      <Loading />
    ) : moreError ? (
      <View style={styles.section}>
        <Text accessibilityLiveRegion="polite" style={styles.meta}>
          Couldn’t load more titles.
        </Text>
        <Action
          label="Retry loading more"
          icon="refresh"
          onPress={() => void loadMore()}
        />
      </View>
    ) : nextPage ? (
      <Action
        label="Load more"
        icon="chevronDown"
        onPress={() => void loadMore()}
      />
    ) : undefined,
  };
  const renderCard = (title: DiscoveryTitle) => (
    <TitleCard
      key={title.id}
      title={title}
      width={cardWidth}
      saved={saved.has(discoverySourceKey(title))}
      onOpen={onTitle}
    />
  );
  return (
    <>
      <Header
        title={
          upcoming
            ? "Upcoming games"
            : games
              ? "Popular games"
              : manga
                ? "Top manga"
                : (fixedChart?.heading ?? seasonLabel(selection))
        }
        attribution={
          books
            ? bookChart.attribution
            : games
              ? gamesAttribution[gameChart]
              : manga
                ? "MyAnimeList ranking · Via Tenrai"
                : weeklyChart
                  ? weeklyAttribution
                  : undefined
        }
        onBack={onBack}
        onArchive={lineup ? onArchive : undefined}
      />
      {games ? (
        <ChartPicker
          charts={gameCharts}
          value={gameChart}
          onChange={onGameChart}
        />
      ) : manga ? (
        <ChartPicker
          charts={mangaCharts}
          value={chart}
          onChange={onMangaChart}
        />
      ) : lineup ? (
        <ScrollView
          horizontal
          style={styles.seasonRail}
          contentContainerStyle={styles.seasonRailContent}
          showsHorizontalScrollIndicator={false}
        >
          {choices.map((choice) => {
            const label = seasonLabel(choice);
            const selected = choice.year === year && choice.season === season;
            return (
              <Pressable
                key={label}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ selected, disabled: request.loading }}
                disabled={request.loading}
                onPress={() => {
                  if (!selected && !request.loading) onSeason(choice);
                }}
                style={[styles.seasonChip, selected && styles.selected]}
              >
                <Text style={styles.meta}>{seasonNames[choice.season]}</Text>
                <Text style={styles.seasonYear}>{choice.year}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
      <Notice
        error={request.error}
        loading={request.loading}
        cachedAt={
          request.result?.cached ? request.result.fetchedAt : cachedPageAt
        }
        retry={retry}
        onConfigure={games || weeklyChart ? onConfigure : undefined}
      />
      {request.loading && !request.result ? (
        <Loading />
      ) : upcoming ? (
        <SectionList
          style={layoutStyles.fill}
          sections={groupUpcomingReleases(entries).map(
            ({ title, entries: group }) => ({
              key: title,
              title,
              data: Array.from(
                { length: Math.ceil(group.length / columns) },
                (_, index) =>
                  group.slice(index * columns, (index + 1) * columns),
              ),
            }),
          )}
          keyExtractor={(row) => row.map((title) => title.id).join(":")}
          contentContainerStyle={styles.grid}
          stickySectionHeadersEnabled={false}
          renderSectionHeader={({ section }) => (
            <Text
              accessibilityRole="header"
              style={[styles.heading, styles.releaseHeading]}
            >
              {section.title}
            </Text>
          )}
          renderItem={({ item }) => (
            <View style={styles.releaseRow}>{item.map(renderCard)}</View>
          )}
          ListEmptyComponent={
            request.result ? (
              <Empty text="No upcoming games with release dates found." />
            ) : undefined
          }
          {...pagination}
        />
      ) : (
        <FlatList
          key={columns}
          style={layoutStyles.fill}
          data={entries}
          numColumns={columns}
          keyExtractor={(title) => title.id}
          columnWrapperStyle={styles.gridRow}
          ItemSeparatorComponent={RowGap}
          contentContainerStyle={styles.grid}
          renderItem={({ item }) => renderCard(item)}
          ListEmptyComponent={
            request.result ? (
              <Empty
                text={
                  games
                    ? "No games found."
                    : manga
                      ? "No manga found."
                      : (fixedChart?.empty ?? "No anime found for this season.")
                }
              />
            ) : undefined
          }
          {...pagination}
        />
      )}
    </>
  );
}

function SeasonArchive({
  onBack,
  onSelect,
}: {
  onBack: () => void;
  onSelect: (
    selection: SeasonSelection,
    seasons: readonly AnimeSeason[],
  ) => void;
}) {
  const palette = usePalette();
  const styles = useStyles();
  const request = useDiscoveryRequest(getSeasonArchive);
  const [visibleYears, setVisibleYears] = useState(archivePageSize);
  const nextYear = currentAnimeSeason().year + 1;
  const years = (request.result?.data ?? []).filter(
    ({ year }) => year <= nextYear,
  );
  return (
    <>
      <Header title="Season archive" onBack={onBack} />
      <Notice
        error={request.error}
        loading={request.loading}
        cachedAt={request.result?.cached ? request.result.fetchedAt : undefined}
        retry={request.retry}
      />
      {request.loading && !request.result ? (
        <Loading />
      ) : (
        <FlatList
          data={years.slice(0, visibleYears)}
          keyExtractor={({ year }) => String(year)}
          contentContainerStyle={styles.content}
          ListEmptyComponent={
            request.result ? <Empty text="No seasons available." /> : undefined
          }
          ListFooterComponent={
            visibleYears < years.length ? (
              <Action
                label="Load more years"
                icon="chevronDown"
                onPress={() =>
                  setVisibleYears((count) => count + archivePageSize)
                }
              />
            ) : undefined
          }
          renderItem={({ item: { year, seasons } }) => (
            <View style={styles.archiveGroup}>
              <Text style={styles.heading} accessibilityRole="header">
                {year}
              </Text>
              <View style={styles.archiveGrid}>
                {[...seasons].reverse().map((season) => (
                  <Pressable
                    key={season}
                    accessibilityRole="button"
                    accessibilityLabel={seasonLabel({ year, season })}
                    onPress={() => onSelect({ year, season }, seasons)}
                    style={({ pressed }) => [
                      styles.archiveTile,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Icon
                      name="calendar"
                      size={21}
                      color={palette.violetText}
                      style={styles.tileIcon}
                    />
                    <Text style={styles.title}>
                      {seasonLabel({ year, season })}
                    </Text>
                    <Text style={styles.meta}>{seasonMonths[season]}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
        />
      )}
    </>
  );
}

type PreviewProps = {
  title: DiscoveryTitle;
  saved: MediaEntry | undefined;
  onBack: () => void;
  onAdd: (result: CatalogResult) => void;
  onOpenSaved?: (entry: MediaEntry) => void;
  onCreator: (credit: CreatorCredit) => void;
  onRelated: (title: CatalogResult) => void;
};

export function CatalogDetailsPreview({
  entries,
  onConfigure,
  ...props
}: PreviewProps & {
  entries?: readonly MediaEntry[];
  onConfigure?: () => void;
}) {
  const { title, saved } = props;
  const load = useCallback(
    async (signal: AbortSignal) => ({
      data: await getCatalogDetails(title, signal),
      fetchedAt: Date.now(),
      cached: false,
    }),
    [title],
  );
  const request = useDiscoveryRequest(load);
  const details = request.result?.data ?? title;
  return (
    <TitlePreview
      {...props}
      title={details}
      saved={saved ?? (entries && findSavedTitle(details, entries))}
      loadingDetails={request.loading}
      detailNotice={
        request.loading ? (
          <Loading />
        ) : (
          <Notice
            error={request.error}
            loading={false}
            retry={request.retry}
            onConfigure={onConfigure}
          />
        )
      }
    />
  );
}

function TitlePreview({
  title,
  saved,
  onBack,
  onAdd,
  onOpenSaved,
  onCreator,
  onRelated,
  loadingDetails = false,
  detailNotice,
}: PreviewProps & { loadingDetails?: boolean; detailNotice?: ReactNode }) {
  const palette = usePalette();
  const styles = useStyles();
  const actionStyles = useActionStyles();
  const [edition, setEdition] = useState<BookEdition | undefined>(
    title.bookEdition,
  );
  const workId = openLibraryWorkId(title);
  const disabled = saved ? !onOpenSaved : loadingDetails;
  const premiere = [
    title.season ? seasonNames[title.season] : null,
    title.release ? null : title.releaseYear,
  ]
    .filter(Boolean)
    .join(" ");
  const duration = formatDuration(title.type, title.duration ?? null);
  const source =
    title.type === "Anime" || title.type === "Manga"
      ? "MyAnimeList"
      : title.provider;
  return (
    <>
      <Header
        title={`${title.type} preview`}
        attribution={source === "MyAnimeList" ? undefined : `Via ${source}`}
        onBack={onBack}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.previewHero}>
          <View style={[styles.poster, styles.previewPoster]}>
            <Cover type={title.type} title={title.title} uri={title.coverUri} />
          </View>
          <View style={styles.previewCopy}>
            <Text style={styles.previewTitle} accessibilityRole="header">
              {title.title}
            </Text>
            {title.japaneseTitle && title.japaneseTitle !== title.title ? (
              <Text style={styles.meta}>{title.japaneseTitle}</Text>
            ) : null}
            {premiere || title.format ? (
              <Text style={styles.meta}>
                {[premiere, title.format].filter(Boolean).join(" · ")}
              </Text>
            ) : null}
            {duration ? <Text style={styles.meta}>{duration}</Text> : null}
            {title.release ? (
              <Text style={styles.meta}>
                Expected release: {title.release.label}
              </Text>
            ) : null}
          </View>
        </View>
        <CreatorCredits title={title} onCreator={onCreator} />
        {detailNotice}
        <CatalogScores scores={title.communityScores} />
        <View style={styles.section}>
          {saved ? <Text style={styles.saved}>In your library</Text> : null}
          {workId && !saved ? (
            <BookEditionControl
              workId={workId}
              workTitle={title.title}
              edition={edition}
              lookupIsbn={title.bookLookupIsbn}
              onChange={setEdition}
            />
          ) : null}
          {saved && !onOpenSaved ? null : (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled }}
              disabled={disabled}
              onPress={() =>
                saved
                  ? onOpenSaved?.(saved)
                  : onAdd({ ...title, bookEdition: edition })
              }
              style={({ pressed }) => [
                actionStyles.primaryButton,
                styles.previewAction,
                disabled && actionStyles.disabledButton,
                pressed && styles.pressed,
              ]}
            >
              <Icon
                name={saved ? "library" : "plus"}
                size={20}
                color={palette.ink}
                accessible={false}
              />
              <Text
                style={[
                  actionStyles.primaryButtonText,
                  styles.previewActionText,
                ]}
              >
                {saved ? "Open library entry" : "Add to library"}
              </Text>
            </Pressable>
          )}
          {!saved ? (
            <Text style={styles.meta}>
              Review the details in the add form before saving.
            </Text>
          ) : null}
        </View>
        {title.summary ? (
          <View style={styles.section}>
            <Text style={styles.heading} accessibilityRole="header">
              Synopsis
            </Text>
            <Text style={styles.body}>{title.summary}</Text>
          </View>
        ) : null}
        {(
          [
            ["Genres", title.genres ?? []],
            ["Themes", title.themes ?? []],
            ["Platforms", title.platforms ?? []],
          ] as const
        )
          .filter(([, labels]) => labels.length)
          .map(([heading, labels]) => (
            <View key={heading} style={styles.section}>
              <Text style={styles.heading} accessibilityRole="header">
                {heading}
              </Text>
              <View style={styles.tags}>
                {labels.map((label) => (
                  <Text key={label} style={[styles.meta, styles.tag]}>
                    {label}
                  </Text>
                ))}
              </View>
            </View>
          ))}
        <RelatedTitles title={title} onOpen={onRelated} />
        <Pressable
          accessibilityRole="link"
          style={[actionStyles.quietAction, styles.source]}
          onPress={() => void Linking.openURL(title.sourceUrl)}
        >
          <Text style={actionStyles.quietActionText}>View on {source}</Text>
        </Pressable>
      </ScrollView>
    </>
  );
}

const creatorAttribution: Record<CreatorCredit["source"], string> = {
  openlibrary: "Open Library",
  "tenrai-manga": "MyAnimeList via Tenrai",
  "tenrai-studio": "MyAnimeList via Tenrai",
  "tenrai-director": "MyAnimeList via Tenrai",
  igdb: "IGDB",
};

type CreatorGridProps = {
  credit: CreatorCredit;
  entries: readonly MediaEntry[];
  onBack: () => void;
  onTitle: OpenTitle;
};

export function CreatorGrid(props: CreatorGridProps) {
  const { credit, onBack } = props;
  const company = credit.source === "igdb";
  const [role, setRole] = useState(credit.roles[0] ?? "Author");
  return (
    <>
      <Header
        title={credit.name}
        attribution={`Via ${creatorAttribution[credit.source]}`}
        onBack={onBack}
      />
      {company ? (
        <ChartPicker
          charts={[
            { id: "Developer", label: "Developed" },
            { id: "Publisher", label: "Published" },
          ]}
          value={role}
          onChange={setRole}
        />
      ) : null}
      <CreatorGridResults key={role} {...props} role={role} />
    </>
  );
}

function CreatorGridResults({
  credit,
  role,
  entries,
  onTitle,
}: CreatorGridProps & { role: string }) {
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const columns = width >= 720 ? 4 : 2;
  const cardWidth =
    (width - SPACING.lg * 2 - SPACING.md * (columns - 1)) / columns;
  const [pages, setPages] = useState<DiscoveryResponse<CatalogSearchPage>[]>(
    [],
  );
  const [page, setPage] = useState(1);
  const load = useCallback(
    (signal: AbortSignal) => getCreatorWorks(credit, role, page, signal),
    [credit, role, page],
  );
  const request = useDiscoveryRequest(load);
  const response = request.result;
  useEffect(() => {
    if (response)
      setPages((previous) => [...previous.slice(0, page - 1), response]);
  }, [page, response]);

  const titles = new Map<string, CatalogResult>();
  for (const { data } of pages) {
    for (const title of data.results) {
      const existing = titles.get(title.id);
      titles.set(
        title.id,
        existing
          ? {
              ...existing,
              credits: mergeCreatorCredits([
                ...(existing.credits ?? []),
                ...(title.credits ?? []),
              ]),
              creatorWorkRoles: [
                ...new Set([
                  ...(existing.creatorWorkRoles ?? []),
                  ...(title.creatorWorkRoles ?? []),
                ]),
              ],
            }
          : title,
      );
    }
  }
  const cachedDates = [
    ...new Set(
      pages
        .filter((item) => item.cached)
        .map(({ fetchedAt }) => new Date(fetchedAt).toLocaleDateString()),
    ),
  ];
  const next = response?.data.nextCursor;
  const saved = new Set(entries.map(discoverySourceKey).filter(Boolean));
  return (
    <FlatList
      key={columns}
      data={[...titles.values()]}
      numColumns={columns}
      keyExtractor={(item) => item.id}
      columnWrapperStyle={styles.gridRow}
      contentContainerStyle={styles.grid}
      ItemSeparatorComponent={RowGap}
      renderItem={({ item }) => (
        <TitleCard
          width={cardWidth}
          title={item}
          onOpen={onTitle}
          saved={
            saved.has(discoverySourceKey(item)) ||
            entries.some((entry) => matchesMdblistEntry(item, entry))
          }
        />
      )}
      ListHeaderComponent={
        cachedDates.length ? (
          <View style={styles.section}>
            <Text style={styles.meta} accessibilityLiveRegion="polite">
              Showing cached results from {cachedDates.join(", ")}.
            </Text>
          </View>
        ) : undefined
      }
      ListEmptyComponent={
        !request.loading && !request.error && !next ? (
          <Empty text="No credited titles found." />
        ) : undefined
      }
      ListFooterComponent={
        request.loading ? (
          <Loading />
        ) : request.error ? (
          <View style={styles.section}>
            <Text style={styles.meta} accessibilityLiveRegion="polite">
              {request.error}
            </Text>
            <Action label="Retry" icon="refresh" onPress={request.retry} />
          </View>
        ) : next ? (
          <Action
            label="Load more titles"
            icon="chevronDown"
            onPress={() => setPage(Number(next))}
          />
        ) : undefined
      }
    />
  );
}

type CreatorRoute = Extract<Route, { kind: "creator" | "preview" }>;

export function CreatorBrowser({
  credit,
  entries,
  onClose,
  onAdd,
  onRelated,
}: {
  credit: CreatorCredit;
  entries: readonly MediaEntry[];
  onClose: () => void;
  onAdd: (result: CatalogResult) => void;
  onRelated: (result: CatalogResult) => void;
}) {
  const layoutStyles = useLayoutStyles();
  const styles = useStyles();
  const [routes, setRoutes] = useState<CreatorRoute[]>([
    { kind: "creator", credit },
  ]);
  const goBack = () => {
    if (routes.length === 1) onClose();
    else setRoutes((previous) => previous.slice(0, -1));
  };
  const push = (route: CreatorRoute) =>
    setRoutes((previous) => [...previous, route]);
  return (
    <Modal visible animationType="slide" onRequestClose={goBack}>
      <SafeAreaView style={layoutStyles.screen}>
        {routes.map((route, index) => {
          const active = index === routes.length - 1;
          return (
            <View
              // biome-ignore lint/suspicious/noArrayIndexKey: A stack only pushes and pops at the end.
              key={`${index}-${route.kind}`}
              style={styles.layer}
              pointerEvents={active ? "auto" : "none"}
              accessibilityElementsHidden={!active}
              importantForAccessibility={
                active ? "auto" : "no-hide-descendants"
              }
            >
              {route.kind === "creator" ? (
                <CreatorGrid
                  credit={route.credit}
                  entries={entries}
                  onBack={goBack}
                  onTitle={(title) => push({ kind: "preview", title })}
                />
              ) : (
                <CatalogDetailsPreview
                  title={route.title}
                  entries={entries}
                  saved={findSavedTitle(route.title, entries)}
                  onBack={goBack}
                  onAdd={onAdd}
                  onCreator={(credit) => push({ kind: "creator", credit })}
                  onRelated={onRelated}
                />
              )}
            </View>
          );
        })}
      </SafeAreaView>
    </Modal>
  );
}

function findSavedTitle(title: CatalogResult, entries: readonly MediaEntry[]) {
  const key = discoverySourceKey(title);
  return entries.find(
    (entry) =>
      (key && discoverySourceKey(entry) === key) ||
      matchesMdblistEntry(title, entry),
  );
}

function Shelf({
  heading,
  attribution,
  empty,
  request,
  cardWidth,
  saved,
  onSeeAll,
  onTitle,
  children,
  onConfigure,
}: {
  heading: string;
  attribution: string;
  empty: string;
  request: ReturnType<typeof useDiscoveryRequest<DiscoveryPage>>;
  cardWidth: number;
  saved: ReadonlyMap<string, MediaEntry>;
  onSeeAll: () => void;
  onTitle: OpenTitle;
  children?: ReactNode;
  onConfigure?: () => void;
}) {
  const styles = useStyles();
  return (
    <View>
      <View style={styles.shelfHeader}>
        <View style={styles.headerCopy}>
          <Text style={styles.heading} accessibilityRole="header">
            {heading}
          </Text>
          <Text style={styles.meta}>{attribution}</Text>
        </View>
        <Action
          label="See all"
          accessibilityLabel={`See all: ${heading}`}
          icon="chevronRight"
          onPress={onSeeAll}
        />
      </View>
      {children}
      <Notice
        error={request.error}
        loading={request.loading}
        cachedAt={request.result?.cached ? request.result.fetchedAt : undefined}
        retry={request.retry}
        onConfigure={onConfigure}
      />
      {request.loading && !request.result ? (
        <Loading />
      ) : request.result?.data.results.length ? (
        <ScrollView
          horizontal
          contentContainerStyle={styles.shelf}
          showsHorizontalScrollIndicator={false}
          style={styles.seasonRail}
        >
          {request.result.data.results.slice(0, 8).map((title) => (
            <TitleCard
              key={title.id}
              title={title}
              width={cardWidth}
              saved={saved.has(discoverySourceKey(title))}
              onOpen={onTitle}
            />
          ))}
        </ScrollView>
      ) : request.result ? (
        <Empty text={empty} />
      ) : null}
    </View>
  );
}

export function DiscoveryScreen({
  active = true,
  entries,
  onAdd,
  onOpenSaved,
  onRelated,
  onNested,
  onConfigure,
}: {
  entries: MediaEntry[];
  onAdd: (result: CatalogResult) => void;
  onOpenSaved: (entry: MediaEntry) => void;
  onRelated: (result: CatalogResult) => void;
  active?: boolean;
  onNested: (nested: boolean) => void;
  onConfigure: () => void;
}) {
  const layoutStyles = useLayoutStyles();
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const [routes, setRoutes] = useState<Route[]>([]);
  const [mangaChart, setMangaChart] = useState<MangaChart>("top");
  const [gameChart, setGameChart] = useState<GameChart>("visits");
  const request = useDiscoveryRequest(loadCurrent);
  const loadTopManga = useCallback(
    (signal: AbortSignal) => getTopManga(1, signal, mangaChart),
    [mangaChart],
  );
  const mangaRequest = useDiscoveryRequest(loadTopManga);
  const loadGames = useCallback(
    (signal: AbortSignal) => getPopularGames(1, signal, gameChart),
    [gameChart],
  );
  const gamesRequest = useDiscoveryRequest(loadGames);
  const moviesRequest = useDiscoveryRequest(loadMovies);
  const tvRequest = useDiscoveryRequest(loadTv);
  const booksRequest = useDiscoveryRequest(loadBooks);
  const cardWidth = Math.min(154, width * 0.32);
  const selection = currentAnimeSeason(request.result?.fetchedAt);
  const saved = new Map(
    entries.map((entry) => [discoverySourceKey(entry), entry]),
  );
  saved.delete("");
  const openTitle = (title: DiscoveryTitle) =>
    setRoutes((previous) => [...previous, { kind: "preview", title }]);
  const openCreator = (credit: CreatorCredit) =>
    setRoutes((previous) => [...previous, { kind: "creator", credit }]);
  const goBack = useCallback(
    () => setRoutes((previous) => previous.slice(0, -1)),
    [],
  );
  const canGoBack = routes.length > 0;
  useEffect(() => {
    onNested(canGoBack);
    return () => onNested(false);
  }, [canGoBack, onNested]);
  useEffect(() => {
    if (!active || !canGoBack) return;
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        goBack();
        return true;
      },
    );
    return () => subscription.remove();
  }, [active, canGoBack, goBack]);

  return (
    <View style={layoutStyles.fill}>
      <View
        style={layoutStyles.fill}
        pointerEvents={canGoBack ? "none" : "auto"}
        accessibilityElementsHidden={canGoBack}
        importantForAccessibility={canGoBack ? "no-hide-descendants" : "auto"}
      >
        <ScrollView contentContainerStyle={styles.overview}>
          <Shelf
            heading={weeklyCharts.movies.heading}
            attribution={weeklyAttribution}
            empty={weeklyCharts.movies.empty}
            request={moviesRequest}
            cardWidth={cardWidth}
            saved={saved}
            onTitle={openTitle}
            onSeeAll={() => setRoutes([{ kind: "movies" }])}
            onConfigure={onConfigure}
          />
          <Shelf
            heading="This season’s anime"
            attribution={`${seasonLabel(selection)} · Via Tenrai`}
            empty="No anime found for this season."
            request={request}
            cardWidth={cardWidth}
            saved={saved}
            onTitle={openTitle}
            onSeeAll={() =>
              setRoutes([{ kind: "lineup", selection, current: true }])
            }
          />
          <Shelf
            heading="Top manga"
            attribution="MyAnimeList ranking · Via Tenrai"
            empty="No manga found."
            request={mangaRequest}
            cardWidth={cardWidth}
            saved={saved}
            onTitle={openTitle}
            onSeeAll={() => setRoutes([{ kind: "manga" }])}
          >
            <ChartPicker
              charts={mangaCharts}
              value={mangaChart}
              onChange={setMangaChart}
            />
          </Shelf>
          <Shelf
            heading={weeklyCharts.tv.heading}
            attribution={weeklyAttribution}
            empty={weeklyCharts.tv.empty}
            request={tvRequest}
            cardWidth={cardWidth}
            saved={saved}
            onTitle={openTitle}
            onSeeAll={() => setRoutes([{ kind: "tv" }])}
            onConfigure={onConfigure}
          />
          <Shelf
            heading={
              gameChart === "upcoming" ? "Upcoming games" : "Popular games"
            }
            attribution={gamesAttribution[gameChart]}
            empty="No games found."
            request={gamesRequest}
            cardWidth={cardWidth}
            saved={saved}
            onTitle={openTitle}
            onSeeAll={() => setRoutes([{ kind: "games" }])}
            onConfigure={onConfigure}
          >
            <ChartPicker
              charts={gameCharts}
              value={gameChart}
              onChange={setGameChart}
            />
          </Shelf>
          <Shelf
            {...bookChart}
            request={booksRequest}
            cardWidth={cardWidth}
            saved={saved}
            onTitle={openTitle}
            onSeeAll={() => setRoutes([{ kind: "books" }])}
          />
        </ScrollView>
      </View>
      {routes.map((route, depth) => {
        const active = depth === routes.length - 1;
        const key =
          route.kind === "lineup"
            ? `${depth}-${seasonLabel(route.selection)}`
            : `${depth}-${route.kind}`;
        return (
          <View
            key={key}
            style={styles.layer}
            pointerEvents={active ? "auto" : "none"}
            accessibilityElementsHidden={!active}
            importantForAccessibility={active ? "auto" : "no-hide-descendants"}
          >
            {route.kind === "lineup" ||
            route.kind === "manga" ||
            route.kind === "games" ||
            route.kind === "movies" ||
            route.kind === "tv" ||
            route.kind === "books" ? (
              <TitleGrid
                key={
                  route.kind === "manga"
                    ? mangaChart
                    : route.kind === "games"
                      ? gameChart
                      : undefined
                }
                route={route}
                sharedFirstPage={
                  route.kind === "books" ? booksRequest : undefined
                }
                mangaChart={mangaChart}
                onMangaChart={setMangaChart}
                gameChart={gameChart}
                onGameChart={setGameChart}
                nearby={selection}
                active={active}
                saved={saved}
                onConfigure={onConfigure}
                onBack={goBack}
                onTitle={openTitle}
                onSeason={(next) => {
                  if (route.kind !== "lineup") return;
                  setRoutes((previous) => [
                    ...previous.slice(0, -1),
                    {
                      ...route,
                      selection: next,
                      current:
                        depth === 0 &&
                        next.year === selection.year &&
                        next.season === selection.season,
                    },
                  ]);
                }}
                onArchive={() => {
                  if (routes[depth - 1]?.kind === "archive") goBack();
                  else
                    setRoutes((previous) => [...previous, { kind: "archive" }]);
                }}
              />
            ) : route.kind === "archive" ? (
              <SeasonArchive
                onBack={goBack}
                onSelect={(next, archiveSeasons) =>
                  setRoutes((previous) => [
                    ...previous,
                    {
                      kind: "lineup",
                      selection: next,
                      current: false,
                      archiveSeasons,
                    },
                  ])
                }
              />
            ) : route.kind === "creator" ? (
              <CreatorGrid
                credit={route.credit}
                entries={entries}
                onBack={goBack}
                onTitle={openTitle}
              />
            ) : routes[depth - 1]?.kind === "creator" ||
              route.title.type === "Movie" ||
              route.title.type === "TV Show" ||
              route.title.type === "Book" ? (
              <CatalogDetailsPreview
                title={route.title}
                entries={entries}
                saved={saved.get(discoverySourceKey(route.title))}
                onBack={goBack}
                onAdd={onAdd}
                onOpenSaved={onOpenSaved}
                onCreator={openCreator}
                onRelated={onRelated}
                onConfigure={
                  route.title.type === "Book" ? undefined : onConfigure
                }
              />
            ) : (
              <TitlePreview
                title={route.title}
                saved={saved.get(discoverySourceKey(route.title))}
                onBack={goBack}
                onAdd={onAdd}
                onOpenSaved={onOpenSaved}
                onCreator={openCreator}
                onRelated={onRelated}
              />
            )}
          </View>
        );
      })}
    </View>
  );
}
