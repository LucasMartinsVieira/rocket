import { useEffect, useState } from "react";
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { CatalogResult, CreatorCredit } from "../../catalog";
import {
  Action,
  ActivitySheet,
  DateField,
  useActivityWrite,
} from "../../components/ActivityControls";
import {
  ActivityHistory,
  DraftActivityHistory,
  type HistoryProps,
} from "../../components/ActivityHistory";
import { BookEditionInfo } from "../../components/BookEditionControl";
import { DeleteConfirmationDialog } from "../../components/DeleteConfirmationDialog";
import { Icon } from "../../components/Icon";
import { FormField } from "../../components/MediaUI";
import { type PlanChanges, PlanEditor } from "../../components/PlanEditor";
import { RatingStars } from "../../components/RatingStars";
import { RelatedTitles } from "../../components/RelatedTitles";
import { useActionStyles } from "../../components/shared/actions.styles";
import { useDetailStyles } from "../../components/shared/entryDetails.styles";
import { useFormStyles } from "../../components/shared/form.styles";
import { useLayoutStyles } from "../../components/shared/layout.styles";
import {
  type CalendarPlan,
  CREATOR_ROLE,
  type CustomList,
  type EntryDraft,
  editionEntryFields,
  formatCalendarDate,
  hasUpcomingReminder,
  type JournalEntry,
  type MediaEntry,
  type MediaStatus,
  originalBookTitle,
  planPreview,
  todayCalendarDate,
} from "../../model";
import { usePalette } from "../../themeContext";
import { LookupImportScreen } from "../LookupImportScreen";
import { EntryFields } from "./EntryFields";
import { EntryOverview, EntrySummary } from "./EntryOverview";
import { EntryWriting, type WritingProps } from "./EntryWriting";
import { useStyles } from "./styles";

