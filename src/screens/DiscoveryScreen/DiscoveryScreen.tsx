import { useCallback, useEffect, useRef, useState } from "react";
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
  nearbyAnimeSeasons,
} from "../../discovery";
import type { MediaEntry } from "../../model";
import type {
  AnimeSeason,
  SeasonalAnime,
  SeasonSelection,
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
  | { kind: "preview"; anime: SeasonalAnime };
type OpenAnime = (anime: SeasonalAnime) => void;

const seasonLabel = ({ year, season }: SeasonSelection) =>
  `${seasonNames[season]} ${year}`;
const loadCurrent = (signal: AbortSignal) => getSeasonLineup(null, 1, signal);
const archivePageSize = 5;
const malAnimeId = (url: string) =>
  /^https?:\/\/(?:www\.)?myanimelist\.net\/anime\/([1-9]\d*)(?:[/?#]|$)/i.exec(
    url,
  )?.[1] ?? "";

function Action({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon: IconName;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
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
  onBack,
  onArchive,
}: {
  title: string;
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
        <Text style={styles.meta}>Via Tenrai</Text>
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
          ? "Couldn’t reach the lineup. Check your connection and try again."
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
      accessibilityLabel="Loading anime discovery"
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

function AnimeCard({
  anime,
  width,
  saved,
  onOpen,
}: {
  anime: SeasonalAnime;
  width: number;
  saved: boolean;
  onOpen: OpenAnime;
}) {
  const facts = [
    anime.creator || anime.format,
    anime.duration ? `${anime.duration} eps` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Pressable
      onPress={() => onOpen(anime)}
      accessibilityRole="button"
      accessibilityLabel={[
        `Preview ${anime.title}`,
        anime.score === null
          ? null
          : `MyAnimeList score ${anime.score.toFixed(2)} out of 10`,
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
        <Cover uri={anime.coverUri} type="Anime" title={anime.title} />
        {anime.score !== null ? (
          <View style={styles.scoreBadge} pointerEvents="none">
            <Icon name="star" size={12} color={palette.secondary} />
            <Text style={styles.scoreText}>{anime.score.toFixed(2)}</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.title} numberOfLines={2}>
        {anime.title}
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

function SeasonLineup({
  route,
  nearby,
  active,
  saved,
  onSeason,
  onAnime,
  onArchive,
  onBack,
}: {
  route: Extract<Route, { kind: "lineup" }>;
  nearby: SeasonSelection;
  active: boolean;
  saved: ReadonlyMap<string, MediaEntry>;
  onSeason: (selection: SeasonSelection) => void;
  onAnime: OpenAnime;
  onArchive: () => void;
  onBack: () => void;
}) {
  const { width } = useWindowDimensions();
  const columns = width >= 720 ? 4 : 2;
  const cardWidth =
    (width - SPACING.lg * 2 - SPACING.md * (columns - 1)) / columns;
  const { current } = route;
  const { year: selectedYear, season: selectedSeason } = route.selection;
  const load = useCallback(
    (signal: AbortSignal) =>
      getSeasonLineup(
        current ? null : { year: selectedYear, season: selectedSeason },
        1,
        signal,
      ),
    [current, selectedYear, selectedSeason],
  );
  const request = useDiscoveryRequest(load);
  const selection =
    current && request.result
      ? currentAnimeSeason(request.result.fetchedAt)
      : route.selection;
  const { year, season } = selection;
  const choices = route.archiveSeasons
    ? route.archiveSeasons.map((choice) => ({ year, season: choice }))
    : nearbyAnimeSeasons(current ? selection : nearby);
  const [more, setMore] = useState<SeasonalAnime[]>([]);
  const [next, setNext] = useState<number | null>();
  const [moreError, setMoreError] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [cachedPageAt, setCachedPageAt] = useState<number>();
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const nextPage = next === undefined ? request.result?.data.nextPage : next;
  const entries = [
    ...new Map(
      [...(request.result?.data.results ?? []), ...more].map((anime) => [
        anime.id,
        anime,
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
      const page = await getSeasonLineup(
        current ? null : { year, season },
        nextPage,
        controller.signal,
      );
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
        title={seasonLabel(selection)}
        onBack={onBack}
        onArchive={onArchive}
      />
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
          keyExtractor={(anime) => anime.id}
          columnWrapperStyle={styles.gridRow}
          ItemSeparatorComponent={RowGap}
          contentContainerStyle={styles.grid}
          renderItem={({ item }) => (
            <AnimeCard
              anime={item}
              width={cardWidth}
              saved={saved.has(malAnimeId(item.sourceUrl))}
              onOpen={onAnime}
            />
          )}
          onEndReached={() => {
            if (!moreError) void loadMore();
          }}
          onEndReachedThreshold={0.5}
          ListEmptyComponent={
            request.result ? (
              <Empty text="No anime found for this season." />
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

function AnimePreview({
  anime,
  saved,
  onBack,
  onAdd,
  onOpenSaved,
}: {
  anime: SeasonalAnime;
  saved: MediaEntry | undefined;
  onBack: () => void;
  onAdd: (result: CatalogResult) => void;
  onOpenSaved: (entry: MediaEntry) => void;
}) {
  const premiere = [
    anime.season ? seasonNames[anime.season] : null,
    anime.releaseYear,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <>
      <Header title="Anime preview" onBack={onBack} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.previewHero}>
          <View style={[styles.poster, styles.previewPoster]}>
            <Cover type="Anime" title={anime.title} uri={anime.coverUri} />
          </View>
          <View style={styles.previewCopy}>
            <Text style={styles.previewTitle} accessibilityRole="header">
              {anime.title}
            </Text>
            {anime.japaneseTitle && anime.japaneseTitle !== anime.title ? (
              <Text style={styles.meta}>{anime.japaneseTitle}</Text>
            ) : null}
            {premiere || anime.format ? (
              <Text style={styles.meta}>
                {[premiere, anime.format].filter(Boolean).join(" · ")}
              </Text>
            ) : null}
            {anime.creator ? (
              <Text style={styles.meta}>Studio: {anime.creator}</Text>
            ) : null}
            {anime.duration ? (
              <Text style={styles.meta}>
                {anime.duration} {anime.duration === 1 ? "episode" : "episodes"}
              </Text>
            ) : null}
          </View>
        </View>
        {anime.score !== null ? (
          <View style={styles.scorePanel}>
            <Text style={styles.meta}>MyAnimeList score</Text>
            <Text style={styles.scoreValue}>{anime.score.toFixed(2)} / 10</Text>
            <Text style={styles.meta}>Community score</Text>
          </View>
        ) : null}
        <View style={styles.section}>
          {saved ? <Text style={styles.saved}>In your library</Text> : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => (saved ? onOpenSaved(saved) : onAdd(anime))}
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
        {anime.summary ? (
          <View style={styles.section}>
            <Text style={styles.heading} accessibilityRole="header">
              Synopsis
            </Text>
            <Text style={styles.body}>{anime.summary}</Text>
          </View>
        ) : null}
        {(
          [
            ["Genres", anime.genres],
            ["Themes", anime.themes],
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
          onPress={() => void Linking.openURL(anime.sourceUrl)}
        >
          <Text style={actionStyles.quietActionText}>View on MyAnimeList</Text>
        </Pressable>
      </ScrollView>
    </>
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
  const request = useDiscoveryRequest(loadCurrent);
  const selection = currentAnimeSeason(request.result?.fetchedAt);
  const saved = new Map(
    entries
      .filter((entry) => entry.type === "Anime")
      .map((entry) => [malAnimeId(entry.sourceUrl), entry]),
  );
  saved.delete("");
  const openAnime = (anime: SeasonalAnime) =>
    setRoutes((previous) => [...previous, { kind: "preview", anime }]);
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
        <View style={styles.shelfHeader}>
          <View style={styles.headerCopy}>
            <Text style={styles.heading} accessibilityRole="header">
              This season’s anime
            </Text>
            <Text style={styles.meta}>
              {seasonLabel(selection)} · Via Tenrai
            </Text>
          </View>
          <Action
            label="See all"
            icon="chevronRight"
            onPress={() =>
              setRoutes([{ kind: "lineup", selection, current: true }])
            }
          />
        </View>
        <Notice
          error={request.error}
          loading={request.loading}
          cachedAt={
            request.result?.cached ? request.result.fetchedAt : undefined
          }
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
            {request.result.data.results.slice(0, 8).map((anime) => (
              <AnimeCard
                key={anime.id}
                anime={anime}
                width={Math.min(154, width * 0.32)}
                saved={saved.has(malAnimeId(anime.sourceUrl))}
                onOpen={openAnime}
              />
            ))}
          </ScrollView>
        ) : request.result ? (
          <Empty text="No anime found for this season." />
        ) : null}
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
            {route.kind === "lineup" ? (
              <SeasonLineup
                route={route}
                nearby={selection}
                active={active}
                saved={saved}
                onBack={goBack}
                onAnime={openAnime}
                onSeason={(next) =>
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
                  ])
                }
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
              <AnimePreview
                anime={route.anime}
                saved={saved.get(malAnimeId(route.anime.sourceUrl))}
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
