import { type CatalogResult, discoverySourceKey } from "./catalog";
import { loadDiscovery } from "./discovery";
import type { MediaEntry } from "./model";
import { readRelatedTitles } from "./providers/tenrai";

export function relatedTitlePath(
  title: Pick<MediaEntry, "type" | "sourceUrl">,
) {
  const match = /^tenrai:(anime|manga):([1-9]\d*)$/.exec(
    discoverySourceKey(title),
  );
  return match ? `${match[1]}/${match[2]}/relations?sfw=true` : "";
}

export function getRelatedTitles(path: string, signal: AbortSignal) {
  return loadDiscovery(path, readRelatedTitles, signal, undefined, {
    freshFor: 24 * 60 * 60 * 1000,
  });
}

export function findSavedRelatedTitle(
  title: CatalogResult,
  entries: readonly MediaEntry[],
) {
  const key = discoverySourceKey(title);
  return key
    ? entries.find((entry) => discoverySourceKey(entry) === key)
    : undefined;
}
