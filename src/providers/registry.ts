import {
  getProviderCredential,
  onProviderCredentialChange,
} from "../providerCredentials";
import { BooksAdapter } from "./books";
import { IgdbAdapter } from "./igdb";
import { TenraiAdapter, TenraiClient } from "./tenrai";
import { TmdbAdapter } from "./tmdb";

export const tenrai = new TenraiClient();
const readTmdbToken = () => getProviderCredential("tmdb");

// Keep adapter instances alive across screen mounts so stateful providers can reuse their sessions and queues.
export const catalogAdapters = {
  "tmdb-movie": new TmdbAdapter(readTmdbToken, "movie"),
  "tmdb-tv": new TmdbAdapter(readTmdbToken, "tv"),
  books: new BooksAdapter(),
  "tenrai-anime": new TenraiAdapter("anime", tenrai),
  "tenrai-manga": new TenraiAdapter("manga", tenrai),
  igdb: new IgdbAdapter(() => getProviderCredential("igdb")),
};

onProviderCredentialChange((id) => {
  if (id === catalogAdapters.igdb.id) catalogAdapters.igdb.clearSession();
});
