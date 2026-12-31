# Rocket architecture

Rocket is an offline-first Android media library built with React Native and Expo. The local SQLite database is the source of truth for the library. Catalog lookup and remote cover images can use the network, but neither is required to add, edit, or organize titles.

## Where changes belong

| Layer | Responsibility |
| --- | --- |
| [`App.tsx`](App.tsx) | Coordinates app state, navigation, modals, and repository calls. Loads the library and passes data and callbacks to screens. |
| [`src/screens/`](src/screens/) and [`src/components/`](src/components/) | Render the UI and handle interactions. Screen state such as search or layout is not the persisted library. Shared visual tokens live in [`src/theme.ts`](src/theme.ts). |
| [`src/model.ts`](src/model.ts) | Defines shared media, draft, list, and journal types and domain helpers. |
| [`src/repositories/`](src/repositories/) | Owns SQL reads and writes, row mapping, and transactions for entries, lists, journals, and backups. UI code does not issue SQL. |
| [`src/database.ts`](src/database.ts) | Opens `rocket.db`, runs schema setup and migrations, and shares the resulting connection across repositories. If initialization fails, a later call can retry. |

## Example: saving a title

1. The [entry form](src/screens/EntryModals/) edits a draft, not the saved entry directly.
2. `App.tsx` validates the submission and calls [`entryRepository.save`](src/repositories/entryRepository.ts). The repository writes the entry and its membership changes in one transaction. An optional new journal entry is saved separately through the [journal repository](src/repositories/journalRepository.ts).
3. `App.tsx` reloads entries, lists, and list order from the repositories after a successful save. Library search and filters run over the loaded collection; `FlatList` only limits which cards and rows are rendered, not which titles can be found.

## Data rules to preserve

- **Lists group titles; they do not own them.** `entry_lists` links media entries to lists and stores each list's order. Removing a membership or deleting a list must leave the title, note, and journal intact. Deleting a title removes its note, journal entries, and memberships.
- **Lists have a fixed media type.** SQLite triggers enforce compatible membership. A title's type can change after its incompatible memberships are removed. Retained memberships keep their order; new memberships append.
- **Schema changes must preserve existing user data.** Update the migration and row mapping as needed, and check whether the change affects backup export or older backup imports. Test upgrades from an existing database, not only creation of an empty one.

## Calendar

The [plan repository](src/repositories/calendarPlanRepository.ts) stores a local day, optional time, label, and reminder flag per plan. Plans created in one range share a `range_id` for selection. Moving a plan clears that link. Removal checks the reviewed rows and deletes them in one transaction.

The [notification repository](src/repositories/notificationRepository.ts) keeps the daily summary preference on the device. [Calendar notifications](src/calendarNotifications.ts) are one-time local requests derived from saved plans and titles. The [notification hook](src/useCalendarNotifications.ts) refreshes them after library and preference changes and whenever Rocket returns to the foreground. It waits for the library to load and for active editors to close before handling a notification tap.

Rocket schedules up to the next 450 notifications on Android or 64 on iOS and warns when more are pending. After a time zone change, reopen Rocket to refresh scheduled times. Android may delay delivery to save battery.

## Activity and goals

The [activity helpers](src/activity.ts) prepare status and date changes for all title controls. The [activity repository](src/repositories/activityRepository.ts) writes the current record in the same transaction as the title. Each title has at most one current record; its dates mirror the existing entry fields. Manual past completions and archived records stay independent of current status. Deleting a title cascades to its activity records.

The [goal repository](src/repositories/goalRepository.ts) stores targets. [Goal calculations](src/goals.ts) derive contributions from completed records linked to saved titles using inclusive local finish dates through today. Editing history can change past counts. Date prompts and the last goal period are [device preferences](src/repositories/activityPreferences.ts) outside library backups.

## Appearance

The app root loads the device’s appearance preference from the SQLite key-value store before rendering the library. It provides the resolved palette to screens and modals without changing their component identity. The Follow device option resolves against the OS color scheme. Library JSON backups contain library data and leave the device’s appearance preference in place.

## First launch

Database initialization seeds `pending_setup` only before the library table first exists. The [setup repository](src/repositories/setupRepository.ts) records the current step and deletes the row on completion. The row is outside JSON snapshots. Restore clears it in the replacement transaction, so a failed restore preserves the pending step. Replaying setup from Settings does not create a pending step.

## Android release checks

[`useAppUpdates`](src/useAppUpdates.ts) reads the installed Rocket package, version and build from `expo-application`. After the library opens, [`appUpdates.ts`](src/appUpdates.ts) checks public GitHub releases and compares stable tags with the installed version on-device. The [update repository](src/repositories/updateRepository.ts) stores the last check and dismissed version in the SQLite key-value store outside library backups. Only the official GitHub release page opens externally. See the [release checklist](docs/development.md#publish-an-android-update).

## Catalog lookup and backups

- **Catalog lookup:** [`src/catalogSearch.ts`](src/catalogSearch.ts) coordinates search, pagination, and preview through the adapters in [`src/providers/`](src/providers/). Import fills a draft for review; it does not save a title by itself. Provider credentials live separately in SecureStore through [`src/providerCredentials.ts`](src/providerCredentials.ts).
- **Backup and restore:** [`src/backupFiles.ts`](src/backupFiles.ts) handles file access, [`src/backup.ts`](src/backup.ts) defines and validates the JSON format, and the [backup repository](src/repositories/backupRepository.ts) takes a consistent snapshot or replaces the local library in a single transaction. Restore does not merge libraries. Backups exclude credentials and image files. See the [backup format](docs/backup-format.md) for compatibility details.

## Related guides

- [Development](docs/development.md) — run, test, and build Rocket.
- [Code style](CODE_STYLE.md) — file organization and coding conventions.
- [Design brief](DESIGN.md) — product scope, visual direction, and interaction rules.
- [Agent guide](AGENTS.md) — repository instructions and validation requirements.
