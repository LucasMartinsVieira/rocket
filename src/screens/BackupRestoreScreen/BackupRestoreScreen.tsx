import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  BackupFileError,
  type LibraryBackup,
  snapshotCounts,
} from "../../backup";
import {
  type BackupExport,
  canSaveBackup,
  pickBackupFile,
  prepareBackupFile,
  saveBackupFile,
  shareBackupFile,
} from "../../backupFiles";
import { ActivitySheet } from "../../components/ActivityControls";
import { Icon, type IconName } from "../../components/Icon";
import { Cover, isUsableImageUrl } from "../../components/MediaUI";
import { useDialogStyles } from "../../components/shared/dialog.styles";
import { useLayoutStyles } from "../../components/shared/layout.styles";
import type { MediaEntry } from "../../model";
import { backupRepository } from "../../repositories/backupRepository";
import { usePalette } from "../../themeContext";
import { useStyles } from "./styles";

type Selection = { name: string; backup: LibraryBackup };
type RestoreState =
  | { kind: "home" }
  | { kind: "preview" | "restoring" | "success"; file: Selection }
  | { kind: "failure"; title: string; message: string; retry?: Selection };
type Operation = "prepare" | "pick" | "save" | "share" | "restore";
type ExportFeedback = { message: string; tone: "success" | "error" | "info" };
type Counts = ReturnType<typeof snapshotCounts>;

const items = [
  { key: "titles", label: "Titles", icon: "library" },
  { key: "lists", label: "Custom lists", icon: "listChecks" },
  { key: "journals", label: "Journal entries", icon: "notebookPen" },
  { key: "ratings", label: "Rated titles", icon: "star" },
  { key: "plans", label: "Calendar plans", icon: "calendar" },
  { key: "activities", label: "Activity records", icon: "history" },
  { key: "goals", label: "Goals", icon: "trophy" },
] as const;

function Button({
  label,
  icon,
  tone = "outline",
  disabled = false,
  pendingLabel,
  onPress,
}: {
  label: string;
  icon?: IconName;
  tone?: "outline" | "primary" | "danger" | "quiet";
  disabled?: boolean;
  pendingLabel?: string;
  onPress: () => void;
}) {
  const palette = usePalette();
  const styles = useStyles();
  const reducedMotion = useReducedMotion();
  const tones = {
    outline: { style: styles.outlineButton, color: palette.ink },
    primary: { style: styles.primaryButton, color: palette.onAccent },
    danger: { style: styles.dangerButton, color: palette.onDanger },
    quiet: { style: styles.quietButton, color: palette.violetText },
  };
  const { style, color } = tones[tone];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={pendingLabel || label}
      accessibilityState={{ disabled, busy: !!pendingLabel }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        style,
        (pressed || (disabled && !pendingLabel)) && styles.dimmed,
      ]}
    >
      {pendingLabel ? (
        reducedMotion ? (
          <Icon name="clock" size={18} color={color} />
        ) : (
          <ActivityIndicator color={color} />
        )
      ) : icon ? (
        <Icon name={icon} size={18} color={color} />
      ) : null}
      <Text
        style={[styles.buttonLabel, { color }]}
        accessibilityLiveRegion={pendingLabel ? "polite" : undefined}
      >
        {pendingLabel || label}
      </Text>
    </Pressable>
  );
}

function Heading({
  title,
  icon,
  tone = "accent",
}: {
  title: string;
  icon: IconName;
  tone?: "accent" | "error" | "success";
}) {
  const palette = usePalette();
  const styles = useStyles();
  const colors = {
    accent: palette.violetText,
    error: palette.error,
    success: palette.backupSuccess,
  };
  return (
    <View style={styles.row}>
      <Icon name={icon} size={22} color={colors[tone]} />
      <Text accessibilityRole="header" style={[styles.heading, styles.fill]}>
        {title}
      </Text>
    </View>
  );
}

