/**
 * What the line under a Buy button says, from what the store page said and the settings: the
 * license sentence, the optional rental count, the optional link to a copy you keep, and the two
 * sentences behind "Why?". The words themselves, by language, are in `line-words.ts`.
 */
import { type LineLanguage, type LineWords, wordsIn } from "./line-words.ts";
import { rentalsPerPurchase } from "./money.ts";
import type { Settings } from "./settings.ts";
import { STORE_OWNERS } from "./store-ids.ts";
import type { PageReading } from "./stores.ts";

/** A link the line offers, with words that say where it goes. */
export interface CopyLink {
  readonly words: string;
  readonly address: string;
}

/** The line, as the content script draws it. */
export interface LabelView {
  /** The language of the words, for the line's `lang`. */
  readonly language: LineLanguage;
  /** "license" for an item the store can revoke; "drm-free" for one sold without DRM. */
  readonly tone: "license" | "drm-free";
  /** The bold start of the line. */
  readonly lead: string;
  /** The rest of the first sentence. */
  readonly body: string;
  /** "Buying costs about 4 rentals.", or null. */
  readonly rentals: string | null;
  readonly copyLink: CopyLink | null;
  /** "Why?", the button's word. */
  readonly whyWord: string;
  /** The explanation the button opens. */
  readonly why: string;
}

/** GOG's shops in the line's languages; it sends any other code to a "not found" page. */
const GOG_LANGUAGES: readonly LineLanguage[] = ["en", "de", "es", "fr"];

/** A search for the title where DRM-free copies are sold, by kind; films have no such store. */
function copyLinkFor(
  { kind, storeId, title }: PageReading,
  language: LineLanguage,
  words: LineWords,
): CopyLink | null {
  const query = encodeURIComponent(searchTitle(title ?? ""));
  if (query === "") {
    return null;
  }
  switch (kind) {
    case "game": {
      // GOG sells for computers only.
      const isConsole = storeId === "playstation" || storeId === "xbox";
      const shopLanguage = GOG_LANGUAGES.includes(language) ? language : "en";
      return {
        words: isConsole ? words.lookForPcOn("GOG") : words.lookOn("GOG"),
        address: `https://www.gog.com/${shopLanguage}/games?query=${query}`,
      };
    }
    case "ebook":
      // Not every ebook there is DRM-free, but its results say which are.
      return {
        words: words.lookOn("Bookshop.org"),
        address: `https://bookshop.org/search?keywords=${query}&format=ebook`,
      };
    case "audiobook":
      return {
        words: words.lookOn("Libro.fm"),
        address: `https://libro.fm/search?q=${query}`,
      };
    case "film":
      return null;
  }
}

/** Long store titles carry edition words that spoil a search on another store. */
const EDITION_WORDS =
  /\s*[([][^)\]]*\b(edition|unabridged|abridged|pc|mac|windows|xbox|ps4|ps5)\b[^)\]]*[)\]]\s*/gi;

/** A book's place in its series, "(The Example Saga Book 2)", or a game's consoles, at the end. */
const TRAILING_SERIES_OR_CONSOLE =
  /(?<=\S)\s*(?:\([^()]*(?:\b(?:book|vol\.?|volume|series|saga|trilogy)\b|\d)[^()]*\)|\bPS[45](?:\s*(?:&|and|\/)\s*PS[45])*)\s*$/i;

/** The longest title worth searching for; a page could hold one of any length. */
const LONGEST_TITLE = 200;

/** Half of a character, which no address can carry. */
const LONE_SURROGATES = /\p{Surrogate}/gu;

/**
 * The title as another store would know it: without edition words, a series or consoles, and anything after a colon
 * or dash that names a series or subtitle.
 *
 * @param title - The store's title.
 * @returns The shorter title.
 */
export function searchTitle(title: string): string {
  const wholeTitle = title.trim().slice(0, LONGEST_TITLE).replace(LONE_SURROGATES, "");
  const withoutEdition = wholeTitle.replace(EDITION_WORDS, " ").trim();
  const [mainPart = withoutEdition] = withoutEdition.split(/\s+[-–—:]\s+|:\s+/);
  return mainPart
    .replace(TRAILING_SERIES_OR_CONSOLE, "")
    .replace(/[™®©]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Say what the line shows.
 *
 * @param reading - What the store page said.
 * @param settings - The settings.
 * @param language - The language to say it in.
 * @returns The line.
 */
export function labelView(
  reading: PageReading,
  settings: Settings,
  language: LineLanguage = "en",
): LabelView {
  const words = wordsIn(language);
  const owner = STORE_OWNERS[reading.storeId];
  if (reading.isDrmFree) {
    return {
      language,
      tone: "drm-free",
      lead: words.drmFree,
      body: words.mayDownload(owner),
      rentals: null,
      copyLink: null,
      whyWord: words.why,
      why: words.drmFreeMeaning,
    };
  }
  const rentals = settings.showRentals
    ? rentalsPerPurchase(reading.buyPrice, reading.rentPrice)
    : null;
  return {
    language,
    tone: "license",
    lead: words.license,
    body: words.canTake(owner),
    rentals: rentals === null ? null : words.rentals(rentals),
    copyLink: settings.showCopyLinks ? copyLinkFor(reading, language, words) : null,
    whyWord: words.why,
    why: `${words.meaning[reading.kind](owner)} ${words.whatHappened[reading.kind]}`,
  };
}
