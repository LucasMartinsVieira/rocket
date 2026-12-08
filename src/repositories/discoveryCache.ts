import { getDatabase } from "../database";

export const weeklyChartMaxAge = 7 * 24 * 60 * 60 * 1000;

export async function readDiscoveryCache(path: string) {
  const db = await getDatabase();
  if (path.startsWith("mdblist/")) {
    // Weekly charts stop being useful after seven days.
    await db.runAsync(
      "DELETE FROM discovery_cache WHERE path GLOB 'mdblist/*' AND fetched_at <= ?",
      Date.now() - weeklyChartMaxAge,
    );
  }
  const cached = await db.getFirstAsync<{
    response: string;
    fetchedAt: number;
  }>(
    "SELECT response, fetched_at AS fetchedAt FROM discovery_cache WHERE path = ?",
    path,
  );
  if (!cached) return null;
  return {
    response: JSON.parse(cached.response) as Record<string, unknown>,
    fetchedAt: cached.fetchedAt,
  };
}

export async function writeDiscoveryCache(
  path: string,
  response: Record<string, unknown>,
  fetchedAt: number,
) {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO discovery_cache (path, response, fetched_at) VALUES (?, ?, ?)
     ON CONFLICT(path) DO UPDATE SET response = excluded.response, fetched_at = excluded.fetched_at`,
    path,
    JSON.stringify(response),
    fetchedAt,
  );
  await db.runAsync(
    `DELETE FROM discovery_cache WHERE path IN (
       SELECT path FROM discovery_cache ORDER BY fetched_at DESC, rowid DESC LIMIT -1 OFFSET 64
     )`,
  );
}
