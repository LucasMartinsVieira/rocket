import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { BookEdition } from "../../model";
import type { BookEditionPage, BookLanguage } from "../../providers/books";
import { catalogAdapters } from "../../providers/registry";
import { usePalette } from "../../themeContext";
import { Icon } from "../Icon";
import { useActionStyles } from "../shared/actions.styles";
import { useFormStyles } from "../shared/form.styles";
import { useLayoutStyles } from "../shared/layout.styles";
import { EditionRow } from "./EditionRow";
import { IsbnSheet, LanguageSheet, languageLabel } from "./EditionSearch";
import { useStyles } from "./styles";

export function BookEditionInfo({ edition }: { edition: BookEdition }) {
  const styles = useStyles();
  const facts = [edition.language, edition.publisher, edition.format].filter(
    Boolean,
  );
  return (
    <View style={styles.info}>
      <Text style={styles.title}>{edition.title || "Untitled edition"}</Text>
      {facts.length ? (
        <Text style={styles.metadata}>{facts.join(" · ")}</Text>
      ) : null}
      {edition.publicationYear ? (
        <Text style={styles.metadata}>
          Edition published {edition.publicationYear}
        </Text>
      ) : null}
      {edition.isbns.length ? (
        <Text style={styles.metadata}>ISBN {edition.isbns.join(", ")}</Text>
      ) : null}
    </View>
  );
}

type Props = {
  workId: string;
  workTitle: string;
  edition?: BookEdition;
  inline?: boolean;
  lookupIsbn?: string;
  onChange: (edition?: BookEdition) => void;
};

function mergeEditions(previous: BookEdition[], next: BookEdition[]) {
  const merged = new Map(previous.map((item) => [item.id, item]));
  for (const item of next) {
    if (!merged.has(item.id)) merged.set(item.id, item);
  }
  return [...merged.values()];
}

