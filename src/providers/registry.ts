import {
  getProviderCredential,
  onProviderCredentialChange,
} from "../providerCredentials";
import { BooksAdapter } from "./books";
import { IgdbAdapter } from "./igdb";
import { MdblistAdapter } from "./mdblist";
import { TenraiAdapter, TenraiClient } from "./tenrai";

export const tenrai = new TenraiClient();
const readMdblistKey = () => getProviderCredential("mdblist");

// Keep adapter instances alive across screen mounts so stateful providers can reuse their sessions and queues.
export const catalogAdapters = {
  "mdblist-movie": new MdblistAdapter(readMdblistKey, "movie"),
  "mdblist-show": new MdblistAdapter(readMdblistKey, "show"),
  books: new BooksAdapter(),
  "tenrai-anime": new TenraiAdapter("anime", tenrai),
  "tenrai-manga": new TenraiAdapter("manga", tenrai),
  igdb: new IgdbAdapter(() => getProviderCredential("igdb")),
};

onProviderCredentialChange((id) => {
  if (id === catalogAdapters.igdb.id) catalogAdapters.igdb.clearSession();
});
