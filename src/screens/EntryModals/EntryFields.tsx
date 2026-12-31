import { useState } from "react";
import {
  Keyboard,
  Pressable,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { ActivitySheet } from "../../components/ActivityControls";
import { BookEditionControl } from "../../components/BookEditionControl";
import { Icon, MEDIA_TYPE_ICONS } from "../../components/Icon";
import { Cover, FormField } from "../../components/MediaUI";
import { useDetailStyles } from "../../components/shared/entryDetails.styles";
import { useFormStyles } from "../../components/shared/form.styles";
import { useMediaStyles } from "../../components/shared/mediaPresentation.styles";
import {
  CREATOR_ROLE,
  DURATION_LABEL,
  type EntryDraft,
  editionEntryFields,
  MEDIA_TYPES,
  type MediaStatus,
  type MediaType,
  openLibraryWorkId,
  originalBookTitle,
  STATUSES,
} from "../../model";
import { usePalette } from "../../themeContext";
import { useStyles } from "./styles";

type FieldsProps = {
  draft: EntryDraft;
  setValue: <K extends keyof EntryDraft>(key: K, value: EntryDraft[K]) => void;
};

function isStatus(value: MediaType | MediaStatus): value is MediaStatus {
  return STATUSES.some((status) => status === value);
}

function FormChoice<T extends MediaType | MediaStatus>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (value: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const palette = usePalette();
  const detail = useDetailStyles();
  const media = useMediaStyles();
  const styles = useStyles();
  const symbol = (item: MediaType | MediaStatus) =>
    isStatus(item) ? (
      <View
        style={[media.statusDot, { backgroundColor: palette.statuses[item] }]}
      />
    ) : (
      <Icon name={MEDIA_TYPE_ICONS[item]} size={18} color={palette.muted} />
    );
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value}`}
        accessibilityState={{ expanded: open }}
        onPress={() => {
          Keyboard.dismiss();
          setOpen(true);
        }}
        style={({ pressed }) => [
          media.statusSelector,
          styles.pill,
          pressed && detail.dim,
        ]}
      >
        {symbol(value)}
        <Text style={styles.choiceText}>{value}</Text>
        <Icon name="chevronDown" size={16} color={palette.muted} />
      </Pressable>
      {open ? (
        <ActivitySheet
          title={label}
          closeLabel={`Close ${label.toLowerCase()} options`}
          onClose={() => setOpen(false)}
        >
          <View>
            {options.map((item) => (
              <Pressable
                key={item}
                accessibilityRole="radio"
                accessibilityLabel={item}
                accessibilityState={{ checked: item === value }}
                onPress={() => {
                  setOpen(false);
                  if (item !== value) onChange(item);
                }}
                style={({ pressed }) => [
                  detail.option,
                  item === value && detail.selected,
                  pressed && detail.dim,
                ]}
              >
                {symbol(item)}
                <Text style={detail.optionText}>{item}</Text>
                {item === value ? (
                  <Icon name="check" size={20} color={palette.violetText} />
                ) : null}
              </Pressable>
            ))}
          </View>
        </ActivitySheet>
      ) : null}
    </>
  );
}

function AlternateTitles({ draft, setValue }: FieldsProps) {
  const styles = useStyles();
  const detail = useDetailStyles();
  const palette = usePalette();
  const form = useFormStyles();
  // Keep a trailing comma while typing; the draft only stores non-empty titles.
  const [input, setInput] = useState<string | null>(null);
  const titles = draft.alternateTitles.join(", ");
  return (
    <View style={styles.aliases}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: input !== null }}
        onPress={() => setInput(input === null ? titles : null)}
        style={({ pressed }) => [styles.toggle, pressed && detail.dim]}
      >
        <Icon
          name={titles ? "globe" : "plus"}
          size={18}
          color={titles ? palette.muted : palette.violetText}
        />
        {titles || input !== null ? (
          <View style={styles.copy}>
            <Text style={styles.caption}>Alternate titles</Text>
            {input === null ? (
              <Text style={styles.value} numberOfLines={2}>
                {titles}
              </Text>
            ) : null}
          </View>
        ) : (
          <Text style={detail.actionText}>Add alternate titles</Text>
        )}
        {titles || input !== null ? (
          <Icon
            name={input === null ? "pencil" : "chevronUp"}
            size={17}
            color={palette.violetText}
          />
        ) : null}
      </Pressable>
      {input !== null ? (
        <TextInput
          accessibilityLabel="Alternate titles"
          style={form.input}
          placeholder="Comma-separated"
          placeholderTextColor={palette.faint}
          value={input}
          onChangeText={(value) => {
            setInput(value);
            setValue(
              "alternateTitles",
              value
                .split(",")
                .map((item) => item.trim())
                .filter(Boolean),
            );
          }}
        />
      ) : null}
    </View>
  );
}

export function EntryFields({
  draft,
  setValue,
  onChangeType,
  onLookup,
  formError,
}: FieldsProps & {
  onChangeType: (type: MediaType) => void;
  onLookup: () => void;
  formError: string;
}) {
  const styles = useStyles();
  const form = useFormStyles();
  const detail = useDetailStyles();
  const palette = usePalette();
  const [coverOpen, setCoverOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const { width, fontScale = 1 } = useWindowDimensions();
  const stacked = width / fontScale < 315;
  const imported = !draft.id && !!draft.sourceUrl;
  const bookWorkId = openLibraryWorkId(draft);
  const duration = DURATION_LABEL[draft.type];
  const typeChoice = (
    <FormChoice
      label="Media type"
      value={draft.type}
      options={MEDIA_TYPES}
      onChange={onChangeType}
    />
  );
  const showCover = coverOpen || formError.startsWith("Cover URL");
  return (
    <>
      {!draft.id && !imported ? (
        <Pressable
          onPress={onLookup}
          style={({ pressed }) => [
            styles.lookupEntryButton,
            pressed && detail.dim,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Find a title with catalog lookup"
        >
          <Icon name="search" size={19} color={palette.violetText} />
          <Text style={[styles.value, styles.lookupEntryTitle]}>
            Lookup &amp; import
          </Text>
          <Icon name="chevronRight" size={18} color={palette.violetText} />
        </Pressable>
      ) : null}
      <View style={styles.choiceRow}>
        {imported ? (
          <>
            {typeChoice}
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [detail.action, pressed && detail.dim]}
              onPress={onLookup}
            >
              <Icon name="search" size={17} color={palette.violetText} />
              <Text style={detail.actionText}>Look up again</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={styles.rowLabel}>Media type</Text>
            {typeChoice}
          </>
        )}
      </View>
      {draft.id ? (
        <Text style={form.helperText}>
          Changing media type removes incompatible list memberships when you
          save. Your title, note, and journal stay in the library.
        </Text>
      ) : null}
      <View style={[styles.identity, stacked && styles.stack]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={draft.coverUri ? "Edit cover" : "Add cover"}
          accessibilityState={{ expanded: showCover }}
          onPress={() => setCoverOpen(!showCover)}
          style={({ pressed }) => [
            styles.poster,
            !draft.coverUri && styles.placeholder,
            pressed && detail.dim,
          ]}
        >
          {draft.coverUri ? (
            <>
              <Cover
                uri={draft.coverUri.trim()}
                type={draft.type}
                title={draft.title}
              />
              <View style={styles.editCover}>
                <Icon name="pencil" size={16} color={palette.onViolet} />
              </View>
            </>
          ) : (
            <>
              <Icon name="image" size={26} color={palette.violetText} />
              <Text style={styles.caption}>Add cover</Text>
            </>
          )}
        </Pressable>
        <View style={!stacked && detail.fill}>
          <FormField
            label="Title"
            value={draft.title}
            onChangeText={(value) => setValue("title", value)}
            placeholder="What is it called?"
          />
          <FormField
            label={CREATOR_ROLE[draft.type]}
            value={draft.creator}
            onChangeText={(value) => setValue("creator", value)}
            placeholder="Creator name"
          />
        </View>
      </View>
      {showCover ? (
        <FormField
          label="Cover image URL"
          value={draft.coverUri}
          onChangeText={(value) => {
            setCoverOpen(true);
            setValue("coverUri", value);
          }}
          placeholder="https://…"
          autoCapitalize="none"
        />
      ) : null}
      <AlternateTitles
        key={`${draft.sourceUrl}:${draft.bookEdition?.id ?? ""}`}
        draft={draft}
        setValue={setValue}
      />
      <View style={[styles.totals, stacked && styles.stack]}>
        <View style={!stacked && detail.fill}>
          <FormField
            label={bookWorkId ? "First published" : "Year of release"}
            value={draft.releaseYear === null ? "" : String(draft.releaseYear)}
            onChangeText={(value) => {
              if (/^\d*$/.test(value))
                setValue("releaseYear", value ? Number(value) : null);
            }}
            placeholder="e.g. 2024"
            keyboardType="number-pad"
          />
        </View>
        {duration ? (
          <View style={!stacked && detail.fill}>
            <FormField
              label={duration}
              value={draft.duration === null ? "" : String(draft.duration)}
              onChangeText={(value) => {
                if (/^\d{0,9}$/.test(value))
                  setValue("duration", value ? Number(value) : null);
              }}
              placeholder="Total"
              keyboardType="number-pad"
            />
          </View>
        ) : null}
      </View>
      {bookWorkId ? (
        <BookEditionControl
          inline
          key={bookWorkId}
          workId={bookWorkId}
          workTitle={draft.title}
          edition={draft.bookEdition}
          onChange={(edition) => {
            if (edition) {
              const original =
                !draft.bookEdition &&
                originalBookTitle({
                  title: draft.title,
                  bookEdition: edition,
                });
              if (
                original &&
                !draft.alternateTitles.some(
                  (title) =>
                    title.trim().toLowerCase() === original.toLowerCase(),
                )
              )
                setValue("alternateTitles", [
                  ...draft.alternateTitles,
                  original,
                ]);
              const fields = editionEntryFields(draft, edition);
              setValue("title", fields.title);
              setValue("summary", fields.summary);
              setValue("coverUri", fields.coverUri);
            }
            setValue("bookEdition", edition);
          }}
        />
      ) : null}
      <View style={styles.summary}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: summaryOpen }}
          onPress={() => setSummaryOpen(!summaryOpen)}
          style={({ pressed }) => [styles.toggle, pressed && detail.dim]}
        >
          <Icon name="list" size={19} color={palette.violetText} />
          <View style={styles.copy}>
            <Text style={styles.rowLabel}>Summary</Text>
            {!summaryOpen && draft.summary ? (
              <Text numberOfLines={1} style={styles.caption}>
                {draft.summary}
              </Text>
            ) : null}
          </View>
          <Icon
            name={
              summaryOpen ? "chevronUp" : draft.summary ? "chevronDown" : "plus"
            }
            size={18}
            color={palette.muted}
          />
        </Pressable>
        {summaryOpen ? (
          <TextInput
            accessibilityLabel="Summary"
            value={draft.summary}
            onChangeText={(value) => setValue("summary", value)}
            placeholder="A short description"
            placeholderTextColor={palette.faint}
            style={[form.input, form.multiline]}
            multiline
            textAlignVertical="top"
          />
        ) : null}
      </View>
      <Text
        accessibilityRole="header"
        style={[detail.heading, styles.sectionLabel]}
      >
        My library
      </Text>
      <View style={styles.choiceRow}>
        <Text style={styles.rowLabel}>Status</Text>
        <FormChoice
          label="Status"
          value={draft.status}
          options={STATUSES}
          onChange={(status) => setValue("status", status)}
        />
      </View>
    </>
  );
}
