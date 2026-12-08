---
title: Catalog lookup
---

[Documentation home](index.md)

# Catalog lookup

In **Add title**, open **Lookup & Import**. Enter a query, choose a provider filter if needed, and tap **Query**. Select a result to preview it, then choose **Fill “Add Title” Form**. The import fills the draft; nothing goes into your library until you tap **Save**.

## Providers and credentials

Add optional credentials in **Settings → Provider Integrations**.

| Media | Provider | What you need |
| --- | --- | --- |
| Movies and TV Shows | [TMDB](https://www.themoviedb.org/) | A personal **API Read Access Token** from [TMDB API settings](https://www.themoviedb.org/settings/api), shared across both filters. Search by title or IMDb ID. Each TV show is one series-level entry, with a season count when available. |
| Books | [Open Library](https://openlibrary.org/) | No key. Search by title, author, or ISBN. |
| Anime and manga | [Tenrai](https://tenrai.org/) | No key. Metadata comes from the MyAnimeList catalog via Tenrai. |
| Games | [IGDB](https://www.igdb.com/) | Your own Twitch developer application Client ID and Client Secret. See the [IGDB setup notes](IGDB.md). |

Catalog lookup is optional and requires internet access. If a provider is unavailable or doesn't have a match, enter the title manually. Catalogs do not supply your rating, status, note, or personal dates. Use a result's **Source** link or **Settings → Credits** to see where its metadata comes from.

If you previously used OMDb, add a TMDB token for new lookups. Your existing entries stay in your library. A matching preview shows **Already in your library** when TMDB can identify a previously imported title.

## Browse anime and manga in Discovery

Open **Discovery → See all** to browse the current anime season or switch to a nearby one. **Archive** groups available seasons by year, including next year when Tenrai lists it. Tap **Load more years** to reveal five more years. Tenrai supplies the lineups and MyAnimeList metadata. Cached lineups can still be browsed when Tenrai is unavailable; cover art may need a connection.

Tap a poster to preview the anime, including its genres, themes, and MyAnimeList community score when available. **Add to library** fills the existing form for review. The title only enters your library when you tap **Save**; the community score is never imported as your personal rating.

**Top manga** offers three MyAnimeList charts via Tenrai: **Top ranked**, **Most popular**, and **Currently publishing**. The last ranks ongoing manga; it is not a list of the latest chapters. **See all** opens the selected chart. Previews show the author and chapter count when available.

## Browse popular games in Discovery

**Popular games** offers two IGDB charts: **Most visited** ranks game page visits, and **Want to play** ranks additions to IGDB users’ Want to Play lists. Both use the same personal Twitch credentials as game lookup. **See all** opens the selected chart, and previews show the developer, release year, platforms, and synopsis when available. The Games shelf links to **Provider Integrations** if it can’t load.

Choose **Upcoming** to browse future first releases by date. **See all** groups dated games by release window, and the preview shows the date or estimate from IGDB. Games without a release date and later platform launches for games already released are not part of this calendar.

## Browse trending movies and TV shows in Discovery

**Trending movies** and **Trending TV shows** show TMDB’s weekly rankings using the same API Read Access Token as lookup. **See all** opens the paginated chart. Previews show a synopsis and, when available, the movie’s director and runtime or the series’ creator and season count. Open an existing library entry from the preview or review a new draft before saving. Saved TMDB imports are recognized by media type and TMDB ID; earlier OMDb imports can be recognized in the preview when TMDB supplies a matching IMDb ID. If TMDB is unavailable, cached chart pages can be used for up to seven days.

Saved provider credentials are stored separately from your library and aren't included in [backups](backup-and-restore.md). Don't include credentials in screenshots, bug reports, or support requests.

Rocket’s source code license does not cover catalog results or artwork. See [licenses and data sources](licenses-and-data.md) for the provider terms.
