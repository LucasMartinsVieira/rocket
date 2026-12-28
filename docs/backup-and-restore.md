---
title: Backup and restore
---

[Documentation home](docs.md)

# Backup and restore

Rocket can export a readable JSON copy of your library. Use it before changing devices or reinstalling the app. **Backups are unencrypted and can contain private notes, journals, and calendar plans. Keep them somewhere private.**

## Export a backup

1. Open **Settings → Backup & Restore**.
2. Tap **Export backup file**. Expand **Backup contents** to review the counts for this file.
3. Choose **Save backup file** if available, or open the device's share sheet with **Share file** (sometimes labeled **Save or share file**).

Backups include titles, personal dates, ratings, notes, journal entries, activity history, goals, calendar plans, list memberships and order, and cover URLs. They don't include provider credentials, access tokens, app settings, or image files. The activity date preference and last goal period stay on the device. Remote covers may still need an internet connection after restore.

Plan times and individual reminder choices travel with the backup. Restored times use the new device’s local clock. Allow notifications on that device to receive reminders. You can choose a daily summary time separately in **Settings → Notifications**.

## Restore a backup

1. Open **Settings → Backup & Restore**. Tap **Restore from file** (or **Select backup file…** if your library is empty) and choose the JSON file.
2. Check the preview. If you already have a library on this device, choose **Back up current library first** to save a recovery copy.
3. Tap **Continue to restore**, confirm, and wait for the success screen.

**Restore replaces the current library rather than merging it.** Rocket validates the file before making changes. See the [JSON backup format](backup-format.md) for compatibility and technical details.
