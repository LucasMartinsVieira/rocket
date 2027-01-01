# Rocket UI Design Brief

> Treat this file as the product and visual source of truth. Build a focused, polished Android media library using the existing Expo, React Native, SQLite, and model code. Keep the app usable offline. Social features, sync, and consumption-progress tracking remain out of scope.

## Personal metadata and list icons

- Rating is optional and user-owned: whole stars from 1–5, with an explicit Clear action. It is never populated from provider scores.
- Duration is optional total metadata, not progress: pages for books, chapters for manga, runtime in minutes for movies, seasons for TV shows, and episodes for anime. Games have no duration field for now. Unknown provider totals stay blank and can be entered manually. Show the labeled total after the creator in the detail fact rail.
- Lists have one of 16 named Lucide icons. Choose it during creation or change it from the list detail page; display it in list previews and membership badges. Existing lists default to the List icon. The list header also lets you change the current accent using the same choices as list creation.

## Product and point of view

Rocket is a private shelf for things one person means to watch, read, or play. It covers anime, manga, movies, TV shows, books, and games. The main job is to answer two questions quickly: “What’s in my library?” and “What status did I give it?” The UI should feel like a quiet, dark screening room where cover art supplies the color and each title remains easy to find.

Use the linked [xAI design analysis](https://getdesign.md/x.ai/design-md) as inspiration, not a template. Carry over its near-black canvas, sparse white-on-dark hierarchy, hairline dividers, outline pills, tight display typography, and rare sunset/dusk accents. The source is an independent interpretation of a web marketing system; Rocket is a touch-first, image-rich personal tool. Do not reproduce xAI logos, names, proprietary fonts, or marketing layouts. Let users’ cover art be the expressive centerpiece, not a giant product headline or decorative gradient.

## Visual tokens

### Appearance

Open **Appearance** from Settings. The Settings row shows the current setting. Dark is Rocket’s default screening-room palette. Light uses a warm off-white canvas, dark text, subtle separators, and a restrained violet accent. Follow device uses the operating system’s light or dark appearance. Each option has a small palette preview and a visible selection mark. Selection applies immediately and is saved on that device. Keep the same typography, layout, and cover treatment across palettes.

### Dark palette

| Token | Color | Use |
|---|---|---|
| Void | `#0A0A0A` | Main app canvas and full-screen surfaces |
| Panel | `#191919` | Inputs, selected rows, bottom navigation |
| White | `#FFFFFF` | Primary text, high-contrast icons, primary action fill |
| Silver | `#DADBDD` | Supporting descriptions and secondary content |
| Quiet | `#7D8187` | Hints, inactive controls, metadata |
| Seam | `#212327` | Hairline separators and quiet outlines |

Use two restrained accents from the reference: **Sunset** `#FF7A17` for a rare focal action or warm feedback, and **Dusk** `#7C3AED` for selection and the Revisiting status. Do not use both accents everywhere or paint media-type chips in a rainbow. Status meaning must also be readable in text, never color alone. Ensure text and controls have strong contrast on dark surfaces.

### Type

Use a clean geometric sans for titles, controls, and body copy. Prefer an available font already configured in the project; otherwise use the platform sans (Roboto on Android). Do not depend on proprietary Universal Sans. A mono face is optional and reserved for compact catalog metadata such as release year; never use uppercase tracked mono as a label above every heading.

Use these React Native logical-pixel starting sizes, adjusting for device font scaling:

| Role | Size / line height | Treatment |
|---|---:|---|
| Screen title | 28 / 34 | Regular, slightly tight tracking |
| Section title | 20 / 26 | Medium |
| Entry title | 16 / 21 | Medium; allow two lines in cards |
| Body and form value | 15–16 / 22–24 | Regular |
| Metadata and control label | 12–13 / 18 | Regular; quiet color |

Use sentence case. Favor regular and medium weights; reserve bold for a selected value or a genuinely important action. Left-align headings, labels, and prose. Center only compact loading or empty-state messages. Do not justify text.

### Shape, spacing, and depth

- Use 4 dp as the base rhythm for spacing. The shared scale includes 2, 6, and 10 dp steps for compact controls.
- Keep the surface system flat. No soft shadow on every control or card. Separate surfaces with tone and hairline seams.
- Use an 8 dp corner for fields, sheets, and image frames. Use capsule shapes for filters, status selectors, and secondary actions. Keep the primary add action circular or capsule-shaped and at least 48 dp high.
- Preserve the poster’s own silhouette. Use a 2:3 crop for portrait covers, with `cover` fitting and no stretching. If no image exists or loading fails, show a quiet type-aware fallback with the title; never show a broken-image icon.
- Keep spacing consistent, but do not put every content group in its own rounded card. Poster art, dividers, and whitespace should do most of the grouping.

Define spacing, text sizes, weights, and radii with `SPACING`, `FONT_SIZES`, `FONT_WEIGHTS`, and `BORDER_RADIUS` in `src/theme.ts`. Give each screen or component a folder with an `index.ts` entry point and a `styles.ts` for its own static rules when needed. Keep reused sheets in `shared/` folders, grouped by purpose (for example, form fields and actions). Keep values for touch targets, cover dimensions, deliberate line heights, and responsive calculations local; they are not spacing or font-size tokens.

## App structure and navigation

The top-level destinations are **Library**, **Discovery**, **Lists**, and **Activity**. Use a bottom navigation bar on phones with clear text labels and simple icons. Use the theme’s accent for the selected destination and muted text for inactive items. Separate the bar from the content with a single seam line. A floating add button is available from Library and has the explicit label/accessibility name “Add title.”

On wider devices, retain the same navigation vocabulary and use the extra space for a two-column detail layout or a wider table.

## Screen layouts

### First launch

Use one scrollable step at a time, with three progress dots, white primary buttons with dark text, and purple secondary actions. Give white buttons a contrasting outline in light mode. Welcome uses Rocket’s launch artwork, introduces the offline library and offers **Restore from backup**. **Make Rocket yours** previews all three appearances and shows the optional catalog integrations. Both MDBList and IGDB open a bottom sheet with numbered instructions, an external link, credential fields and **Set up later**. Show **Saved** only after writing credentials; it does not imply verification.

Offer all six media types on the last step. Selecting one changes the Add button and prefills the normal title editor. Only **Save** in the editor creates a title. **Open library**, **Skip**, starting the editor or a successful restore completes setup. Resume interrupted setup on the last step. Upgrades skip it even for empty libraries; **Settings → Getting started** reopens it on demand.

### Library: cover view

The Library opens directly to the collection. Show the Library heading once. Place **Filters** at the end of the search field. Search matches title, alternate titles, and creator. Below search, align the matching title count on the left and a compact grid/list switch for Covers and Table on the right. Keep both layouts one tap away. Show only applied filters in a single horizontally scrollable row of removable labels, with a count on the Filters button.

Open one scrollable **Filter library** sheet for media type, status, and finish date. Show the live match count below the heading and **Clear all** in the header only while filters are active. Clearing filters preserves the search query. Tapping a selected choice again clears that group. Keep selections when dismissing the sheet or switching views.

At the top of **Filter library**, show the current order in an expandable **Sort by** row. Default to Recently updated. Offer Recently added, alphabetical order in either direction, release year newest or oldest first, and highest or lowest personal rating. Put unknown years and unrated titles last in either direction. Remember the order on this device across sessions and apply it to both views and all filter combinations. Keep sorting independent of **Clear all** and the active filter count.

For **Finish date**, **Any** keeps all titles eligible. **Recorded** and **Not recorded** match at least one completed activity across the title’s entire history, independently of current status. Show each title once. In **Not recorded**, offer a separate **Add finish date** action in both layouts. Let users choose the specific completion when several lack a date.

Use a two-column poster grid on a phone. Each item contains a large cover, title, and a quiet line for type and release year. Put the status in a small outlined or filled capsule below the title or at the cover’s lower edge only when legibility remains good over all artwork. Avoid metadata over busy artwork. Tapping any part of an item opens its details.

Show the user’s personal rating as a small filled star and a score out of five beside the type and year in covers and compact rows. Use a dedicated Rating column in the wide table. Leave unrated entries blank. Edit ratings in title details.

```text
┌──────────────────────────────┐
│ Library            Settings  │
│ [ Search library  │ Filters ]│
│ 24 titles           [▦][☰]   │
│                              │
│ ┌──────────┐ ┌──────────┐    │
│ │  cover   │ │  cover   │    │
│ └──────────┘ └──────────┘    │
│ Title      │ Title           │
│ Type / year│ Type / year     │
│ Planned    │ Completed       │
│                              │
│ Library Discovery Lists Activity │
└──────────────────────────────┘
```

### Library: table view

Provide a clearly labeled toggle between **Covers** and **Table**; persist the user’s choice for the session or locally. The table is a compact, aligned list, not a spreadsheet squeezed onto a phone. On narrow screens show cover thumbnail, title, type/year, and status in a readable row. On tablets, align separate Title, Type, Year, and Status columns. Keep row height at least 64 dp and separators subtle. Do not make the table horizontally scroll by default.

### Discovery

Order shelves as Movies, This season’s anime, Top manga, TV Shows, Games, then Books. Show shelves as their Discovery features become available.

Show horizontal **This season’s anime** and **Top manga** shelves with Tenrai attribution. **See all** opens a paginated poster grid for either shelf. The Anime grid has year-labeled shortcuts for the previous, current, and next two broadcast seasons. Its **Archive** groups available seasons through next year, showing five years at first and five more per tap. On the manga shelf and its grid, choose between MyAnimeList’s **Top ranked**, **Most popular**, and **Currently publishing** charts. Back preserves the scroll position of the shelves, grids, and archive when the selected chart is unchanged. If a request fails, use cached results for the selected chart when available and label them with the retrieval date.

Previews show the poster, synopsis, and separate Genres and Themes when available. Show studio, season, and episode count for anime; show author and chapter count for manga. Label the provider score **MyAnimeList score** and keep it out of the library’s personal rating. **Add to library** opens the existing form for review; it never saves automatically. Recognize saved titles by their source identity. No airing calendar, viewing progress, or personalized feed.

**Popular games** offers IGDB’s **Most visited** and **Want to play** rankings, using the user’s existing Twitch credentials. Keep the selected chart when opening its paginated grid. Show developer, release year, and platforms where available in the preview. On all Games charts, show separate user and critic scores out of 100 when IGDB provides them; keep them out of personal ratings. If the chart can’t load, offer a retry and a route to Provider Integrations without blocking other shelves.

The Games shelf also offers **Upcoming** for future first releases. Put expected release dates below posters. In **See all**, group dated games into **Next 7 days**, **Later this month**, and later months, with quarter and year estimates under **Release windows**. Preserve the date precision supplied by IGDB. Undated titles and platform launches for already released games are outside the first calendar.

**Most watched movies** and **Most watched TV shows** show MDBList’s weekly charts and share the lookup key. **See all** opens a paginated poster grid in provider order. Fetch details on preview and show the available metadata and source link. Show IMDb, Letterboxd, and separate Rotten Tomatoes critics’ and audience scores when available; keep them out of personal ratings. Recognize saved titles by their source identity, including earlier imports with matching IMDb IDs. Use cached chart results for no more than seven days.

### Activity

Activity opens to **Calendar** and **Goals**. Keep Today within reach in Calendar. Planning a title never changes actual dates, status, or goal counts.

**Plan a title** surfaces up to five recently planned titles from the selected day and preceding week. Keep them distinct from the remaining Library rows and search the full collection. New plans default to **One day**. In **Date range**, use the selected date as the first day, highlight the inclusive range, and show how many new plans will be saved. Skip dates already planned for that title. Each plan remains independently editable. Keep long schedules compact in title details with a preview and an option to view all.

**Remove plan** opens a review with only the current plan checked. Show dates saved together, with shortcuts for all dates or the remaining dates from the current plan. Allow individual adjustments and show the exact removal count before confirming. Keep separately scheduled sessions out of a saved range. For ungrouped plans, suggest only consecutive matches for the same title, time, and label.

Goals supports all six media types. Start with the current quarter, then remember the last period used for creation on this device. Offer calendar months, quarters, years, and custom date ranges. Show exact dates and the number of qualifying completions before Save. Each goal can count all completions or each distinct title once within the period.

Keep the Goals overview easy to scan. Place Active, History, Filters and Add in one toolbar. Use a single filter sheet for media type and period across both views, independently of the creation preference. Show the selected filters on the toolbar. Give each goal a media label and a single count and target above a thin progress bar. Place the period and time remaining or result below it. Keep custom dates explicit. Open **In progress** in deadline order. Collapse **Achieved** and **Upcoming** by default. Show section counts and let users expand or collapse each section. Group History by ending year, initially expanding the newest matching year. Preserve the overview position and filters when returning from details.

In **Filter goals**, use the same labeled media icons as the goal editor, with checkmarks for selections. Place **All media** and **All periods** beside their respective headings. Update the list and match count immediately, including collapsed sections. Keep the sheet open as selections change. Tapping a selected option clears that filter. Show **Clear all** in the header only while filters are active. Dismissing the sheet keeps the selections.

Goal details show exact dates, percentage, and contributing titles with covers. Keep undated history out of the goal count and list. When applicable, offer **Find a missing completion** in the footer to search all-time undated completions for that media type. Never infer a finish date or present unknown dates as an outstanding task. Deleting a goal preserves the library and its history.

### Entry details

Open a full-screen detail view on phones. Lead with the cover at a useful size and the title in plain text. Show alternate titles only when present, then status, type, release year, and creator with the appropriate role (director, author, developer, or studio/creator). Summary follows metadata. Keep the status easy to change without editing every field.

For anime and manga linked to MyAnimeList, offer an expandable **Related titles** section in entry details and catalog previews. Group titles by Tenrai’s relationship labels. Open saved titles in Library details and other titles in a catalog preview. Back returns to the previous title or preview with its position preserved.

For linked books, games, anime and manga, show the saved creator immediately. Check cached credits first, then resolve missing credits in the background using the title’s source identity. After 400 ms of provider lookup, show a muted spinner beside the name in the space reserved for the chevron. Use a static clock when reduced motion is enabled. Keep unverified names as plain text, including when offline, and preserve the user’s saved metadata. Show two verified credits first and let users expand longer lists. Tapping a verified name opens the same works grid as Discovery.

Place **Your note** and **Journal** in visibly separate sections: the note is one editable, enduring thought; journal items are dated entries appended over time. A journal composer should use “Add journal entry” and display the date for each saved item. Put Edit and Remove in a quiet overflow/action area; confirm destructive removal and say that the associated note, lists, and journal are removed too.

For title and list deletion, use a centered card in the current palette over an 85% black scrim, with a Lucide trash icon, Permanent badge, real item preview, and stacked 48 dp Delete/Cancel buttons. Title deletion explicitly includes its note, journal, and memberships; list deletion explicitly preserves all library titles and their personal data. Cancel, backdrop, and Android Back dismiss without changes; block duplicate submission and dismissal during the actual database operation, and keep failures visible with retry. Keep the card scrollable for small screens and large text. No sample artwork, fake delay, or remote fonts.

### Add and edit

Start and finish dates are optional personal calendar dates. Validate real calendar dates and chronological order when both are set. Catalog imports never set or overwrite them. Settings → Activity dates controls missing dates on status changes: Ask me (default), Use today’s date, or Don’t ask. Resuming a paused title keeps its start date.

On **Add a title**, put **Activity history** directly below Status. Planned has no current activity. Completed includes one completion; show it in the count immediately. Tap the current activity to set its optional start date and, for Completed or Dropped, its finish or end date. Allow adding, editing, and removing past completions at any status before Save. Switching from Completed to Revisiting keeps the completed activity and starts a new one. Save the title and its history together. For saved titles, keep history management in title details and let the editor change the current dates.

Show the latest three records in a vertical timeline under **Activity history**, expandable to all records. Allow manual past completions and date corrections. Revisiting keeps previous completions. When switching from Completed to In Progress, offer to reopen the previous activity or start a new one as Revisiting. Explain the effect on goals before removing a completion.

Use a full-screen form on Android. Show media type and status in labeled selectors. Place the cover beside title and creator, and open the cover URL field by tapping the artwork. Pair year with the media-specific total. Keep the edition picker inline for linked books. Expand alternate titles and summary in place. Group status, activity history, rating and note under **My library**. Labels sit above fields, use sentence case, and remain visible while typing. Use a numeric keyboard for year and multiline inputs for summary and note. Keep Save visible in the top bar and dismiss the keyboard before saving. Do not let the keyboard cover the active field or Save.

When changing media type, update the creator label while preserving the entered text. Use `Creator or writer` for TV shows. Alternate titles may be entered separately or comma-separated, but show each title clearly on detail. A cover URL is optional; show a small preview and a graceful failure fallback. Never require online catalog lookup to save an entry.

### Lists

Follow Library’s layout: **Search lists** with an integrated **Filters** button, a removable media-type label when active, a live list count, and a one-tap **Grid** / **Compact** switch. Search list names, descriptions, and all member titles, alternate titles, and creators. Keep the query, type and layout independent of Library and preserve them when navigating within the session.

In **Filter lists**, show the live count, **Sort by**, and media type. Filter by the list’s declared type, including empty lists. Default to Name A–Z. Offer Name Z–A, newest or oldest by creation date, and most or fewest titles. Save this order separately from Library. **Clear all** removes the type filter and preserves search and sorting. When nothing matches, offer to reset the search and filter together.

Show a fan of up to three covers in saved membership order with the first title in front. Use the list’s icon and accent, name, media type, full title count and optional description in both layouts. Use the icon as the preview for an empty list. Tapping the preview or text opens the list. The overflow button and a long press both open list actions.

Place **New list** in the same floating position as Library’s **Add title**. Start creation with the filtered type when selected. After a successful save, clear search and update an active type filter to include the new list. Cancelling keeps the previous view.

The Lists destination lets a user create and remove named collections. Each list has one fixed media type, selected during creation, and can contain only entries of that type. Switching the type before creation clears selected titles. Show the type alongside the title count, including on empty lists. Title pickers and entry membership controls show only compatible items/lists; enforce the same rule in SQLite. Changing an entry's type removes incompatible memberships on Save without deleting the entry, note, or journal. Each row shows its name, number of titles, and a clear affordance to open the filtered library. Removing a list removes memberships only; confirm that library titles remain. Handle duplicate names with an inline message near the name field.

### Context actions

Touch and hold a media card/table row or a list card to open a bottom action sheet. Use the current palette’s surface, restrained dusk accents, Lucide icons, readable metadata, and 48 dp actions. Tapping anywhere outside the sheet, Android Back, or Close dismisses it without navigating; keep the underlying view, filters, layout, and scroll position mounted.

Open context actions after a 200 ms hold. Animate sheet presentation with a short 140 ms ease-out fade and 24 dp rise, starting when the native modal is shown. Fade the scrim alongside the sheet; do not replay on status/membership updates. While pressed, media cards/rows and list cards show a subtle dusk wash and slight compression, without outlines or layout changes. Honor system reduced motion: show the sheet immediately and retain static press highlighting without compression. Press feedback clears on release/cancellation and must not interfere with reorder mode.

Media sheets show the real cover, title, creator/year/duration and brief synopsis, an explicit Open title details action, the same six-status selector as Details, Add to list with a live membership count and compatible-list checkboxes, and Remove title. List sheets show their icon/name/type/count/description, Open list details, Duplicate list, and Remove list. Duplication creates a uniquely named independent list with the same type, description, accent, icon, and membership order; it never clones media entries, notes, or journals. Destructive actions replace the sheet with the existing deletion confirmation; cancelling closes the entire context flow and returns to the pre-long-press view, not to details or the sheet. List details include a labeled Remove list button. Holding a title in the normal list always opens its context actions.

### Reorder titles

Open a full-screen editor for every title in the list, preserving the underlying search and layout. Keep the list icon, name, count, **Cancel**, **Undo**, and **Save** visible above the scrolling rows. Pair each position number with a small cover, title, year, creator, and drag handle.

Hold and drag anywhere on a row. Highlight the lifted title, preview its new position, and scroll near either edge. Tapping a row opens **Move to position** with a numbered destination and shortcuts to the top and bottom. Reveal the moved title and highlight its number. Screen readers can set a position or move one step up or down.

**Undo** reverses one move at a time. **Cancel** discards the draft. Enable **Save** only for a changed order with no move or write in progress. Save the full order together. Keep the draft and show a retryable error if saving fails.

## States and interaction

**Backup & Restore:** Settings opens the local JSON backup flow. Use backup cards, an export sheet, a snapshot preview, and a centered replacement dialog. Warn that JSON is unencrypted, includes notes and journals, and excludes provider credentials and image files. Show real validation and counts, not sample values or a checksum claim. Restore replaces rather than merges; offer a recovery backup first when there is existing data. Show only the actual operation state: indeterminate progress, success after commit, or a failure with a way to retry or select another file.

- **Empty library:** Show the media illustration, a direct “Add your first title” action in place of the floating add button and a secondary “Explore Discovery” action. Avoid fake sample titles that could be mistaken for saved data.
- **No filter results:** Say “No titles in this view” and offer a clear way to reset filters/search.
- **Empty list:** Explain how to add a list and then include titles from their details.
- **Loading:** While opening or retrying the local library, show a static skeleton matching the Library layout, with a screen-reader loading label and no interactive placeholders. Use restrained progress indicators and concise text elsewhere.
- **Save errors:** Identify what failed and keep the entered values intact. Use inline validation for missing title or invalid year.
- **Image errors:** Replace the image with the designed fallback and keep the title accessible.
- **Tap response:** Give pressed/selected feedback. Use brief transitions only when opening/closing a sheet, switching views, or confirming a saved change. Respect reduced-motion settings.
- **Touch/accessibility:** Controls should have at least 44 × 44 dp touch areas, text labels or accessibility labels, screen-reader selected states, and adequate contrast. Never rely on a glyph alone when its meaning is unclear.

Use direct, calm copy: “Save,” “Add title,” “Add journal entry,” “Remove title,” and “Clear filters.” Keep errors actionable and avoid marketing slogans, clever status names, and decorative all-caps eyebrows.

## Data and scope contract

Use the existing `MediaEntry`, `CustomList`, and `JournalEntry` concepts and the SQLite database. A media entry has title, alternate titles, cover URI, summary, creator/role, release year, one status, note, and list membership. Status options are **Planned**, **In Progress**, **Completed**, **Paused**, **Dropped**, and **Revisiting**. Revisiting covers rewatching, rereading, or replaying; do not split it into progress modes. Journal entries are date-stamped and separate from the note.

Catalog providers are MDBList for movies and TV shows using the same personal API key, keyless Open Library for books and ISBN lookup, Tenrai for anime and manga, and IGDB for games using personal Twitch developer credentials. TV shows are saved as one entry per series, not per season or episode. Settings → Credits attributes these sources and metadata from earlier OMDb imports. Optional lookup never blocks manual entry. Cross-device sync, user-account login, and sync indicators remain future work.

## Layout sketches to preserve

**Detail hierarchy:** one strong cover and title, followed by facts, summary, note, then journal. Do not turn the whole screen into a stack of identical cards.

```text
┌──────────────────────────────┐
│ ‹ Back              Edit  •••│
│       ┌────────────┐         │
│       │   cover    │         │
│       └────────────┘         │
│ Title                        │
│ [In Progress]                │
│ Movie     2024     Director  │
│ Summary                      │
│ …                            │
│ Your note                    │
│ …                            │
│ Journal            [+ entry] │
│ date                         │
│ …                            │
└──────────────────────────────┘
```

**Table on a wider screen:** keep the title column dominant and align metadata, rather than creating a dense spreadsheet aesthetic.

```text
┌────────────────────────────────────────────────────────────┐
│ Library                                          Settings  │
│ [ Search library                               │ Filters ] │
│ 24 titles                                      Covers Table│
│ Cover  Title             Type     Year  Status      Rating │
│        Title one         Movie    2024  Planned            │
│        Title two         Book     1998  Completed   ★ 4/5  │
└────────────────────────────────────────────────────────────┘
```

## Implementation and review checklist

Before coding, inspect the existing app components and data model. Reuse and improve working behavior rather than replacing SQLite or changing the product scope. Keep visual tokens centralized and components consistent. Use existing dependencies where possible; document any new dependency and why it is needed. Do not leave placeholder screens for required flows.

Review the finished UI on a small Android phone and a wider layout. Confirm that covers, search, filters, both library views, entry editing, note, journal, list creation/membership/removal, empty states, keyboard behavior, screen-reader labels, and offline use all work. Check that user copy matches action outcomes and that the visual system still feels like a media shelf rather than an xAI marketing page.
