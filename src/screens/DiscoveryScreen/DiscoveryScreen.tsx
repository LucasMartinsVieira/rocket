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
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import type { CatalogResult } from "../../catalog";
import { Icon, type IconName } from "../../components/Icon";
import { Cover } from "../../components/MediaUI";
import { actionStyles } from "../../components/shared/actions.styles";
import { layoutStyles } from "../../components/shared/layout.styles";
import {
  currentAnimeSeason,
  getSeasonArchive,
  getSeasonLineup,
  getTopManga,
  type MangaChart,
  nearbyAnimeSeasons,
} from "../../discovery";
import { formatDuration, type MediaEntry } from "../../model";
import type {
  AnimeSeason,
  SeasonSelection,
  TenraiDiscoveryPage,
  TenraiDiscoveryTitle,
} from "../../providers/tenrai";
import { palette, SPACING } from "../../theme";
import { styles } from "./styles";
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
  | { kind: "preview"; title: TenraiDiscoveryTitle };
type OpenTitle = (title: TenraiDiscoveryTitle) => void;

const seasonLabel = ({ year, season }: SeasonSelection) =>
  `${seasonNames[season]} ${year}`;
const loadCurrent = (signal: AbortSignal) => getSeasonLineup(null, 1, signal);
const mangaCharts = [
  { id: "top", label: "Top ranked" },
  { id: "bypopularity", label: "Most popular" },
  { id: "publishing", label: "Currently publishing" },
] as const satisfies readonly { id: MangaChart; label: string }[];
const archivePageSize = 5;
function malTitleId({
  type,
  sourceUrl,
}: Pick<MediaEntry, "type" | "sourceUrl">) {
  const match =
    /^https?:\/\/(?:www\.)?myanimelist\.net\/(anime|manga)\/([1-9]\d*)(?:[/?#]|$)/i.exec(
      sourceUrl,
    );
  return match && match[1].toLowerCase() === type.toLowerCase()
    ? `tenrai:${type.toLowerCase()}:${match[2]}`
    : "";
}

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
}: {
  error: boolean;
  loading: boolean;
  cachedAt?: number;
  retry: () => void;
}) {
  if (!error && cachedAt === undefined) return null;
  return (
    <View style={styles.notice}>
      <Text accessibilityLiveRegion="polite" style={styles.noticeText}>
        {cachedAt === undefined
          ? "Couldn’t load results. Check your connection and try again."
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
  );
}

function Loading() {
  return (
    <ActivityIndicator
      style={styles.loading}
      color={palette.violetText}
      accessibilityLabel="Loading Discovery titles"
    />
  );
}

function Empty({ text }: { text: string }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.meta}>{text}</Text>
    </View>
  );
}

function RowGap() {
  return <View style={styles.rowGap} />;
}

