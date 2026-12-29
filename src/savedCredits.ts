import { type CreatorCredit, mergeCreatorCredits } from "./catalog";
import { loadAdditionalCredits } from "./creatorWorks";
import { catalogAdapters } from "./providers/registry";
import {
  readDiscoveryCache,
  writeDiscoveryCache,
} from "./repositories/discoveryCache";

// Credits belong to the provider's title, independently of the editable creator
// field. Use the same source identity for previews, old imports and restores.
function cacheKey(sourceKey: string) {
  return `title-credits/v1/${sourceKey}`;
}

function validCredit(key: string, value: unknown): value is CreatorCredit {
  if (!value || typeof value !== "object") return false;
  const { source, id, name, roles } = value as Partial<CreatorCredit>;
  if (
    typeof id !== "string" ||
    typeof name !== "string" ||
    !name.trim() ||
    !Array.isArray(roles) ||
    !roles.length ||
    !roles.every((role) => typeof role === "string" && role.trim())
  )
    return false;
  if (key.startsWith("openlibrary:"))
    return source === "openlibrary" && /^OL\d+A$/.test(id);
  if (!/^[1-9]\d*$/.test(id)) return false;
  if (key.startsWith("igdb:"))
    return (
      source === "igdb" &&
      roles.every((role) => role === "Developer" || role === "Publisher")
    );
  if (key.startsWith("tenrai:manga:")) return source === "tenrai-manga";
  return (
    key.startsWith("tenrai:anime:") &&
    (source === "tenrai-studio" || source === "tenrai-director")
  );
}

export async function cachedCredits(key: string): Promise<CreatorCredit[]> {
  const cached = await readDiscoveryCache(cacheKey(key)).catch(() => null);
  const credits = cached?.response?.credits;
  return Array.isArray(credits) &&
    credits.every((item) => validCredit(key, item))
    ? credits
    : [];
}

export async function rememberCredits(key: string, credits: CreatorCredit[]) {
  if (
    !key ||
    !credits.length ||
    !credits.every((item) => validCredit(key, item))
  )
    return;
  await writeDiscoveryCache(cacheKey(key), { credits }, Date.now()).catch(
    () => undefined,
  );
}

export async function findCredits(
  key: string,
  signal: AbortSignal,
  onLookup: () => void,
) {
  const cached = await cachedCredits(key);
  if (signal.aborted || cached.length) return cached;

  onLookup();
  let credits: CreatorCredit[];
  if (key.startsWith("openlibrary:")) {
    const authors = await catalogAdapters.books.workAuthors(
      { id: key, adapterId: "books" },
      signal,
    );
    if (!authors.complete && !authors.credits.length)
      throw new Error("Could not load Open Library authors. Try again.");
    credits = authors.credits;
  } else if (key.startsWith("igdb:")) {
    credits = await catalogAdapters.igdb.creditsForSlug(
      key.slice("igdb:".length),
      signal,
    );
  } else {
    const adapter = key.startsWith("tenrai:anime:")
      ? "tenrai-anime"
      : key.startsWith("tenrai:manga:")
        ? "tenrai-manga"
        : null;
    if (!adapter) throw new Error("Unsupported creator source.");
    const title = await catalogAdapters[adapter].details(
      { id: key, adapterId: adapter },
      signal,
    );
    const extra = await loadAdditionalCredits(title, signal).catch((error) => {
      if (!title.credits?.length) throw error;
      return [];
    });
    credits = mergeCreatorCredits([...(title.credits ?? []), ...extra]);
  }
  if (signal.aborted) throw new Error("Creator lookup cancelled.");
  await rememberCredits(key, credits);
  return credits;
}
