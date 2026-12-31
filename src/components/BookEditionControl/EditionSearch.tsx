import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import type { BookEdition } from "../../model";
import { normalizeIsbn } from "../../providers/books";
import { catalogAdapters } from "../../providers/registry";
import { usePalette } from "../../themeContext";
import { Action, ActivitySheet } from "../ActivityControls";
import { Icon } from "../Icon";
import { useFormStyles } from "../shared/form.styles";
import { EditionRow } from "./EditionRow";
import { useStyles } from "./styles";

export function languageLabel(name: string | null) {
  return name === null ? "All languages" : name || "Language unlisted";
}

export function LanguageSheet({
  languages,
  language,
  onLanguage,
  onClose,
}: {
  languages: string[];
  language: string | null;
  onLanguage: (language: string | null) => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const form = useFormStyles();
  const palette = usePalette();
  const [query, setQuery] = useState("");
  const search = query.trim().toLowerCase();
  const matches = [null, ...languages].filter((name) =>
    languageLabel(name).toLowerCase().includes(search),
  );
  return (
    <ActivitySheet
      title="Filter by language"
      closeLabel="Close language filter"
      onClose={onClose}
    >
      <TextInput
        style={form.input}
        accessibilityLabel="Search languages"
        placeholder="Search languages"
        placeholderTextColor={palette.faint}
        autoCorrect={false}
        value={query}
        onChangeText={setQuery}
      />
      <View>
        {matches.map((name) => (
          <Pressable
            key={name ?? "all languages"}
            accessibilityRole="button"
            accessibilityState={{ selected: name === language }}
            onPress={() => {
              onLanguage(name);
              onClose();
            }}
            style={({ pressed }) => [
              styles.language,
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.title, styles.rowInfo]}>
              {languageLabel(name)}
            </Text>
            {name === language ? (
              <Icon name="check" color={palette.violetText} size={20} />
            ) : null}
          </Pressable>
        ))}
        {!matches.length ? (
          <Text accessibilityLiveRegion="polite" style={styles.fact}>
            No matching languages.
          </Text>
        ) : null}
      </View>
    </ActivitySheet>
  );
}

type IsbnProps = {
  workId: string;
  workTitle: string;
  editions: BookEdition[];
  selectedId?: string;
  onChoose: (edition: BookEdition) => void;
  onClose: () => void;
};

export function IsbnSheet({
  workId,
  workTitle,
  editions,
  selectedId,
  onChoose,
  onClose,
}: IsbnProps) {
  const palette = usePalette();
  const form = useFormStyles();
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [match, setMatch] = useState<BookEdition>();
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  function edit(value: string) {
    request.current?.abort();
    request.current = null;
    setLoading(false);
    setMessage("");
    setMatch(undefined);
    setQuery(value);
  }

  async function find() {
    if (request.current) return;
    const isbn = normalizeIsbn(query);
    if (!isbn) {
      setMessage("Enter a 10- or 13-digit ISBN. An ISBN-10 can end in X.");
      return;
    }
    Keyboard.dismiss();
    setMessage("");
    const loaded = editions.find((item) => item.isbns.includes(isbn));
    if (loaded) {
      setMatch(loaded);
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    try {
      const result = await catalogAdapters.books.editionByIsbn(
        workId,
        isbn,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (result) setMatch(result);
      else setMessage("No edition of this book matches that ISBN.");
    } catch {
      if (!controller.signal.aborted)
        setMessage("Could not reach Open Library. Try again.");
    } finally {
      if (!controller.signal.aborted) {
        request.current = null;
        setLoading(false);
      }
    }
  }

  return (
    <ActivitySheet
      title="Find by ISBN"
      subtitle={workTitle}
      closeLabel="Close ISBN search"
      onClose={onClose}
    >
      <TextInput
        style={form.input}
        accessibilityLabel="ISBN"
        placeholder="ISBN-10 or ISBN-13"
        placeholderTextColor={palette.faint}
        autoCapitalize="characters"
        autoCorrect={false}
        returnKeyType="search"
        onSubmitEditing={find}
        value={query}
        onChangeText={edit}
      />
      {message ? (
        <Text accessibilityRole="alert" style={form.errorText}>
          {message}
        </Text>
      ) : null}
      {loading ? (
        <ActivityIndicator
          accessibilityLabel="Finding edition"
          color={palette.violetText}
        />
      ) : match ? (
        <EditionRow
          item={match}
          workTitle={workTitle}
          selected={selectedId === match.id}
          isbnMatch
          disabled={false}
          onPress={() => onChoose(match)}
        />
      ) : (
        <Action
          label="Find edition"
          primary
          onPress={find}
          disabled={!query.trim()}
        />
      )}
    </ActivitySheet>
  );
}
