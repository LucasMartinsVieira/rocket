import { Linking, Pressable, Text, View } from "react-native";
import {
  type CatalogResult,
  type CreatorCredit,
  matchesMdblistEntry,
} from "../../catalog";
import { BookEditionControl } from "../../components/BookEditionControl";
import { CatalogScores } from "../../components/CatalogScores";
import { CreatorCredits } from "../../components/CreatorCredits";
import { Icon } from "../../components/Icon";
import { Cover } from "../../components/MediaUI";
import { RelatedTitles } from "../../components/RelatedTitles";
import { useActionStyles } from "../../components/shared/actions.styles";
import {
  type BookEdition,
  editionEntryFields,
  formatDuration,
  type MediaEntry,
  openLibraryWorkId,
  originalBookTitle,
} from "../../model";
import { usePalette } from "../../themeContext";
import { useStyles } from "./styles";

type Props = {
  result: CatalogResult;
  entries: readonly MediaEntry[];
  editingEntryId?: string;
  onCollapse: () => void;
  onEdition: (edition?: BookEdition) => void;
  onCreator: (credit: CreatorCredit) => void;
  onRelated: (result: CatalogResult) => void;
  onImport: (result: CatalogResult) => void;
};

function previewFacts(result: CatalogResult, original?: string) {
  const year = result.releaseYear;
  if (original) return year ? `${original} (${year})` : original;
  if (result.type === "Book")
    return year ? `First published ${year}` : "Year unknown";
  return [
    result.type,
    year ?? "Year unknown",
    result.type === "TV Show" &&
      formatDuration(result.type, result.duration ?? null),
  ]
    .filter(Boolean)
    .join(" · ");
}

export function LookupPreview({
  result,
  entries,
  editingEntryId,
  onCollapse,
  onEdition,
  onCreator,
  onRelated,
  onImport,
}: Props) {
  const styles = useStyles();
  const palette = usePalette();
  const actionStyles = useActionStyles();
  // Only the display fields change with the edition. Import the work and its
  // edition together so the form keeps the original title and source identity.
  const { title, coverUri, summary } = editionEntryFields(
    result,
    result.bookEdition,
  );
  const original = originalBookTitle(result);
  const facts = previewFacts(result, original);
  const workId = openLibraryWorkId(result);
  const saved = entries.some(
    (entry) =>
      entry.id !== editingEntryId &&
      (workId
        ? openLibraryWorkId(entry) === workId
        : matchesMdblistEntry(result, entry)),
  );
  const duplicateBook = Boolean(workId && saved);
  const score = result.communityScores?.find(
    ({ source }) => source === "openlibrary",
  );

  return (
    <View style={styles.preview}>
      <View style={styles.previewRow}>
        <View style={styles.previewCover}>
          <Cover uri={coverUri} type={result.type} title={title} />
        </View>
        <View style={styles.previewCopy}>
          <Pressable
            onPress={onCollapse}
            accessibilityRole="button"
            accessibilityState={{ expanded: true }}
            accessibilityLabel={`Collapse preview of ${title}`}
            accessibilityHint={original ? `Original title: ${facts}` : facts}
            style={({ pressed }) => [
              styles.collapse,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.copy}>
              <Text style={styles.heading} accessibilityLiveRegion="polite">
                {title}
              </Text>
              <Text style={styles.meta}>{facts}</Text>
            </View>
            <Icon name="chevronUp" size={20} color={palette.quiet} />
          </Pressable>
          <CreatorCredits title={result} onCreator={onCreator} />
          <Pressable
            onPress={() =>
              void Linking.openURL(result.sourceUrl).catch(() => undefined)
            }
            accessibilityRole="link"
            accessibilityLabel={`View ${title} on ${result.provider}`}
            accessibilityHint={
              score
                ? `Community score ${score.value.toFixed(2)} out of 5${score.count === undefined ? "" : `, ${score.count} ratings`}`
                : undefined
            }
            style={({ pressed }) => [styles.source, pressed && styles.pressed]}
          >
            {score ? (
              <View style={styles.score}>
                <Icon
                  name="star"
                  size={14}
                  color={palette.secondary}
                  fill={palette.secondary}
                />
                <Text style={styles.scoreValue}>
                  {score.value.toFixed(2)} / 5
                </Text>
              </View>
            ) : null}
            <View style={styles.sourceName}>
              <Text style={styles.meta}>{result.provider}</Text>
              <Icon name="externalLink" size={14} color={palette.quiet} />
            </View>
          </Pressable>
        </View>
      </View>
      {saved ? (
        <Text accessibilityLiveRegion="polite" style={styles.label}>
          {duplicateBook
            ? "Already in your library. Edit that title to change its edition."
            : "Already in your library"}
        </Text>
      ) : null}
      <Text style={styles.synopsis} numberOfLines={3}>
        {summary || "No synopsis available."}
      </Text>
      {!score ? <CatalogScores scores={result.communityScores} /> : null}
      <RelatedTitles title={result} onOpen={onRelated} />
      {workId ? (
        <BookEditionControl
          key={workId}
          workId={workId}
          workTitle={result.bookWorkTitle ?? result.title}
          edition={result.bookEdition}
          inline
          lookupIsbn={result.bookLookupIsbn}
          onChange={onEdition}
        />
      ) : null}
      <Pressable
        disabled={duplicateBook}
        onPress={() => {
          if (!duplicateBook) onImport(result);
        }}
        style={({ pressed }) => [
          styles.continueButton,
          duplicateBook && actionStyles.disabledButton,
          pressed && styles.pressed,
        ]}
        accessibilityRole="button"
        accessibilityState={{ disabled: duplicateBook }}
        accessibilityHint="Fill the title form for review before saving"
      >
        <Icon name="notebookPen" size={18} color={palette.onAccent} />
        <Text style={styles.continueText}>Continue to form</Text>
      </Pressable>
    </View>
  );
}