function EditionPicker({
  workId,
  workTitle,
  edition,
  lookupIsbn,
  onChange,
  onClose,
}: Props & { onClose: () => void }) {
  const palette = usePalette();
  const layoutStyles = useLayoutStyles();
  const styles = useStyles();
  const actionStyles = useActionStyles();
  const formStyles = useFormStyles();
  const { width, fontScale } = useWindowDimensions();
  const [page, setPage] = useState<BookEditionPage>();
  const [filteredPage, setFilteredPage] = useState<BookEditionPage>();
  const [indexedLanguages, setIndexedLanguages] = useState<BookLanguage[]>([]);
  const [loading, setLoading] = useState(true);
  const [selecting, setSelecting] = useState(false);
  const [sheet, setSheet] = useState<"language" | "isbn" | null>(null);
  const [error, setError] = useState(false);
  const [languageSearchFailed, setLanguageSearchFailed] = useState(false);
  const [{ name: language, codes }, setFilter] = useState<{
    name: string | null;
    codes: string[];
  }>({ name: null, codes: [] });
  const list = useRef<FlatList<BookEdition>>(null);
  const request = useRef<AbortController | null>(null);
  const selection = useRef<AbortController | null>(null);
  const editionsByLanguage = new Map<string, BookEdition[]>();
  const savedEdition = edition
    ? [page?.editions.find(({ id }) => id === edition.id) ?? edition]
    : [];
  const allEditions = mergeEditions(savedEdition, page?.editions ?? []);
  for (const item of allEditions) {
    // Older saved editions can contain the code when the device lacked a display name.
    const names = item.language
      .split(", ")
      .map((name) => (name === "por" || name === "pt" ? "Portuguese" : name));
    for (const name of new Set(names)) {
      const editions = editionsByLanguage.get(name);
      if (editions) editions.push(item);
      else editionsByLanguage.set(name, [item]);
    }
  }
  const languages = [
    ...new Set([
      ...indexedLanguages.map(({ name }) => name),
      ...editionsByLanguage.keys(),
    ]),
  ]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));
  if (editionsByLanguage.has("")) languages.push("");

  const languageCodes = (name: string | null) =>
    indexedLanguages
      .filter((item) => item.name === name)
      .map((item) => item.code);
  const searchCodes = languageSearchFailed ? [] : codes;
  const isLanguageSearch = searchCodes.length > 0;
  const nextOffset = isLanguageSearch
    ? filteredPage?.nextOffset
    : page?.nextOffset;
  const visibleEditions =
    language === null
      ? allEditions
      : mergeEditions(
          editionsByLanguage.get(language) ?? [],
          filteredPage?.editions ?? [],
        );

  useEffect(() => {
    const controller = new AbortController();
    void catalogAdapters.books
      .editionLanguages(workId, controller.signal)
      .then((languages) => {
        if (!controller.signal.aborted) setIndexedLanguages(languages);
      })
      .catch(() => undefined);
    return () => {
      controller.abort();
      request.current?.abort();
      selection.current?.abort();
    };
  }, [workId]);

  async function load(offset: number, codes: string[] = []) {
    if (request.current && !request.current.signal.aborted) return;
    const controller = new AbortController();
    request.current = controller;
    const filtered = codes.length > 0;
    setLoading(true);
    setError(false);
    try {
      const next = filtered
        ? await catalogAdapters.books.editionsInLanguage(
            workId,
            codes,
            offset,
            controller.signal,
          )
        : await catalogAdapters.books.editions(
            workId,
            offset,
            lookupIsbn,
            controller.signal,
          );
      if (controller.signal.aborted) return;
      const mergePage = (previous?: BookEditionPage) => ({
        editions: mergeEditions(previous?.editions ?? [], next.editions),
        isbnMatchId: previous?.isbnMatchId ?? next.isbnMatchId,
        nextOffset: next.nextOffset,
      });
      if (filtered) setFilteredPage(mergePage);
      else setPage(mergePage);
    } catch {
      if (!controller.signal.aborted) {
        if (filtered) setLanguageSearchFailed(true);
        else setError(true);
      }
    } finally {
      if (!controller.signal.aborted) {
        request.current = null;
        setLoading(false);
      }
    }
  }

  const selectLanguage = (value: string | null) => {
    if (selection.current || value === language) return;
    const codes = languageCodes(value);
    request.current?.abort();
    request.current = null;
    setFilter({ name: value, codes });
    setFilteredPage(undefined);
    setLanguageSearchFailed(false);
    list.current?.scrollToOffset({ offset: 0, animated: false });
    if (codes.length) void load(0, codes);
    else if (!page) void load(0);
    else setLoading(false);
  };

  const close = () => {
    selection.current?.abort();
    onClose();
  };

  const choose = async (item?: BookEdition) => {
    if (selection.current) return;
    // Only language search returns index records. Work and ISBN results are complete.
    if (item && filteredPage?.editions.includes(item)) {
      const controller = new AbortController();
      selection.current = controller;
      setSelecting(true);
      const details = await catalogAdapters.books
        .editionDetails(item, controller.signal)
        .catch(() => item);
      if (controller.signal.aborted) return;
      onChange(details);
    } else {
      onChange(item);
    }
    close();
  };

  return (
    <Modal
      visible
      animationType="slide"
      onShow={() => void load(0)}
      onRequestClose={close}
    >
      <SafeAreaView style={layoutStyles.screen} edges={["top", "bottom"]}>
        <View style={[layoutStyles.modalHeader, styles.header]}>
          <Pressable
            onPress={close}
            style={actionStyles.closeButton}
            accessibilityRole="button"
            accessibilityLabel="Back from editions"
          >
            <Icon name="chevronLeft" size={24} color={palette.ink} />
          </Pressable>
          <View style={styles.headerTitle}>
            <Text style={styles.screenTitle} accessibilityRole="header">
              Choose edition
            </Text>
            <Text style={styles.fact} numberOfLines={2}>
              {workTitle}
            </Text>
          </View>
          {selecting ? (
            <ActivityIndicator
              color={palette.violetText}
              accessibilityLabel="Loading edition details"
            />
          ) : null}
        </View>
        <View style={styles.toolbar}>
          {languages.some(Boolean) ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Filter editions by language: ${languageLabel(language)}`}
              accessibilityState={{
                expanded: sheet === "language",
                disabled: selecting,
              }}
              disabled={selecting}
              onPress={() => setSheet("language")}
              style={({ pressed }) => [
                styles.tool,
                styles.languageTool,
                language !== null && styles.filtered,
                pressed && styles.pressed,
              ]}
            >
              {width / fontScale >= 360 ? (
                <Icon name="globe" size={18} color={palette.muted} />
              ) : null}
              <Text style={styles.toolLabel}>{languageLabel(language)}</Text>
              <Icon name="chevronDown" size={16} color={palette.muted} />
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{
              expanded: sheet === "isbn",
              disabled: selecting,
            }}
            disabled={selecting}
            onPress={() => setSheet("isbn")}
            style={({ pressed }) => [styles.tool, pressed && styles.pressed]}
          >
            <Icon name="search" size={18} color={palette.muted} />
            <Text style={styles.toolLabel}>Find by ISBN</Text>
          </Pressable>
        </View>
        <FlatList
          ref={list}
          data={visibleEditions}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.content}
          renderItem={({ item }) => (
            <EditionRow
              item={item}
              workTitle={workTitle}
              selected={item.id === edition?.id}
              isbnMatch={item.id === page?.isbnMatchId}
              disabled={selecting}
              onPress={() => void choose(item)}
            />
          )}
          ListFooterComponent={
            selecting ? undefined : loading ? (
              <ActivityIndicator
                style={styles.message}
                color={palette.violetText}
                accessibilityLabel="Loading editions"
              />
            ) : error ? (
              <View>
                <Text
                  style={[formStyles.errorText, styles.message]}
                  accessibilityRole="alert"
                >
                  Could not load Open Library editions. You can still use the
                  work.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  style={actionStyles.quietAction}
                  onPress={() => void load(page?.nextOffset ?? 0)}
                >
                  <Text style={actionStyles.quietActionText}>Retry</Text>
                </Pressable>
              </View>
            ) : nextOffset !== undefined || languageSearchFailed ? (
              <View>
                {languageSearchFailed ? (
                  <Text
                    style={layoutStyles.emptyBody}
                    accessibilityLiveRegion="polite"
                  >
                    Open Library’s language search is unavailable. You can
                    browse the work’s editions by page.
                  </Text>
                ) : null}
                {nextOffset !== undefined || (languageSearchFailed && !page) ? (
                  <Pressable
                    accessibilityRole="button"
                    style={actionStyles.quietAction}
                    onPress={() => void load(nextOffset ?? 0, searchCodes)}
                  >
                    <Text style={actionStyles.quietActionText}>
                      Load more editions
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : !visibleEditions.length ? (
              <Text
                style={[styles.metadata, styles.message]}
                accessibilityLiveRegion="polite"
              >
                {language === null
                  ? "Open Library has no edition details for this work."
                  : "No editions found in this language."}
              </Text>
            ) : undefined
          }
        />
        <View style={styles.footer}>
          <Pressable
            onPress={() => void choose()}
            disabled={selecting}
            style={({ pressed }) => [
              actionStyles.quietAction,
              pressed && styles.pressed,
              selecting && actionStyles.disabledButton,
            ]}
            accessibilityRole="button"
            accessibilityState={{ disabled: selecting }}
          >
            <Text style={[actionStyles.quietActionText, styles.footerText]}>
              {edition ? "Clear edition" : "Continue without an edition"}
            </Text>
          </Pressable>
        </View>
        {sheet === "language" ? (
          <LanguageSheet
            language={language}
            languages={languages}
            onLanguage={selectLanguage}
            onClose={() => setSheet(null)}
          />
        ) : sheet === "isbn" ? (
          <IsbnSheet
            workId={workId}
            workTitle={workTitle}
            editions={allEditions}
            selectedId={edition?.id}
            onChoose={choose}
            onClose={() => setSheet(null)}
          />
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

function InlineEdition({
  edition,
  onChange,
  onOpen,
}: Pick<Props, "edition" | "onChange"> & { onOpen: () => void }) {
  const styles = useStyles();
  const palette = usePalette();
  const actions = useActionStyles();
  const format = edition?.format;
  const publication = [
    format && format.charAt(0).toUpperCase() + format.slice(1),
    edition?.publicationYear,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <View style={styles.inline}>
      <Icon name="book" size={19} color={palette.violetText} />
      {edition ? (
        <>
          <View style={[styles.rowInfo, styles.info]}>
            <Text style={styles.title}>
              {[edition.language, edition.publisher]
                .filter(Boolean)
                .join(" · ") || "Selected edition"}
            </Text>
            {publication ? (
              <Text style={styles.metadata}>{publication}</Text>
            ) : null}
            {edition.isbns.length ? (
              <Text style={styles.isbn}>ISBN {edition.isbns.join(" / ")}</Text>
            ) : null}
          </View>
          <View style={styles.inlineActions}>
            <Pressable
              onPress={onOpen}
              accessibilityRole="button"
              accessibilityLabel="Change edition"
              style={({ pressed }) => [
                actions.quietAction,
                pressed && styles.pressed,
              ]}
            >
              <Text style={actions.quietActionText}>Change</Text>
            </Pressable>
            <Pressable
              onPress={() => onChange()}
              accessibilityRole="button"
              accessibilityLabel="Clear edition"
              style={({ pressed }) => [
                actions.quietAction,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.metadata}>Clear</Text>
            </Pressable>
          </View>
        </>
      ) : (
        <Pressable
          onPress={onOpen}
          accessibilityRole="button"
          style={({ pressed }) => [styles.choose, pressed && styles.pressed]}
        >
          <Text style={[styles.title, styles.rowInfo, styles.chooseText]}>
            Choose edition
          </Text>
          <Icon name="chevronRight" size={18} color={palette.violetText} />
        </Pressable>
      )}
    </View>
  );
}

export function BookEditionControl(props: Props) {
  const styles = useStyles();
  const actionStyles = useActionStyles();
  const [open, setOpen] = useState(false);
  return (
    <>
      {props.inline ? (
        <InlineEdition
          edition={props.edition}
          onChange={props.onChange}
          onOpen={() => setOpen(true)}
        />
      ) : (
        <View style={styles.control}>
          {props.edition ? <BookEditionInfo edition={props.edition} /> : null}
          <Pressable
            onPress={() => setOpen(true)}
            style={actionStyles.quietAction}
            accessibilityRole="button"
          >
            <Text style={actionStyles.quietActionText}>
              {props.edition ? "Change edition" : "Choose edition"}
            </Text>
          </Pressable>
          {props.edition ? (
            <Pressable
              onPress={() => props.onChange()}
              style={actionStyles.quietAction}
              accessibilityRole="button"
            >
              <Text style={actionStyles.quietActionText}>Clear edition</Text>
            </Pressable>
          ) : null}
        </View>
      )}
      {open ? (
        <EditionPicker {...props} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}