function FileCard({
  name,
  detail,
  validated,
}: {
  name: string;
  detail: string;
  validated?: boolean;
}) {
  const palette = usePalette();
  const styles = useStyles();
  return (
    <View style={styles.fileCard}>
      <View style={styles.fileIcon}>
        <Icon name="braces" size={24} color={palette.violetText} />
      </View>
      <View style={[styles.stack, styles.fill]}>
        {validated ? (
          <View style={styles.inline}>
            <Icon name="circleCheck" size={15} color={palette.backupSuccess} />
            <Text style={[styles.caption, styles.validated]}>
              Valid Rocket backup
            </Text>
          </View>
        ) : null}
        <Text style={styles.fileName} selectable>
          {name}
        </Text>
        <Text style={styles.caption}>{detail}</Text>
      </View>
    </View>
  );
}

function Contents({ counts, title }: { counts: Counts; title?: string }) {
  const palette = usePalette();
  const styles = useStyles();
  return (
    <View>
      {title ? (
        <Text accessibilityRole="header" style={styles.inventoryTitle}>
          {title}
        </Text>
      ) : null}
      {items.map(({ key, label, icon }) => {
        const count = counts[key].toLocaleString();
        return (
          <View
            key={key}
            accessible
            accessibilityLabel={`${label}: ${count}`}
            style={[styles.row, styles.inventoryRow]}
          >
            <Icon name={icon} size={17} color={palette.quiet} />
            <Text style={[styles.itemLabel, styles.fill]}>{label}</Text>
            <Text style={styles.itemCount}>{count}</Text>
          </View>
        );
      })}
    </View>
  );
}

const dateLabel = (date: string) =>
  new Date(date).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const quantity = (count: number, noun: string) =>
  `${count.toLocaleString()} ${noun}${count === 1 ? "" : "s"}`;
const libraryCount = (titles: number, lists: number, goals: number) =>
  [
    quantity(titles, "title"),
    quantity(lists, "list"),
    quantity(goals, "goal"),
  ].join(", ");

function libraryCovers(entries: MediaEntry[]) {
  const covers = [];
  for (const entry of entries) {
    if (!entry.coverUri || !isUsableImageUrl(entry.coverUri)) continue;
    covers.push(entry);
    if (covers.length === 5) break;
  }
  return covers;
}

