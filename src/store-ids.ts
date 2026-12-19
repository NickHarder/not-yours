/**
 * The stores Not Yours covers, by id, with the names the popup and the line use. The rules that
 * read each store's pages are in `stores.ts`; this list has no DOM in it, so the settings and the
 * popup can share it.
 */

/** Every store's id, in the order the popup lists them. */
export const STORE_IDS = [
  "kindle",
  "audible",
  "prime-video",
  "apple-tv",
  "google-play",
  "fandango",
  "steam",
  "playstation",
  "xbox",
] as const;

/** One store's id. */
export type StoreId = (typeof STORE_IDS)[number];

/** Each store's name, as people know it. */
export const STORE_NAMES: Readonly<Record<StoreId, string>> = {
  kindle: "Kindle",
  audible: "Audible",
  "prime-video": "Prime Video",
  "apple-tv": "Apple TV",
  "google-play": "Google Play",
  fandango: "Fandango at Home",
  steam: "Steam",
  playstation: "PlayStation Store",
  xbox: "Xbox",
};

/** Who can take the item back: the company behind each store, for the line's second sentence. */
export const STORE_OWNERS: Readonly<Record<StoreId, string>> = {
  kindle: "Amazon",
  audible: "Audible",
  "prime-video": "Amazon",
  "apple-tv": "Apple",
  "google-play": "Google",
  fandango: "Fandango",
  steam: "Steam",
  playstation: "PlayStation",
  xbox: "Microsoft",
};
