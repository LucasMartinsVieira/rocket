import * as SQLite from "expo-sqlite";

let opening: Promise<SQLite.SQLiteDatabase> | undefined;

const listMediaTypes = "'Anime', 'Manga', 'Movie', 'TV Show', 'Book', 'Game'";
const listSchema = `(
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  media_type TEXT NOT NULL CHECK (media_type IN (${listMediaTypes})),
  created_at TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  accent TEXT NOT NULL DEFAULT 'Dusk',
  icon TEXT NOT NULL DEFAULT 'list'
)`;

export function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  // All repositories wait for the same connection and migrations.
  opening ??= openDatabase().catch((error) => {
    opening = undefined;
    throw error;
  });
  return opening;
}

async function openDatabase() {
  const db = await SQLite.openDatabaseAsync("rocket.db");
  try {
    await migrateDatabase(db);
    return db;
  } catch (error) {
    // Preserve the initialization error even if cleaning up the handle fails.
    await db.closeAsync().catch(() => undefined);
    throw error;
  }
}

async function migrateDatabase(db: SQLite.SQLiteDatabase) {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    -- Only a new installation has no library table. An empty existing
    -- library (including one emptied by its owner) must skip first launch.
    CREATE TABLE IF NOT EXISTS pending_setup (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      step TEXT NOT NULL CHECK (step IN ('welcome', 'preferences', 'title'))
    );
    INSERT OR IGNORE INTO pending_setup (id, step)
      SELECT 1, 'welcome' WHERE NOT EXISTS (
        SELECT 1 FROM sqlite_master WHERE type='table' AND name='media_entries'
      );
    CREATE TABLE IF NOT EXISTS media_entries (
      id TEXT PRIMARY KEY NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      alternate_titles TEXT NOT NULL DEFAULT '[]',
      cover_uri TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL DEFAULT '',
      creator TEXT NOT NULL DEFAULT '',
      creator_role TEXT NOT NULL DEFAULT '',
      release_year INTEGER,
      status TEXT NOT NULL DEFAULT 'Planned',
      note TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS custom_lists ${listSchema};
    CREATE TABLE IF NOT EXISTS entry_lists (
      media_id TEXT NOT NULL REFERENCES media_entries(id) ON DELETE CASCADE,
      list_id TEXT NOT NULL REFERENCES custom_lists(id) ON DELETE CASCADE,
      sort_order INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (media_id, list_id)
    );
    CREATE TABLE IF NOT EXISTS journal_entries (
      id TEXT PRIMARY KEY NOT NULL,
      media_id TEXT NOT NULL REFERENCES media_entries(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS calendar_plans (
      id TEXT PRIMARY KEY NOT NULL,
      media_id TEXT NOT NULL REFERENCES media_entries(id) ON DELETE CASCADE,
      day TEXT NOT NULL,
      label TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS calendar_plans_media_id ON calendar_plans (media_id);
    CREATE TABLE IF NOT EXISTS goals (
      id TEXT PRIMARY KEY NOT NULL,
      media_type TEXT NOT NULL CHECK (media_type IN (${listMediaTypes})),
      target INTEGER NOT NULL CHECK (typeof(target) = 'integer' AND target > 0),
      period TEXT NOT NULL CHECK (period IN ('Month','Quarter','Year','Custom')),
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL CHECK (end_date >= start_date),
      include_repeats INTEGER NOT NULL CHECK (include_repeats IN (0,1))
    );
    CREATE TABLE IF NOT EXISTS discovery_cache (
      path TEXT PRIMARY KEY NOT NULL,
      response TEXT NOT NULL,
      fetched_at INTEGER NOT NULL
    );
  `);
  const planColumns = await db.getAllAsync<{ name: string }>(
    "PRAGMA table_info(calendar_plans)",
  );
  if (!planColumns.some((column) => column.name === "range_id")) {
    await db.execAsync("ALTER TABLE calendar_plans ADD COLUMN range_id TEXT");
  }
  if (!planColumns.some((column) => column.name === "time")) {
    await db.execAsync("ALTER TABLE calendar_plans ADD COLUMN time TEXT");
  }
  if (!planColumns.some((column) => column.name === "reminder")) {
    await db.execAsync(
      "ALTER TABLE calendar_plans ADD COLUMN reminder INTEGER NOT NULL DEFAULT 0 CHECK (reminder = 0 OR (reminder = 1 AND time IS NOT NULL))",
    );
  }
  const listColumns = await db.getAllAsync<{ name: string }>(
    "PRAGMA table_info(custom_lists)",
  );
  const existingColumns = new Set(listColumns.map((column) => column.name));
  if (!existingColumns.has("description")) {
    await db.execAsync(
      "ALTER TABLE custom_lists ADD COLUMN description TEXT NOT NULL DEFAULT ''",
    );
  }
  if (!existingColumns.has("accent")) {
    await db.execAsync(
      "ALTER TABLE custom_lists ADD COLUMN accent TEXT NOT NULL DEFAULT 'Dusk'",
    );
  }
  if (!existingColumns.has("icon")) {
    await db.execAsync(
      "ALTER TABLE custom_lists ADD COLUMN icon TEXT NOT NULL DEFAULT 'list'",
    );
  }
  const mediaColumns = await db.getAllAsync<{ name: string }>(
    "PRAGMA table_info(media_entries)",
  );
  if (!mediaColumns.some((column) => column.name === "source_url")) {
    await db.execAsync(
      "ALTER TABLE media_entries ADD COLUMN source_url TEXT NOT NULL DEFAULT ''",
    );
  }
  if (!mediaColumns.some((column) => column.name === "rating")) {
    await db.execAsync(
      "ALTER TABLE media_entries ADD COLUMN rating INTEGER CHECK (rating IS NULL OR (typeof(rating) = 'integer' AND rating BETWEEN 1 AND 5))",
    );
  }
  if (!mediaColumns.some((column) => column.name === "duration")) {
    await db.execAsync(
      "ALTER TABLE media_entries ADD COLUMN duration INTEGER CHECK (duration IS NULL OR (typeof(duration) = 'integer' AND duration > 0))",
    );
  }
  if (!mediaColumns.some((column) => column.name === "start_date")) {
    await db.execAsync("ALTER TABLE media_entries ADD COLUMN start_date TEXT");
  }
  if (!mediaColumns.some((column) => column.name === "end_date")) {
    await db.execAsync("ALTER TABLE media_entries ADD COLUMN end_date TEXT");
  }
  // Create and seed together, once. An intentionally removed record must
  // never reappear on restart. Legacy dates alone don't imply completion.
  if (
    !(await db.getFirstAsync(
      "SELECT 1 FROM sqlite_master WHERE type='table' AND name='media_activities'",
    ))
  ) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE media_activities (
          id TEXT PRIMARY KEY NOT NULL,
          media_id TEXT NOT NULL REFERENCES media_entries(id) ON DELETE CASCADE,
          state TEXT NOT NULL CHECK (state IN ('Ongoing','Completed','Abandoned')),
          start_date TEXT,
          end_date TEXT CHECK (end_date >= start_date),
          current INTEGER NOT NULL CHECK (current IN (0,1) AND (current OR state <> 'Ongoing')),
          created_at TEXT NOT NULL
        );
        CREATE INDEX activities_media_id ON media_activities(media_id);
        CREATE UNIQUE INDEX current_activity ON media_activities(media_id) WHERE current = 1;
        INSERT INTO media_activities
          SELECT id, id, CASE status WHEN 'Completed' THEN 'Completed'
            WHEN 'Dropped' THEN 'Abandoned' ELSE 'Ongoing' END,
            start_date, end_date, 1, updated_at
          FROM media_entries WHERE status <> 'Planned';
      `);
    });
  }
  if (!mediaColumns.some((column) => column.name === "book_edition")) {
    await db.execAsync(
      "ALTER TABLE media_entries ADD COLUMN book_edition TEXT",
    );
  }
  const entryListColumns = await db.getAllAsync<{ name: string }>(
    "PRAGMA table_info(entry_lists)",
  );
  if (!entryListColumns.some((column) => column.name === "sort_order")) {
    await db.execAsync(
      "ALTER TABLE entry_lists ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0",
    );
  }
  if (!existingColumns.has("media_type")) {
    // Convert once to typed lists, using the first ordered member (Anime if empty).
    // Detach mismatched memberships only; never delete their library entries.
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        ALTER TABLE custom_lists ADD COLUMN media_type TEXT NOT NULL DEFAULT 'Anime'
          CHECK (media_type IN (${listMediaTypes}));
        UPDATE custom_lists SET media_type = COALESCE((
          SELECT media_entries.type FROM entry_lists
          JOIN media_entries ON media_entries.id = entry_lists.media_id
          WHERE entry_lists.list_id = custom_lists.id
          ORDER BY entry_lists.sort_order, entry_lists.rowid LIMIT 1
        ), 'Anime');
        DELETE FROM entry_lists WHERE EXISTS (
          SELECT 1 FROM media_entries JOIN custom_lists
          ON custom_lists.id = entry_lists.list_id
          WHERE media_entries.id = entry_lists.media_id
          AND media_entries.type <> custom_lists.media_type
        );
      `);
    });
  }
  const listTable = await db.getFirstAsync<{ sql: string }>(
    "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'custom_lists'",
  );
  if (!listTable?.sql.includes("'TV Show'")) {
    // SQLite cannot widen the CHECK in place. Keep the membership table (and
    // its tie-breaking rowids) untouched while replacing its parent table.
    await db.execAsync("PRAGMA foreign_keys = OFF");
    try {
      await db.withTransactionAsync(async () => {
        await db.execAsync(`
          DROP TRIGGER IF EXISTS entry_list_type_insert;
          DROP TRIGGER IF EXISTS entry_list_type_update;
          DROP TRIGGER IF EXISTS media_entry_type_update;
          CREATE TABLE custom_lists_new ${listSchema};
          INSERT INTO custom_lists_new (id, name, media_type, created_at, description, accent, icon)
            SELECT id, name, media_type, created_at, description, accent, icon FROM custom_lists;
          DROP TABLE custom_lists;
          ALTER TABLE custom_lists_new RENAME TO custom_lists;
        `);
        if (
          (await db.getAllAsync("PRAGMA foreign_key_check(entry_lists)")).length
        )
          throw new Error("List migration would leave invalid memberships.");
        await db.execAsync(listTypeTriggers);
      });
    } finally {
      await db.execAsync("PRAGMA foreign_keys = ON");
    }
  } else {
    await db.execAsync(listTypeTriggers);
  }
}

const listTypeTriggers = `
    CREATE TRIGGER IF NOT EXISTS entry_list_type_insert
    BEFORE INSERT ON entry_lists
    WHEN (SELECT type FROM media_entries WHERE id = NEW.media_id)
      <> (SELECT media_type FROM custom_lists WHERE id = NEW.list_id)
    BEGIN SELECT RAISE(ABORT, 'Lists can only contain their selected media type.'); END;
    CREATE TRIGGER IF NOT EXISTS entry_list_type_update
    BEFORE UPDATE OF media_id, list_id ON entry_lists
    WHEN (SELECT type FROM media_entries WHERE id = NEW.media_id)
      <> (SELECT media_type FROM custom_lists WHERE id = NEW.list_id)
    BEGIN SELECT RAISE(ABORT, 'Lists can only contain their selected media type.'); END;
    CREATE TRIGGER IF NOT EXISTS media_entry_type_update
    BEFORE UPDATE OF type ON media_entries
    WHEN EXISTS (
      SELECT 1 FROM entry_lists JOIN custom_lists ON custom_lists.id = entry_lists.list_id
      WHERE entry_lists.media_id = OLD.id AND custom_lists.media_type <> NEW.type
    )
    BEGIN SELECT RAISE(ABORT, 'Remove incompatible list memberships before changing media type.'); END;
    CREATE TRIGGER IF NOT EXISTS custom_list_type_update
    BEFORE UPDATE OF media_type ON custom_lists WHEN NEW.media_type <> OLD.media_type
    BEGIN SELECT RAISE(ABORT, 'A list media type cannot be changed.'); END;
`;
