/**
 * What the line under a Buy button says, from what the store page said and the settings: the
 * license sentence, the optional rental count, the optional link to a copy you keep, and the two
 * sentences behind "Why?". Plain facts in the store's own terms; no exclamation marks.
 */
import { rentalsPerPurchase } from "./money.ts";
import type { Settings } from "./settings.ts";
import { STORE_OWNERS, type StoreId } from "./store-ids.ts";
import type { ItemKind, PageReading } from "./stores.ts";

/** A link the line offers, with words that say where it goes. */
export interface CopyLink {
  readonly words: string;
  readonly address: string;
}

/** The line, as the content script draws it. */
export interface LabelView {
  /** "license" for an item the store can revoke; "drm-free" for one sold without DRM. */
  readonly tone: "license" | "drm-free";
  /** The bold start of the line. */
  readonly lead: string;
  /** The rest of the first sentence. */
  readonly body: string;
  /** "Buying costs about 4 rentals.", or null. */
  readonly rentals: string | null;
  readonly copyLink: CopyLink | null;
  /** The explanation "Why?" opens. */
  readonly why: string;
}

/** What each kind of item lets you do, for the explanation. */
const RIGHT_TO: Readonly<Record<ItemKind, string>> = {
  game: "play it",
  film: "watch it",
  ebook: "read it",
  audiobook: "listen to it",
};

/** A real case of each kind leaving people's libraries, with its year. */
const WHAT_HAPPENED: Readonly<Record<ItemKind, string>> = {
  game: "Ubisoft took The Crew out of owners' libraries in 2024, after shutting its servers.",
  film: "In September 2026, 551 films and series left PlayStation libraries in parts of Europe when a studio deal ended, bought ones included.",
  ebook:
    "In 2025 Amazon stopped letting people save their Kindle books to a computer. Only books sold without DRM can be saved now.",
  audiobook:
    "Most stores' audiobooks play only in their own app, so you can't keep a copy outside it.",
};

/** A search for the title where DRM-free copies are sold, by kind; films have no such store. */
function copyLinkFor(kind: ItemKind, storeId: StoreId, title: string): CopyLink | null {
  if (title === "") {
    return null;
  }
  const query = encodeURIComponent(title);
  switch (kind) {
    case "game":
      return {
        // GOG sells for computers only.
        words:
          storeId === "playstation" || storeId === "xbox"
            ? "Look for a DRM-free PC copy on GOG"
            : "Look for a DRM-free copy on GOG",
        address: `https://www.gog.com/en/games?query=${query}`,
      };
    case "ebook":
      return {
        words: "Look for a DRM-free copy on ebooks.com",
        address: `https://www.ebooks.com/en-us/searchapp/searchresults.net?term=${query}`,
      };
    case "audiobook":
      return {
        words: "Look for a DRM-free copy on Libro.fm",
        address: `https://libro.fm/search?q=${query}`,
      };
    case "film":
      return null;
  }
}

/** Long store titles carry edition words that spoil a search on another store. */
const EDITION_WORDS =
  /\s*[([][^)\]]*\b(edition|unabridged|abridged|pc|mac|windows|xbox|ps4|ps5)\b[^)\]]*[)\]]\s*/gi;

/**
 * The title as another store would know it: without edition words and anything after a colon
 * or dash that names a series or subtitle.
 *
 * @param title - The store's title.
 * @returns The shorter title.
 */
export function searchTitle(title: string): string {
  const withoutEdition = title.replace(EDITION_WORDS, " ").trim();
  const [mainPart = withoutEdition] = withoutEdition.split(/\s+[-–—:]\s+|:\s+/);
  return mainPart.replace(/[™®©]/g, "").replace(/\s+/g, " ").trim();
}

/**
 * Say what the line shows.
 *
 * @param reading - What the store page said.
 * @param settings - The settings.
 * @returns The line.
 */
export function labelView(reading: PageReading, settings: Settings): LabelView {
  const owner = STORE_OWNERS[reading.storeId];
  if (reading.isDrmFree) {
    return {
      tone: "drm-free",
      lead: "Sold without DRM.",
      body: `The publisher asked for it. ${owner} may let you download a copy to keep.`,
      rentals: null,
      copyLink: null,
      why: "DRM locks a book to one store's apps. Without it, a copy you download is yours to read anywhere, even if the store changes its terms.",
    };
  }
  const rentals = settings.showRentals
    ? rentalsPerPurchase(reading.buyPrice, reading.rentPrice)
    : null;
  return {
    tone: "license",
    lead: "License, not a copy.",
    body: `${owner} can take this from your library.`,
    rentals: rentals === null ? null : `Buying costs about ${rentals} rentals.`,
    copyLink: settings.showCopyLinks
      ? copyLinkFor(reading.kind, reading.storeId, searchTitle(reading.title ?? ""))
      : null,
    why: `Buy here means a license to ${RIGHT_TO[reading.kind]} in ${owner}'s apps, for as long as ${owner} keeps the rights. ${WHAT_HAPPENED[reading.kind]}`,
  };
}