export function EntryDetails({
  activities,
  onActivity,
  onHistoryEditing,
  detailEntry,
  backLabel = "Back to library",
  onClose,
  onEdit,
  journal,
  journalDraft,
  setJournalDraft,
  statusBusy = false,
  onChangeStatus,
  onChangeRating,
  lists,
  onToggleList,
  onOpenLists,
  onAddJournal,
  onSaveNote,
  plans,
  onPlanningChange,
  onSavePlan,
  onRemovePlans,
  onRemove,
  onCreator,
  onRelated,
}: PlanChanges &
  WritingProps &
  HistoryProps & {
    plans: CalendarPlan[];
    detailEntry: MediaEntry;
    backLabel?: string;
    onClose: () => void;
    onEdit: (entry: MediaEntry) => void;
    statusBusy?: boolean;
    onChangeStatus: (status: MediaStatus) => void;
    onChangeRating: (rating: number | null) => Promise<void>;
    lists: CustomList[];
    onToggleList: (listId: string, included: boolean) => Promise<void>;
    onOpenLists: () => void;
    onRemove: () => Promise<void>;
    onCreator: (credit: CreatorCredit) => void;
    onRelated: (result: CatalogResult) => void;
  }) {
  const palette = usePalette();
  const layoutStyles = useLayoutStyles();
  const styles = useDetailStyles();
  const [managingLists, setManagingLists] = useState(false);
  const membership = useActivityWrite();
  const [allPlans, setAllPlans] = useState(false);
  const visiblePlans = allPlans
    ? plans
    : planPreview(plans, todayCalendarDate());
  const [editingPlan, setEditingPlan] = useState<CalendarPlan | "new" | null>(
    null,
  );
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const compatibleLists = lists.filter(
    (list) => list.type === detailEntry.type,
  );
  const memberships = compatibleLists.filter((list) =>
    detailEntry.listIds.includes(list.id),
  );
  return (
    <View style={layoutStyles.screen}>
      <View style={styles.toolbar}>
        <Pressable
          style={({ pressed }) => [styles.action, pressed && styles.dim]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={backLabel}
        >
          <Icon name="arrowLeft" size={22} color={palette.ink} />
          <Text style={styles.toolbarText}>Back</Text>
        </Pressable>
        <View style={styles.fill} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Manage list memberships, in ${memberships.length} ${memberships.length === 1 ? "list" : "lists"}`}
          accessibilityState={{ expanded: managingLists }}
          onPress={() => setManagingLists(true)}
          style={({ pressed }) => [styles.action, pressed && styles.dim]}
        >
          <Icon name="bookmark" size={18} color={palette.ink} />
          <Text style={styles.toolbarText}>Lists</Text>
        </Pressable>
        <Pressable
          onPress={() => onEdit(detailEntry)}
          style={({ pressed }) => [
            styles.action,
            (pressed || statusBusy) && styles.dim,
          ]}
          disabled={statusBusy}
          accessibilityRole="button"
          accessibilityLabel="Edit title"
          accessibilityState={{ disabled: statusBusy }}
        >
          <Icon name="pencil" size={16} color={palette.violetText} />
          <Text style={styles.actionText}>Edit</Text>
        </Pressable>
      </View>
      <ScrollView
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        <EntryOverview
          entry={detailEntry}
          statusBusy={statusBusy}
          onChangeStatus={onChangeStatus}
          onChangeRating={onChangeRating}
          onCreator={onCreator}
        />
        {memberships.length ? (
          <View style={styles.memberships}>
            {memberships.slice(0, 2).map((list) => (
              <Pressable
                key={list.id}
                accessibilityRole="button"
                accessibilityLabel={`In ${list.name}, manage list memberships`}
                style={({ pressed }) => [styles.badge, pressed && styles.dim]}
                onPress={() => setManagingLists(true)}
              >
                <Icon
                  name={list.icon}
                  size={16}
                  color={palette.listAccents[list.accent]}
                />
                <Text style={styles.metadata}>{list.name}</Text>
              </Pressable>
            ))}
            {memberships.length > 2 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Manage all ${memberships.length} lists`}
                style={({ pressed }) => [styles.action, pressed && styles.dim]}
                onPress={() => setManagingLists(true)}
              >
                <Text style={styles.actionText}>
                  +{memberships.length - 2} more
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {detailEntry.bookEdition ? (
          <View style={styles.section}>
            <Text style={styles.heading} accessibilityRole="header">
              Edition
            </Text>
            <BookEditionInfo edition={detailEntry.bookEdition} />
          </View>
        ) : null}
        {detailEntry.summary ? (
          <EntrySummary summary={detailEntry.summary} />
        ) : null}
        <RelatedTitles title={detailEntry} onOpen={onRelated} />
        <EntryWriting
          note={detailEntry.note}
          onSaveNote={onSaveNote}
          journal={journal}
          journalDraft={journalDraft}
          setJournalDraft={setJournalDraft}
          onAddJournal={onAddJournal}
        />
        <ActivityHistory
          entry={detailEntry}
          activities={activities}
          onActivity={onActivity}
          onHistoryEditing={onHistoryEditing}
        />
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.heading} accessibilityRole="header">
              Calendar plans
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setEditingPlan("new")}
              style={({ pressed }) => [styles.action, pressed && styles.dim]}
            >
              <Icon name="plus" size={16} color={palette.violetText} />
              <Text style={styles.actionText}>Add plan</Text>
            </Pressable>
          </View>
          {visiblePlans.map((plan) => (
            <Pressable
              key={plan.id}
              accessibilityRole="button"
              accessibilityHint="Edits this plan"
              onPress={() => setEditingPlan(plan)}
              style={({ pressed }) => [styles.planRow, pressed && styles.dim]}
            >
              <Icon name="calendar" size={18} color={palette.muted} />
              <View style={layoutStyles.fill}>
                <Text style={styles.copy}>
                  {formatCalendarDate(plan.day)} · {plan.time ?? "Anytime"}
                  {hasUpcomingReminder(plan) ? " · Reminder on" : ""}
                </Text>
                {plan.label ? (
                  <Text style={styles.metadata}>{plan.label}</Text>
                ) : null}
              </View>
              <Icon name="pencil" size={18} color={palette.muted} />
            </Pressable>
          ))}
          {plans.length > 3 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: allPlans }}
              style={({ pressed }) => [styles.action, pressed && styles.dim]}
              onPress={() => setAllPlans((expanded) => !expanded)}
            >
              <Text style={styles.actionText}>
                {allPlans
                  ? "Show fewer plans"
                  : `View all ${plans.length} plans`}
              </Text>
            </Pressable>
          ) : null}
        </View>
        <Pressable
          style={({ pressed }) => [styles.remove, pressed && styles.dim]}
          onPress={() => setConfirmingDelete(true)}
          accessibilityRole="button"
        >
          <Icon name="trash" size={18} color={palette.red} />
          <Text style={styles.removeText}>Remove title</Text>
        </Pressable>
      </ScrollView>
      {managingLists ? (
        <ActivitySheet
          title="Manage lists"
          closeLabel="Close list memberships"
          onClose={() => setManagingLists(false)}
          busy={membership.busy}
        >
          {compatibleLists.length ? (
            <View>
              {compatibleLists.map((list) => {
                const included = detailEntry.listIds.includes(list.id);
                return (
                  <Pressable
                    key={list.id}
                    disabled={membership.busy}
                    onPress={() =>
                      void membership.run(() =>
                        onToggleList(list.id, !included),
                      )
                    }
                    style={({ pressed }) => [
                      styles.option,
                      included && styles.selected,
                      pressed && styles.dim,
                    ]}
                    accessibilityRole="checkbox"
                    accessibilityLabel={list.name}
                    accessibilityState={{
                      checked: included,
                      disabled: membership.busy,
                    }}
                  >
                    <Icon
                      name={list.icon}
                      size={18}
                      color={palette.listAccents[list.accent]}
                    />
                    <Text style={styles.optionText}>{list.name}</Text>
                    <Icon
                      name={included ? "check" : "plus"}
                      size={20}
                      color={included ? palette.violetText : palette.muted}
                    />
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <>
              <Text style={styles.copy}>
                Create a {detailEntry.type} list to group this title with
                others.
              </Text>
              <Action label="Open Lists" primary onPress={onOpenLists} />
            </>
          )}
          {membership.error ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {membership.error}
            </Text>
          ) : null}
        </ActivitySheet>
      ) : null}
      {editingPlan ? (
        <PlanEditor
          onPlanningChange={onPlanningChange}
          title={detailEntry.title}
          mediaId={detailEntry.id}
          plan={editingPlan === "new" ? undefined : editingPlan}
          plans={plans}
          onClose={() => setEditingPlan(null)}
          onSavePlan={onSavePlan}
          onRemovePlans={onRemovePlans}
        />
      ) : null}
      <DeleteConfirmationDialog
        visible={confirmingDelete}
        target={{ kind: "entry", entry: detailEntry }}
        onCancel={() => setConfirmingDelete(false)}
        onConfirm={onRemove}
      />
    </View>
  );
}

export function EntryFormModal({
  visible,
  saving = false,
  saveDisabled = false,
  entries,
  onRelated,
  onClose,
  onSave,
  onDelete,
  draft,
  setValue,
  onChangeType,
  journal,
  journalDraft,
  setJournalDraft,
  formError,
}: {
  visible: boolean;
  saving?: boolean;
  saveDisabled?: boolean;
  entries: MediaEntry[];
  onRelated: (
    result: CatalogResult,
    onImport: (result: CatalogResult) => void,
  ) => void;
  onClose: () => void;
  onSave: () => void;
  onDelete: () => Promise<void>;
  draft: EntryDraft;
  setValue: <K extends keyof EntryDraft>(key: K, value: EntryDraft[K]) => void;
  onChangeType: (type: EntryDraft["type"]) => void;
  journal: JournalEntry[];
  journalDraft: string;
  setJournalDraft: (value: string) => void;
  formError: string;
}) {
  const palette = usePalette();
  const layoutStyles = useLayoutStyles();
  const actionStyles = useActionStyles();
  const styles = useStyles();
  const formStyles = useFormStyles();
  const detail = useDetailStyles();
  const [lookupVisible, setLookupVisible] = useState(false);
  const disabled = saving || saveDisabled || !draft.title.trim();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  useEffect(() => {
    if (!visible) setConfirmingDelete(false);
  }, [visible]);
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={layoutStyles.screen} edges={["top", "bottom"]}>
        <KeyboardAvoidingView
          style={layoutStyles.fill}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <View style={[detail.toolbar, styles.header]}>
            <Pressable
              style={actionStyles.closeButton}
              onPress={onClose}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel="Close entry editor"
              accessibilityState={{ disabled: saving }}
            >
              <Icon name="x" size={18} color={palette.ink} />
            </Pressable>
            <Text style={styles.headerTitle} accessibilityRole="header">
              {draft.id ? "Title details" : "Add a title"}
            </Text>
            <Pressable
              onPress={() => {
                Keyboard.dismiss();
                onSave();
              }}
              style={({ pressed }) => [
                styles.saveAction,
                disabled && styles.saveDisabled,
                pressed && actionStyles.disabledButton,
              ]}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel="Save title"
              accessibilityState={{
                disabled,
                busy: saving,
              }}
            >
              <Text style={[styles.saveText, disabled && styles.caption]}>
                Save
              </Text>
            </Pressable>
          </View>
          {formError ? (
            <Text style={formStyles.errorText} accessibilityRole="alert">
              {formError}
            </Text>
          ) : null}
          <ScrollView
            contentContainerStyle={[detail.body, styles.form]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {visible ? (
              <EntryFields
                draft={draft}
                formError={formError}
                setValue={setValue}
                onChangeType={onChangeType}
                onLookup={() => {
                  Keyboard.dismiss();
                  setLookupVisible(true);
                }}
              />
            ) : null}
            {draft.id ? (
              <>
                <DateField
                  label="Start date"
                  icon="calendar"
                  optional
                  value={draft.startDate}
                  onChange={(date) => setValue("startDate", date)}
                  onClear={() => setValue("startDate", null)}
                />
                <DateField
                  label={
                    draft.status === "Completed" ? "Finish date" : "End date"
                  }
                  icon="calendarCheck"
                  optional
                  value={draft.endDate}
                  onChange={(date) => setValue("endDate", date)}
                  onClear={() => setValue("endDate", null)}
                />
              </>
            ) : visible ? (
              <DraftActivityHistory draft={draft} setValue={setValue} />
            ) : null}
            <View style={[styles.choiceRow, styles.rating]}>
              <Text style={styles.rowLabel}>Your rating</Text>
              <RatingStars
                compact
                value={draft.rating}
                onChange={(rating) => setValue("rating", rating)}
              />
            </View>

            <FormField
              label="Your note"
              value={draft.note}
              onChangeText={(value) => setValue("note", value)}
              placeholder="A note that stays with this title"
              multiline
            />

            {draft.id ? (
              <>
                <Text style={[formStyles.fieldLabel, styles.sectionLabel]}>
                  Journal
                </Text>
                <Text style={formStyles.helperText}>
                  Dated thoughts stay separate from your note.
                </Text>
                <TextInput
                  value={journalDraft}
                  onChangeText={setJournalDraft}
                  placeholder="Write a thought…"
                  placeholderTextColor={palette.faint}
                  style={[
                    formStyles.input,
                    formStyles.multiline,
                    styles.journalInput,
                  ]}
                  multiline
                  textAlignVertical="top"
                />
                {journal.length ? (
                  journal.map((entry) => (
                    <View key={entry.id} style={styles.journalItem}>
                      <Text style={styles.journalDate}>
                        {new Date(entry.createdAt).toLocaleDateString(
                          undefined,
                          { year: "numeric", month: "short", day: "numeric" },
                        )}
                      </Text>
                      <Text style={styles.journalBody}>{entry.body}</Text>
                    </View>
                  ))
                ) : (
                  <Text style={formStyles.helperText}>
                    Your journal is empty.
                  </Text>
                )}
              </>
            ) : (
              <Text style={[formStyles.helperText, styles.journalHint]}>
                Save the title to start its journal.
              </Text>
            )}

            {draft.id ? (
              <Pressable
                style={styles.removeButton}
                onPress={() => setConfirmingDelete(true)}
                accessibilityRole="button"
              >
                <Text style={styles.removeButtonText}>Remove title</Text>
              </Pressable>
            ) : null}
          </ScrollView>
          <LookupImportScreen
            visible={lookupVisible}
            mediaType={draft.type}
            entries={entries}
            editingEntryId={draft.id}
            onRelated={onRelated}
            onClose={() => setLookupVisible(false)}
            onImport={(result) => {
              const original = originalBookTitle(result);
              const addOriginal =
                original &&
                !draft.alternateTitles.some(
                  (title) =>
                    title.trim().toLowerCase() === original.toLowerCase(),
                );
              const fill = () => {
                onChangeType(result.type);
                setValue("sourceUrl", result.sourceUrl);
                setValue("bookEdition", result.bookEdition);
                setValue(
                  "duration",
                  result.duration ??
                    (draft.type === result.type ? draft.duration : null),
                );
                setValue("creatorRole", CREATOR_ROLE[result.type]);
                const fields = editionEntryFields(
                  result.bookEdition
                    ? {
                        title: draft.title.trim() || result.title,
                        summary: draft.summary || result.summary,
                        coverUri: draft.coverUri || result.coverUri,
                      }
                    : result,
                  result.bookEdition,
                );
                setValue("title", fields.title);
                if (addOriginal) {
                  setValue("alternateTitles", [
                    ...draft.alternateTitles,
                    original,
                  ]);
                }
                if (result.creator) setValue("creator", result.creator);
                if (fields.summary) setValue("summary", fields.summary);
                if (fields.coverUri) setValue("coverUri", fields.coverUri);
                if (result.releaseYear !== null)
                  setValue("releaseYear", result.releaseYear);
                setLookupVisible(false);
              };
              if (
                draft.title ||
                draft.creator ||
                draft.summary ||
                draft.coverUri ||
                draft.releaseYear !== null ||
                draft.duration !== null
              ) {
                Alert.alert(
                  "Replace form metadata?",
                  `Import catalog metadata, including known duration, into this draft?${addOriginal ? ` “${original}” will be added to your alternate titles.` : ""} Your rating, status, activity history, note, existing alternate titles, and matching list memberships stay unchanged. Changing media type removes incompatible memberships when you save. Nothing is saved until you tap Save.`,
                  [
                    { text: "Cancel", style: "cancel" },
                    { text: "Fill form", onPress: fill },
                  ],
                );
              } else fill();
            }}
          />
        </KeyboardAvoidingView>
        <DeleteConfirmationDialog
          visible={confirmingDelete}
          target={{ kind: "entry", entry: draft }}
          onCancel={() => setConfirmingDelete(false)}
          onConfirm={onDelete}
        />
      </SafeAreaView>
    </Modal>
  );
}
