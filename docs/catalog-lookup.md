---
title: Catalog lookup
---

[Documentation home](docs.md)

# Catalog lookup

In **Add a title**, choose a media type and open **Lookup & import**. **Search in** starts with the type selected on the form. You can switch to **All media** or another type before searching. Enter a query and tap the arrow or the keyboard’s search key. To run the same search for another media type, tap the filter above the results.

Tap a result to expand its preview. For books, tap **Choose edition** to find a specific copy by language, publisher, or ISBN. **Change** selects another edition and **Clear** restores the original preview. When the edition title differs from the original work title, Rocket keeps the original as a searchable alternate title.

Tap **Continue to form** to review the draft. Nothing goes into your library until you tap **Save**.

## Providers and credentials

Open **Settings → Provider Integrations**. Tap **Set up** beside MDBList or IGDB for the setup link and credential fields. Tap a **Saved** provider to view, change, or remove its credentials. Saving stores them on this device without checking them with the provider.

| Media | Provider | What you need |
| --- | --- | --- |
| Movies and TV Shows | [MDBList](https://mdblist.com/) | A personal **API key** from [MDBList Preferences → API](https://mdblist.com/preferences/#api), shared across both filters. Search by title or IMDb ID. Each TV show is one series-level entry. |
| Books | [Open Library](https://openlibrary.org/) | No key. Search by title, author, or ISBN. |
| Anime and manga | [Tenrai](https://tenrai.org/) | No key. Metadata comes from the MyAnimeList catalog via Tenrai. |
| Games | [IGDB](https://www.igdb.com/) | Your own Twitch developer application Client ID and Client Secret. See the [IGDB setup notes](IGDB.md). |

Catalog lookup is optional and requires internet access. If a provider is unavailable or doesn't have a match, tap **Manual entry**. Catalogs do not supply your rating, status, note, or personal dates. Use the provider link in the preview or **Settings → Credits** to see where its metadata comes from.

Add an MDBList key for new movie and TV lookups. Your existing entries stay in your library. A matching preview shows **Already in your library** when it can match an MDBList source or a saved IMDb link.

## Browse anime and manga in Discovery

Open **Discovery → See all** to browse the current anime season or switch to a nearby one. **Archive** groups available seasons by year, including next year when Tenrai lists it. Tap **Load more years** to reveal five more years. Tenrai supplies the lineups and MyAnimeList metadata. Cached lineups can still be browsed when Tenrai is unavailable; cover art may need a connection.

Tap a poster to preview the anime, including its genres, themes, and MyAnimeList community score when available. **Add to library** fills the existing form for review. The title only enters your library when you tap **Save**; the community score is never imported as your personal rating.

**Top manga** offers three MyAnimeList charts via Tenrai: **Top ranked**, **Most popular**, and **Currently publishing**. The last ranks ongoing manga; it is not a list of the latest chapters. **See all** opens the selected chart. Previews show the author and chapter count when available.

## Browse popular games in Discovery

**Popular games** offers two IGDB charts: **Most visited** ranks game page visits, and **Want to play** ranks additions to IGDB users’ Want to Play lists. Both use the same personal Twitch credentials as game lookup. **See all** opens the selected chart, and previews show the developer, release year, platforms, and synopsis when available. The Games shelf links to **Provider Integrations** if it can’t load.

Choose **Upcoming** to browse future first releases by date. **See all** groups dated games by release window, and the preview shows the date or estimate from IGDB. Games without a release date and later platform launches for games already released are not part of this calendar.

## Browse most-watched movies and TV shows in Discovery

**Most watched movies** and **Most watched TV shows** show MDBList’s weekly rankings using the same API key as lookup. **See all** opens the paginated chart. Previews show a synopsis and other available metadata. Open a matching library entry from the preview or review a new draft before saving. If MDBList is unavailable, cached chart pages can be used for up to seven days.

Saved provider credentials are stored separately from your library and aren't included in [backups](backup-and-restore.md). Don't include credentials in screenshots, bug reports, or support requests.

Rocket’s source code license does not cover catalog results or artwork. See [licenses and data sources](licenses-and-data.md) for the provider terms.