export function BackupRestoreScreen({
  entries,
  listCount,
  goalCount = 0,
  onBack,
  backLabel = "Back to settings",
  onLibrary,
  onRestored,
}: {
  entries: MediaEntry[];
  listCount: number;
  goalCount?: number;
  onBack: () => void;
  backLabel?: string;
  onLibrary: () => void;
  onRestored: (backup: LibraryBackup) => void;
}) {
  const palette = usePalette();
  const layout = useLayoutStyles();
  const styles = useStyles();
  const dialog = useDialogStyles();
  const reducedMotion = useReducedMotion();
  const [state, setState] = useState<RestoreState>({ kind: "home" });
  const [snapshot, setSnapshot] = useState<BackupExport | null>(null);
  const [showContents, setShowContents] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState<Operation | null>(null);
  const [feedback, setFeedback] = useState<ExportFeedback | null>(null);
  const [exportError, setExportError] = useState("");
  const operation = useRef(false);
  const busy = pending !== null;
  const titleCount = entries.length;
  const occupied = titleCount > 0 || listCount > 0 || goalCount > 0;
  const covers = useMemo(() => libraryCovers(entries), [entries]);
  const compactPreview = covers.length <= 2;
  const available = Platform.OS === "android" || Platform.OS === "ios";
  const selected = "file" in state ? state.file : null;
  const counts = useMemo(
    () => selected && snapshotCounts(selected.backup),
    [selected],
  );
  const exportCounts = useMemo(
    () => snapshot && snapshotCounts(snapshot.backup),
    [snapshot],
  );
  const currentSummary = libraryCount(titleCount, listCount, goalCount);
  const exportSummary = exportCounts
    ? libraryCount(exportCounts.titles, exportCounts.lists, exportCounts.goals)
    : "";

  const back = () => {
    if (operation.current) return;
    if (confirm) setConfirm(false);
    else if (snapshot) setSnapshot(null);
    else if (state.kind === "home") onBack();
    else {
      setFeedback(null);
      setState({ kind: "home" });
    }
  };
  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        back();
        return true;
      },
    );
    return () => subscription.remove();
  });

  async function run(kind: Operation, task: () => Promise<void>) {
    if (operation.current) return;
    operation.current = true;
    setPending(kind);
    try {
      await task();
    } finally {
      operation.current = false;
      setPending(null);
    }
  }

  const startExport = () =>
    void run("prepare", async () => {
      setFeedback(null);
      setExportError("");
      setShowContents(false);
      try {
        setSnapshot(prepareBackupFile(await backupRepository.exportSnapshot()));
      } catch (error) {
        setFeedback({
          tone: "error",
          message:
            error instanceof BackupFileError && error.kind === "size"
              ? "This library exceeds the 16 MiB backup limit."
              : "Couldn’t prepare the backup. Try exporting again.",
        });
      }
    });

  const exportFile = (destination: "save" | "share") => {
    if (!snapshot) return;
    void run(destination, async () => {
      setExportError("");
      try {
        if (destination === "save") {
          if (!(await saveBackupFile(snapshot))) return;
          setFeedback({
            tone: "success",
            message: "Backup saved to your selected folder.",
          });
        } else {
          await shareBackupFile(snapshot);
          setFeedback({
            tone: "info",
            message:
              "If you saved or shared the file, keep a copy somewhere private.",
          });
        }
        setSnapshot(null);
      } catch {
        setExportError(
          destination === "save"
            ? "Couldn’t save the file. Try another folder."
            : canSaveBackup
              ? "Couldn’t share the file. Try saving it to a folder instead."
              : "Couldn’t open the share sheet. Try sharing again.",
        );
      }
    });
  };

  const selectFile = () =>
    void run("pick", async () => {
      try {
        const selected = await pickBackupFile();
        if (!selected) return;
        setFeedback(null);
        setState({ kind: "preview", file: selected });
      } catch (error) {
        setFeedback(null);
        setState({
          kind: "failure",
          title:
            error instanceof BackupFileError && error.kind === "version"
              ? "Unsupported backup version"
              : "Can’t open this backup",
          message:
            error instanceof BackupFileError
              ? error.message
              : "Rocket couldn’t read the selected file. Try a local copy or choose another backup.",
        });
      }
    });

  const restore = (selected: Selection) =>
    void run("restore", async () => {
      setConfirm(false);
      setFeedback(null);
      setState({ kind: "restoring", file: selected });
      try {
        await backupRepository.replaceLibrary(selected.backup);
      } catch {
        setState({
          kind: "failure",
          title: "Restore failed",
          message:
            "Rocket couldn’t write the backup to this device. Check available storage and try again.",
          retry: selected,
        });
        return;
      }
      onRestored(selected.backup);
      setState({ kind: "success", file: selected });
    });

  const exportFeedback = feedback ? (
    <Text
      accessibilityRole={feedback.tone === "error" ? "alert" : undefined}
      accessibilityLiveRegion="polite"
      style={[
        styles.caption,
        feedback.tone === "error" && styles.error,
        feedback.tone === "success" && styles.validated,
      ]}
    >
      {feedback.message}
    </Text>
  ) : null;
  const pickLabel = pending === "pick" ? "Checking backup file…" : undefined;
  const prepareLabel = pending === "prepare" ? "Preparing backup…" : undefined;
  const exportAction = (
    <Button
      label="Export backup file"
      icon="download"
      tone={occupied ? "primary" : "outline"}
      disabled={!available || busy}
      pendingLabel={prepareLabel}
      onPress={startExport}
    />
  );
  const chooseAnother = (
    <Button
      label="Choose another file"
      icon="folderOpen"
      tone={state.kind === "preview" ? "quiet" : "outline"}
      disabled={busy}
      pendingLabel={pickLabel}
      onPress={selectFile}
    />
  );
  const privacy = (
    <View style={styles.privacy}>
      <Icon
        name="lockOpen"
        size={18}
        color={palette.secondary}
        accessible={false}
      />
      <Text style={[styles.caption, styles.fill]}>
        Backups are unencrypted. Anyone with the file can read your notes and
        journal entries.
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={layout.screen}>
      <View style={styles.bar}>
        <View style={[styles.frame, styles.barContent]}>
          <Pressable
            onPress={back}
            disabled={busy}
            style={({ pressed }) => [
              styles.iconButton,
              (pressed || busy) && styles.dimmed,
            ]}
            accessibilityRole="button"
            accessibilityLabel={
              state.kind === "home" ? backLabel : "Back to Backup & Restore"
            }
            accessibilityState={{ disabled: busy }}
          >
            <Icon name="chevronLeft" size={24} color={palette.ink} />
          </Pressable>
          {/* <Text accessibilityRole="header" style={styles.screenTitle}> */}
          <Text accessibilityRole="header" style={styles.screenTitle}>
            {state.kind === "home" ? "Backup & Restore" : "Restore backup"}
          </Text>
        </View>
      </View>
      <ScrollView
        key={state.kind}
        style={layout.fill}
        contentContainerStyle={[styles.frame, styles.body]}
      >
        {state.kind === "home" ? (
          <>
            <View style={styles.libraryCard}>
              <View style={compactPreview ? styles.row : styles.shelf}>
                {covers.length ? (
                  <View
                    style={styles.covers}
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                  >
                    {covers.map((entry) => (
                      <View
                        key={entry.id}
                        style={[
                          styles.poster,
                          compactPreview ? styles.miniPoster : styles.fill,
                        ]}
                      >
                        <Cover
                          uri={entry.coverUri}
                          type={entry.type}
                          title={entry.title}
                          thumbnail
                        />
                      </View>
                    ))}
                  </View>
                ) : (
                  <View style={styles.actionIcon}>
                    <Icon name="library" size={22} color={palette.violetText} />
                  </View>
                )}
                <View style={[styles.stack, compactPreview && styles.fill]}>
                  <Text accessibilityRole="header" style={styles.heading}>
                    {occupied ? "Your library" : "Your library is empty"}
                  </Text>
                  <Text style={styles.copy}>
                    {occupied
                      ? currentSummary
                      : "Choose a Rocket JSON file to preview your backup before restoring it."}
                  </Text>
                </View>
              </View>
              {occupied ? (
                exportAction
              ) : (
                <Button
                  label="Select backup file…"
                  icon="folderOpen"
                  tone="primary"
                  disabled={!available || busy}
                  pendingLabel={pickLabel}
                  onPress={selectFile}
                />
              )}
              {occupied ? exportFeedback : null}
            </View>
            {occupied ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={pickLabel || "Restore from file"}
                accessibilityHint="Select a Rocket JSON file to preview before replacing your library."
                accessibilityState={{
                  disabled: !available || busy,
                  busy: !!pickLabel,
                }}
                disabled={!available || busy}
                onPress={selectFile}
                style={({ pressed }) => [
                  styles.row,
                  styles.restoreRow,
                  (pressed || !available || (busy && !pickLabel)) &&
                    styles.dimmed,
                ]}
              >
                <View style={styles.actionIcon}>
                  <Icon
                    name="archiveRestore"
                    size={22}
                    color={palette.violetText}
                  />
                </View>
                <View style={[styles.fill, styles.stack]}>
                  <Text
                    style={styles.rowTitle}
                    accessibilityLiveRegion="polite"
                  >
                    {pickLabel || "Restore from file"}
                  </Text>
                  <Text style={styles.caption}>
                    Preview a Rocket JSON file before replacing your library.
                  </Text>
                </View>
                {pickLabel && !reducedMotion ? (
                  <ActivityIndicator color={palette.violetText} />
                ) : (
                  <Icon
                    name={pickLabel ? "clock" : "chevronRight"}
                    size={20}
                    color={palette.quiet}
                  />
                )}
              </Pressable>
            ) : (
              <View style={styles.section}>
                {exportAction}
                {exportFeedback}
              </View>
            )}
            {!available ? (
              <Text style={styles.caption}>
                Open Rocket on Android or iOS to export or restore a backup.
              </Text>
            ) : null}
            {privacy}
          </>
        ) : null}
        {state.kind === "preview" && counts ? (
          <>
            <View style={styles.section}>
              <FileCard
                name={state.file.name}
                detail={`Exported ${dateLabel(state.file.backup.exportedAt)}`}
                validated
              />
              {chooseAnother}
            </View>
            {occupied ? (
              <View style={styles.recoveryCard}>
                <View style={styles.inline}>
                  <Icon
                    name="triangleAlert"
                    size={18}
                    color={palette.secondary}
                  />
                  <Text style={[styles.rowTitle, styles.fill]}>
                    Restoring replaces your library
                  </Text>
                </View>
                <Text style={styles.copy}>
                  On this device: {currentSummary}
                </Text>
                <Button
                  label="Back up current library first"
                  icon="download"
                  tone="quiet"
                  disabled={busy}
                  pendingLabel={prepareLabel}
                  onPress={startExport}
                />
                {exportFeedback}
              </View>
            ) : null}
            <Contents title="In this backup" counts={counts} />
          </>
        ) : null}
        {state.kind === "restoring" ? (
          <View style={styles.section} accessibilityLiveRegion="polite">
            <View style={styles.row}>
              {reducedMotion ? (
                <Icon name="clock" size={22} color={palette.violetText} />
              ) : (
                <ActivityIndicator color={palette.violetText} />
              )}
              <Text
                accessibilityRole="header"
                style={[styles.heading, styles.fill]}
              >
                Restoring library…
              </Text>
            </View>
            <Text style={styles.copy}>
              Keep Rocket open while it writes your library.
            </Text>
            <FileCard name={state.file.name} detail="Source backup" />
          </View>
        ) : null}
        {state.kind === "success" && counts ? (
          <>
            <View style={styles.section} accessibilityLiveRegion="polite">
              <Heading
                title="Library restored"
                icon="circleCheck"
                tone="success"
              />
              <Text style={styles.copy}>Your library is ready to use.</Text>
              <Button
                label="Back to library"
                tone="primary"
                onPress={onLibrary}
              />
            </View>
            <Contents title="Restored from this backup" counts={counts} />
          </>
        ) : null}
        {state.kind === "failure" ? (
          <View style={styles.section} accessibilityLiveRegion="polite">
            <Heading title={state.title} icon="fileWarning" tone="error" />
            <Text style={styles.copy}>{state.message}</Text>
            <Text style={styles.caption}>
              Your current library hasn’t changed.
            </Text>
            {state.retry ? (
              <Button
                label="Review backup again"
                tone="primary"
                disabled={busy}
                onPress={() => {
                  if (state.retry)
                    setState({ kind: "preview", file: state.retry });
                }}
              />
            ) : null}
            {chooseAnother}
          </View>
        ) : null}
      </ScrollView>
      {state.kind === "preview" ? (
        <View style={styles.footer}>
          <View style={[styles.frame, styles.footerContent]}>
            <Button
              label="Continue to restore"
              tone="primary"
              disabled={busy}
              onPress={() => setConfirm(true)}
            />
          </View>
        </View>
      ) : null}

      {snapshot && exportCounts ? (
        <ActivitySheet
          title={
            state.kind === "preview"
              ? "Save a recovery backup"
              : "Export backup"
          }
          closeLabel="Close export"
          busy={busy}
          onClose={back}
        >
          <FileCard
            name={snapshot.name}
            detail={`Rocket JSON · ${Math.ceil(snapshot.bytes / 1024).toLocaleString()} KB`}
          />
          <View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Backup contents"
              accessibilityValue={{ text: exportSummary }}
              accessibilityState={{ expanded: showContents }}
              onPress={() => setShowContents((value) => !value)}
              style={({ pressed }) => [
                styles.row,
                styles.contentsToggle,
                pressed && styles.dimmed,
              ]}
            >
              <View style={[styles.stack, styles.fill]}>
                <Text style={styles.rowTitle}>Backup contents</Text>
                <Text style={styles.copy}>{exportSummary}</Text>
              </View>
              <Icon
                name={showContents ? "chevronUp" : "chevronDown"}
                color={palette.violetText}
                size={20}
              />
            </Pressable>
            {showContents ? (
              <View style={styles.section}>
                <Contents counts={exportCounts} />
                <Text style={styles.caption}>
                  Your list order and cover links are included.
                </Text>
              </View>
            ) : null}
          </View>
          {privacy}
          <Text style={styles.caption}>
            Provider credentials, app settings, and image files are excluded.
          </Text>
          {exportError ? (
            <Text
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              style={[styles.caption, styles.error]}
            >
              {exportError}
            </Text>
          ) : null}
          <View style={styles.actions}>
            {canSaveBackup ? (
              <Button
                label="Save backup file"
                icon="download"
                tone="primary"
                disabled={busy}
                pendingLabel={pending === "save" ? "Saving backup…" : undefined}
                onPress={() => exportFile("save")}
              />
            ) : null}
            <Button
              label={canSaveBackup ? "Share file" : "Save or share file"}
              icon="share"
              tone={canSaveBackup ? "outline" : "primary"}
              disabled={busy}
              pendingLabel={
                pending === "share" ? "Opening share sheet…" : undefined
              }
              onPress={() => exportFile("share")}
            />
          </View>
        </ActivitySheet>
      ) : null}

      <Modal
        visible={confirm && state.kind === "preview"}
        transparent
        animationType={reducedMotion ? "none" : "fade"}
        onRequestClose={back}
      >
        {confirm && state.kind === "preview" && counts ? (
          <SafeAreaView style={dialog.deleteOverlay}>
            <Pressable
              style={dialog.deleteBackdrop}
              onPress={back}
              accessible={false}
            />
            <ScrollView
              style={styles.confirmation}
              contentContainerStyle={styles.overlayContent}
              accessibilityViewIsModal
              onAccessibilityEscape={back}
            >
              <Heading
                title={
                  occupied ? "Replace your library?" : "Restore this backup?"
                }
                icon={occupied ? "triangleAlert" : "archiveRestore"}
                tone={occupied ? "error" : "accent"}
              />
              <Text style={styles.copy}>
                {occupied
                  ? "This backup will replace all library data on this device, including your notes, journals, plans, and activity history. Nothing will be merged."
                  : "This adds the contents of the backup to your empty library."}
              </Text>
              <View style={styles.comparison}>
                {occupied ? (
                  <View style={styles.section}>
                    <Text style={styles.caption}>On this device now</Text>
                    <Text style={styles.itemLabel}>{currentSummary}</Text>
                  </View>
                ) : null}
                <View
                  style={[styles.section, occupied && styles.comparisonNext]}
                >
                  <Text style={styles.caption}>After restore</Text>
                  <Text style={styles.itemLabel}>
                    {libraryCount(counts.titles, counts.lists, counts.goals)}
                  </Text>
                </View>
              </View>
              <Text style={styles.caption}>
                Provider credentials stay on this device.
              </Text>
              <View style={styles.actions}>
                <Button
                  label={occupied ? "Replace library" : "Restore library"}
                  tone={occupied ? "danger" : "primary"}
                  disabled={busy}
                  onPress={() => restore(state.file)}
                />
                <Button label="Cancel" disabled={busy} onPress={back} />
              </View>
            </ScrollView>
          </SafeAreaView>
        ) : null}
      </Modal>
    </SafeAreaView>
  );
}