function MangaChartPicker({
  value,
  onChange,
}: {
  value: MangaChart;
  onChange: (chart: MangaChart) => void;
}) {
  return (
    <ScrollView
      horizontal
      style={styles.seasonRail}
      contentContainerStyle={styles.seasonRailContent}
      showsHorizontalScrollIndicator={false}
    >
      {mangaCharts.map(({ id, label }) => (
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

function TitleCard({
  title,
  width,
  saved,
  onOpen,
}: {
  title: TenraiDiscoveryTitle;
  width: number;
  saved: boolean;
  onOpen: OpenTitle;
}) {
  const facts = [
    title.creator || title.format,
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
        title.score === null
          ? null
          : `MyAnimeList score ${title.score.toFixed(2)} out of 10`,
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
        {title.score !== null ? (
          <View style={styles.scoreBadge} pointerEvents="none">
            <Icon name="star" size={12} color={palette.secondary} />
            <Text style={styles.scoreText}>{title.score.toFixed(2)}</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.title} numberOfLines={2}>
        {title.title}
      </Text>
      {facts ? (
        <Text style={styles.meta} numberOfLines={1}>
          {facts}
        </Text>
      ) : null}
      {saved ? <Text style={styles.saved}>In your library</Text> : null}
    </Pressable>
  );
}

function TitleGrid({
  route,
  mangaChart,
  onMangaChart,
  nearby,
  active,
  saved,
  onSeason,
  onTitle,
  onArchive,
  onBack,
}: {
  route: Extract<Route, { kind: "lineup" | "manga" }>;
  mangaChart: MangaChart;
  onMangaChart: (chart: MangaChart) => void;
  nearby: SeasonSelection;
  active: boolean;
  saved: ReadonlyMap<string, MediaEntry>;
  onSeason: (selection: SeasonSelection) => void;
  onTitle: OpenTitle;
  onArchive: () => void;
  onBack: () => void;
}) {
  const { width } = useWindowDimensions();
  const columns = width >= 720 ? 4 : 2;
  const cardWidth =
    (width - SPACING.lg * 2 - SPACING.md * (columns - 1)) / columns;
  const chart = route.kind === "manga" ? mangaChart : null;
  const manga = chart !== null;
  const lineup = route.kind === "lineup" ? route : null;
  const current = lineup?.current ?? false;
  const selectedYear = lineup?.selection.year ?? nearby.year;
  const selectedSeason = lineup?.selection.season ?? nearby.season;
  const load = useCallback(
    (page: number, signal: AbortSignal) =>
      chart
        ? getTopManga(page, signal, chart)
        : getSeasonLineup(
            current ? null : { year: selectedYear, season: selectedSeason },
            page,
            signal,
          ),
    [chart, current, selectedYear, selectedSeason],
  );
  const loadFirst = useCallback(
    (signal: AbortSignal) => load(1, signal),
    [load],
  );
  const request = useDiscoveryRequest(loadFirst);
  const selection =
    current && request.result
      ? currentAnimeSeason(request.result.fetchedAt)
      : { year: selectedYear, season: selectedSeason };
  const { year, season } = selection;
  const choices = lineup?.archiveSeasons
    ? lineup.archiveSeasons.map((choice) => ({ year, season: choice }))
    : nearbyAnimeSeasons(current ? selection : nearby);
  const [more, setMore] = useState<TenraiDiscoveryTitle[]>([]);
  const [next, setNext] = useState<number | null>();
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
  return (
    <>
      <Header
        title={manga ? "Top manga" : seasonLabel(selection)}
        attribution={manga ? "MyAnimeList ranking · Via Tenrai" : undefined}
        onBack={onBack}
        onArchive={manga ? undefined : onArchive}
      />
      {manga ? (
        <MangaChartPicker value={chart} onChange={onMangaChart} />
      ) : (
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
      )}
      <Notice
        error={request.error}
        loading={request.loading}
        cachedAt={
          request.result?.cached ? request.result.fetchedAt : cachedPageAt
        }
        retry={retry}
      />
      {request.loading && !request.result ? (
        <Loading />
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
          renderItem={({ item }) => (
            <TitleCard
              title={item}
              width={cardWidth}
              saved={saved.has(item.id)}
              onOpen={onTitle}
            />
          )}
          onEndReached={() => {
            if (!moreError) void loadMore();
          }}
          onEndReachedThreshold={0.5}
          ListEmptyComponent={
            request.result ? (
              <Empty
                text={
                  manga ? "No manga found." : "No anime found for this season."
                }
              />
            ) : undefined
          }
          ListFooterComponent={
            loadingMore ? (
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
            ) : undefined
          }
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

function TitlePreview({
  title,
  saved,
  onBack,
  onAdd,
  onOpenSaved,
}: {
  title: TenraiDiscoveryTitle;
  saved: MediaEntry | undefined;
  onBack: () => void;
  onAdd: (result: CatalogResult) => void;
  onOpenSaved: (entry: MediaEntry) => void;
}) {
  const premiere = [
    title.season ? seasonNames[title.season] : null,
    title.releaseYear,
  ]
    .filter(Boolean)
    .join(" ");
  const duration = formatDuration(title.type, title.duration ?? null);
  return (
    <>
      <Header title={`${title.type} preview`} onBack={onBack} />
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
            {title.creator ? (
              <Text style={styles.meta}>
                {title.type === "Manga" ? "Author" : "Studio"}: {title.creator}
              </Text>
            ) : null}
            {duration ? <Text style={styles.meta}>{duration}</Text> : null}
          </View>
        </View>
        {title.score !== null ? (
          <View style={styles.scorePanel}>
            <Text style={styles.meta}>MyAnimeList score</Text>
            <Text style={styles.scoreValue}>{title.score.toFixed(2)} / 10</Text>
            <Text style={styles.meta}>Community score</Text>
          </View>
        ) : null}
        <View style={styles.section}>
          {saved ? <Text style={styles.saved}>In your library</Text> : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => (saved ? onOpenSaved(saved) : onAdd(title))}
            style={({ pressed }) => [
              actionStyles.primaryButton,
              styles.previewAction,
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
              style={[actionStyles.primaryButtonText, styles.previewActionText]}
            >
              {saved ? "Open library entry" : "Add to library"}
            </Text>
          </Pressable>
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
            ["Genres", title.genres],
            ["Themes", title.themes],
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
        <Pressable
          accessibilityRole="link"
          style={[actionStyles.quietAction, styles.source]}
          onPress={() => void Linking.openURL(title.sourceUrl)}
        >
          <Text style={actionStyles.quietActionText}>View on MyAnimeList</Text>
        </Pressable>
      </ScrollView>
    </>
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
}: {
  heading: string;
  attribution: string;
  empty: string;
  request: ReturnType<typeof useDiscoveryRequest<TenraiDiscoveryPage>>;
  cardWidth: number;
  saved: ReadonlyMap<string, MediaEntry>;
  onSeeAll: () => void;
  onTitle: OpenTitle;
  children?: ReactNode;
}) {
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
              saved={saved.has(title.id)}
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
  entries,
  onAdd,
  onOpenSaved,
  onNested,
}: {
  entries: MediaEntry[];
  onAdd: (result: CatalogResult) => void;
  onOpenSaved: (entry: MediaEntry) => void;
  onNested: (nested: boolean) => void;
}) {
  const { width } = useWindowDimensions();
  const [routes, setRoutes] = useState<Route[]>([]);
  const [mangaChart, setMangaChart] = useState<MangaChart>("top");
  const request = useDiscoveryRequest(loadCurrent);
  const loadTopManga = useCallback(
    (signal: AbortSignal) => getTopManga(1, signal, mangaChart),
    [mangaChart],
  );
  const mangaRequest = useDiscoveryRequest(loadTopManga);
  const cardWidth = Math.min(154, width * 0.32);
  const selection = currentAnimeSeason(request.result?.fetchedAt);
  const saved = new Map(entries.map((entry) => [malTitleId(entry), entry]));
  saved.delete("");
  const openTitle = (title: TenraiDiscoveryTitle) =>
    setRoutes((previous) => [...previous, { kind: "preview", title }]);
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
    if (!canGoBack) return;
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        goBack();
        return true;
      },
    );
    return () => subscription.remove();
  }, [canGoBack, goBack]);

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
            <MangaChartPicker value={mangaChart} onChange={setMangaChart} />
          </Shelf>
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
            {route.kind === "lineup" || route.kind === "manga" ? (
              <TitleGrid
                key={route.kind === "manga" ? mangaChart : undefined}
                route={route}
                mangaChart={mangaChart}
                onMangaChart={setMangaChart}
                nearby={selection}
                active={active}
                saved={saved}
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
            ) : (
              <TitlePreview
                title={route.title}
                saved={saved.get(route.title.id)}
                onBack={goBack}
                onAdd={onAdd}
                onOpenSaved={onOpenSaved}
              />
            )}
          </View>
        );
      })}
    </View>
  );
}
