---
title: Rocket backup format v6
---

[Documentation home](docs.md)

# Rocket backup format v6

An unencrypted UTF-8 JSON document with `format: "rocket-backup"`, `version: 6`, `exportedAt` (UTC ISO timestamp with milliseconds), and six arrays:

- `entries`: `id`, `type`, `title`, `alternateTitles`, `coverUri`, `summary`, `creator`, `creatorRole`, `releaseYear`, `rating`, `duration`, `sourceUrl`, `status`, `note`, `updatedAt`. Optional numeric values are `null`; absent text uses `""`. Duration is an integer in the app's units for the media type; games have no duration.
- `lists`: `id`, `name`, `type`, `createdAt`, `description`, `accent`, `icon`, `entryIds`. The order of `entryIds` is the display order; it is the only source of membership in the file.
- `journals`: `id`, `mediaId`, `body`, `createdAt`.
- `plans`: `id`, `mediaId`, `day` (a valid local `YYYY-MM-DD` date), `label` (up to 120 characters or an empty string), `time` (local 24-hour `HH:mm` or `null` for Anytime), and `reminder` (boolean). A reminder requires a time. An optional `rangeId` in version 6 links plans created together for the same title. Missing or `null` values restore as independent plans. Version 4 plans restore with `time: null` and `reminder: false`. Versions 1–3 restore with an empty calendar.
- `activities`: `id`, `mediaId`, `state` (`Ongoing`, `Completed`, or `Abandoned`), `startDate`, `endDate`, `current` (boolean), and `createdAt`. Each record references an existing title. At most one record per title is current, with state and dates matching that title. Only current records can be ongoing.
- `goals`: `id`, `mediaType`, `target` (positive whole number), `period` (`Month`, `Quarter`, `Year`, or `Custom`), `startDate`, `endDate`, and `includeRepeats` (boolean). Both dates are required and inclusive. Preset periods must match calendar boundaries. Counts are calculated from activity records.

Versions 2–6 require `startDate` and `endDate` on each entry. Each is either `null` or a `YYYY-MM-DD` calendar date, with no time zone. If both are present, the end date must not precede the start date. Version 1 files are still accepted and restore with both dates unset. Versions 1–5 restore with no goals and one activity for each non-Planned entry. Only Completed titles receive a completed activity. Missing dates remain unset.

Version 3 adds an optional `bookEdition` object for an Open Library work. It stores `id` (an Open Library edition ID), `title`, `language`, `publisher`, `format`, `publicationYear`, `isbns`, and `coverUri`. Editions can also store an optional `summary`. The work link stays in `sourceUrl` and the work year stays in `releaseYear`. Version 1 and 2 files restore without an edition.

IDs are unique per collection. List names must be unique under SQLite's `NOCASE` collation. Memberships must reference existing titles of the list's type and may not repeat within a list. Journal entries and calendar plans must reference an existing title. Enum values match `src/model.ts`. Rocket rejects unknown versions and files larger than 16 MiB. This validation is structural, not cryptographic authentication.

TV shows use `type: "TV Show"` and store their optional season count in `duration`. Backups containing TV shows or TV Show lists require a Rocket version that recognizes that media type.

Rocket reads and writes only library records; it does not export or restore provider credentials, access tokens, image files, or app settings. Import is replace-only, validated before confirmation, and committed atomically. You can inspect or process the file with any JSON tool.
