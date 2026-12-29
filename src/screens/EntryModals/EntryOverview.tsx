import { useRef, useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { type CreatorCredit, discoverySourceKey } from "../../catalog";
import { ActivitySheet } from "../../components/ActivityControls";
import { SavedCreatorCredits } from "../../components/CreatorCredits";
import { Icon, MEDIA_TYPE_ICONS } from "../../components/Icon";
import { Cover } from "../../components/MediaUI";
import { RatingStars } from "../../components/RatingStars";
import {
  contentWidth,
  useDetailStyles,
} from "../../components/shared/entryDetails.styles";
import { useMediaStyles } from "../../components/shared/mediaPresentation.styles";
import {
  CREATOR_ROLE,
  formatCalendarDate,
  formatDuration,
  type MediaEntry,
  type MediaStatus,
  STATUSES,
} from "../../model";
import { usePalette } from "../../themeContext";

export function EntryOverview({
  entry,
  statusBusy,
  onChangeStatus,
  onChangeRating,
  onCreator,
}: {
  entry: MediaEntry;
  statusBusy: boolean;
  onChangeStatus: (status: MediaStatus) => void;
  onChangeRating: (rating: number | null) => Promise<void>;
  onCreator: (credit: CreatorCredit) => void;
}) {
  const palette = usePalette();
  const styles = useDetailStyles();
  const media = useMediaStyles();
  const { width, fontScale = 1 } = useWindowDimensions();
  const stacked = Math.min(width, contentWidth) / fontScale < 350;
  const [showAllTitles, setShowAllTitles] = useState(false);
  const extraTitles = entry.alternateTitles.length - 1;
  const [choosingStatus, setChoosingStatus] = useState(false);
  const ratingPending = useRef(false);
  const [savingRating, setSavingRating] = useState(false);
  const duration = formatDuration(entry.type, entry.duration);
  const sourceKey =
    entry.type === "Movie" || entry.type === "TV Show"
      ? ""
      : discoverySourceKey(entry);
  const creator = entry.creator ? (
    <Text style={styles.metadata} selectable>
      <Text style={styles.caption}>
        {entry.creatorRole || CREATOR_ROLE[entry.type]}:{" "}
      </Text>
      {entry.creator}
    </Text>
  ) : null;
  return (
    <View style={styles.overview}>
      <View style={stacked ? styles.stacked : styles.hero}>
        <View
          style={[styles.poster, stacked && styles.stackedPoster]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Cover uri={entry.coverUri} type={entry.type} title={entry.title} />
        </View>
        <View style={[styles.identity, !stacked && styles.fill]}>
          <Text style={styles.title} accessibilityRole="header" selectable>
            {entry.title}
          </Text>
          {entry.alternateTitles.length ? (
            <Text selectable style={styles.altTitles}>
              {showAllTitles
                ? entry.alternateTitles.join("\n")
                : entry.alternateTitles[0]}
            </Text>
          ) : null}
          {extraTitles > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: showAllTitles }}
              onPress={() => setShowAllTitles((value) => !value)}
              style={({ pressed }) => [styles.action, pressed && styles.dim]}
            >
              <Text style={styles.actionText}>
                {showAllTitles
                  ? "Show fewer titles"
                  : `${extraTitles} more ${extraTitles === 1 ? "title" : "titles"}`}
              </Text>
              <Icon
                name={showAllTitles ? "chevronUp" : "chevronDown"}
                size={16}
                color={palette.violetText}
              />
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Status: ${entry.status}`}
            accessibilityState={{
              expanded: choosingStatus,
              disabled: statusBusy,
              busy: statusBusy,
            }}
            disabled={statusBusy}
            onPress={() => setChoosingStatus(true)}
            style={({ pressed }) => [
              media.statusSelector,
              styles.status,
              (pressed || statusBusy) && styles.dim,
            ]}
          >
            <View
              style={[
                media.statusDot,
                { backgroundColor: palette.statuses[entry.status] },
              ]}
            />
            <Text style={[media.statusSelectorText, styles.shrink]}>
              {entry.status}
            </Text>
            <Icon name="chevronDown" size={18} color={palette.muted} />
          </Pressable>
          <View style={styles.mediaLine}>
            <Icon
              name={MEDIA_TYPE_ICONS[entry.type]}
              size={16}
              color={palette.muted}
            />
            <Text style={styles.metadata}>
              {entry.type}
              {entry.releaseYear ? `  ·  ${entry.releaseYear}` : ""}
            </Text>
          </View>
          {sourceKey ? (
            <SavedCreatorCredits
              key={sourceKey}
              sourceKey={sourceKey}
              creator={entry.creator}
              onCreator={onCreator}
            >
              {creator}
            </SavedCreatorCredits>
          ) : (
            creator
          )}
          {duration ? <Text style={styles.metadata}>{duration}</Text> : null}
        </View>
      </View>
      {entry.startDate || entry.endDate ? (
        <View style={styles.dateRow}>
          {entry.startDate ? (
            <View style={styles.date}>
              <Text style={styles.caption}>Start date</Text>
              <Text style={styles.dateValue}>
                {formatCalendarDate(entry.startDate)}
              </Text>
            </View>
          ) : null}
          {entry.endDate ? (
            <View style={styles.date}>
              <Text style={styles.caption}>
                {entry.status === "Completed" ? "Finish date" : "End date"}
              </Text>
              <Text style={styles.dateValue}>
                {formatCalendarDate(entry.endDate)}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
      <View>
        <Text style={styles.caption}>Your rating</Text>
        <RatingStars
          value={entry.rating}
          disabled={savingRating}
          onChange={(rating) => {
            if (ratingPending.current || rating === entry.rating) return;
            ratingPending.current = true;
            setSavingRating(true);
            void onChangeRating(rating).finally(() => {
              ratingPending.current = false;
              setSavingRating(false);
            });
          }}
        />
      </View>
      {choosingStatus ? (
        <ActivitySheet
          title="Change status"
          closeLabel="Close status options"
          onClose={() => setChoosingStatus(false)}
        >
          <View>
            {STATUSES.map((status) => {
              const selected = entry.status === status;
              return (
                <Pressable
                  key={status}
                  accessibilityRole="radio"
                  accessibilityLabel={status}
                  accessibilityState={{
                    checked: selected,
                    disabled: statusBusy,
                  }}
                  disabled={statusBusy}
                  onPress={() => {
                    setChoosingStatus(false);
                    if (!selected) onChangeStatus(status);
                  }}
                  style={({ pressed }) => [
                    styles.option,
                    selected && styles.selected,
                    pressed && styles.dim,
                  ]}
                >
                  <View
                    style={[
                      media.statusDot,
                      { backgroundColor: palette.statuses[status] },
                    ]}
                  />
                  <Text style={styles.optionText}>{status}</Text>
                  {selected ? (
                    <Icon name="check" size={20} color={palette.violetText} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </ActivitySheet>
      ) : null}
    </View>
  );
}

const previewLines = 5;

export function EntrySummary({ summary }: { summary: string }) {
  const styles = useDetailStyles();
  const palette = usePalette();
  const [long, setLong] = useState(false);
  const [expanded, setExpanded] = useState(false);
  return (
    <View style={styles.section}>
      <Text style={styles.heading} accessibilityRole="header">
        Summary
      </Text>
      <View style={styles.summary}>
        {/* Measure one extra line so short summaries never get a toggle. */}
        <Text
          accessible={false}
          importantForAccessibility="no"
          pointerEvents="none"
          style={[styles.copy, styles.measure]}
          numberOfLines={previewLines + 1}
          onTextLayout={({ nativeEvent }) =>
            setLong(nativeEvent.lines.length > previewLines)
          }
        >
          {summary}
        </Text>
        <Text
          selectable
          style={styles.copy}
          numberOfLines={expanded ? undefined : previewLines}
        >
          {summary}
        </Text>
      </View>
      {long ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            expanded ? "Show less of summary" : "Read full summary"
          }
          accessibilityState={{ expanded }}
          onPress={() => setExpanded((value) => !value)}
          style={({ pressed }) => [styles.action, pressed && styles.dim]}
        >
          <Text style={styles.actionText}>
            {expanded ? "Show less" : "Read more"}
          </Text>
          <Icon
            name={expanded ? "chevronUp" : "chevronDown"}
            color={palette.violetText}
            size={16}
          />
        </Pressable>
      ) : null}
    </View>
  );
}
