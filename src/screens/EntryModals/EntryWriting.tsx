import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import {
  Action,
  ActivitySheet,
  useActivityWrite,
} from "../../components/ActivityControls";
import { Icon } from "../../components/Icon";
import { useDetailStyles } from "../../components/shared/entryDetails.styles";
import { useFormStyles } from "../../components/shared/form.styles";
import type { JournalEntry } from "../../model";
import { usePalette } from "../../themeContext";

export type WritingProps = {
  journal: JournalEntry[];
  journalDraft: string;
  setJournalDraft: (value: string) => void;
  onAddJournal: () => Promise<void>;
  onSaveNote: (note: string) => Promise<void>;
};

export function EntryWriting({
  note,
  journal,
  journalDraft,
  setJournalDraft,
  onAddJournal,
  onSaveNote,
}: WritingProps & { note: string }) {
  const styles = useDetailStyles();
  const palette = usePalette();
  const [editor, setEditor] = useState<"note" | "journal" | null>(null);
  const [noteDraft, setNoteDraft] = useState(note);
  const [expanded, setExpanded] = useState(false);
  const writingNote = editor === "note";
  const noteAction = note ? "Edit note" : "Add note";
  return (
    <>
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.heading} accessibilityRole="header">
            Your note
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={noteAction}
            onPress={() => {
              setNoteDraft(note);
              setEditor("note");
            }}
            style={({ pressed }) => [styles.action, pressed && styles.dim]}
          >
            <Icon
              name={note ? "pencil" : "plus"}
              size={16}
              color={palette.violetText}
            />
            <Text style={styles.actionText}>{note ? "Edit" : "Add note"}</Text>
          </Pressable>
        </View>
        {note ? (
          <Text style={styles.note} selectable>
            {note}
          </Text>
        ) : null}
      </View>
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.heading} accessibilityRole="header">
            Journal
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              journalDraft ? "Continue journal entry" : "Add journal entry"
            }
            onPress={() => setEditor("journal")}
            style={({ pressed }) => [styles.action, pressed && styles.dim]}
          >
            <Icon
              name={journalDraft ? "pencil" : "plus"}
              size={16}
              color={palette.violetText}
            />
            <Text style={styles.actionText}>
              {journalDraft ? "Continue draft" : "Add entry"}
            </Text>
          </Pressable>
        </View>
        {(expanded ? journal : journal.slice(0, 3)).map((item) => (
          <View key={item.id} style={styles.journalEntry}>
            <Text style={styles.journalDate}>
              {new Date(item.createdAt).toLocaleDateString(undefined, {
                year: "numeric",
                month: "short",
                day: "numeric",
              })}
            </Text>
            <Text style={styles.copy} selectable>
              {item.body}
            </Text>
          </View>
        ))}
        {journal.length > 3 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            onPress={() => setExpanded((value) => !value)}
            style={({ pressed }) => [styles.action, pressed && styles.dim]}
          >
            <Text style={styles.actionText}>
              {expanded
                ? "Show fewer entries"
                : `View all ${journal.length} entries`}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {editor ? (
        <WritingEditor
          title={writingNote ? noteAction : "Add journal entry"}
          label={writingNote ? "Your note" : "Journal entry"}
          value={writingNote ? noteDraft : journalDraft}
          onChange={writingNote ? setNoteDraft : setJournalDraft}
          unchanged={writingNote ? note : ""}
          onSave={
            writingNote ? () => onSaveNote(noteDraft.trim()) : onAddJournal
          }
          onClose={() => setEditor(null)}
        />
      ) : null}
    </>
  );
}

export function WritingEditor({
  title,
  label,
  value,
  unchanged,
  onChange,
  onSave,
  onClose,
}: {
  title: string;
  label: string;
  value: string;
  unchanged: string;
  onChange: (value: string) => void;
  onSave: () => Promise<void>;
  onClose: () => void;
}) {
  const styles = useDetailStyles();
  const form = useFormStyles();
  const palette = usePalette();
  const { run, busy, error } = useActivityWrite();
  return (
    <ActivitySheet
      title={title}
      closeLabel={`Close ${label.toLowerCase()} editor`}
      busy={busy}
      onClose={onClose}
      footer={
        <View style={styles.footer}>
          <Action
            primary
            label={busy ? "Saving…" : "Save"}
            disabled={busy || value.trim() === unchanged}
            onPress={() =>
              void run(async () => {
                await onSave();
                onClose();
              })
            }
          />
        </View>
      }
    >
      <TextInput
        autoFocus
        multiline
        textAlignVertical="top"
        editable={!busy}
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        placeholder={label}
        placeholderTextColor={palette.faint}
        style={[form.input, form.multiline, styles.writingInput]}
      />
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
    </ActivitySheet>
  );
}
