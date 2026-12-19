/**
 * The store rules: which addresses Not Yours reads, how it tells a page sells a digital item, where
 * its Buy button is and what the button and its rental sibling cost. Buttons are found by their own
 * words inside the store's purchase area, so a redesign moves the line rather than breaking it, and
 * when nothing matches nothing is drawn: a wrong line is worse than none.
 *
 * Pure DOM reading: no `chrome`, no network. The content script passes a visibility test; the unit
 * tests pass one that sees everything, since their pages have no layout.
 */
import { type Money, moneyIn } from "./money.ts";
import type { StoreId } from "./store-ids.ts";

/** What is being sold, which decides the explanation and the copy-you-keep link. */
export type ItemKind = "game" | "film" | "ebook" | "audiobook";

/** What a store page says, read by its rule. */
export interface PageReading {
  readonly storeId: StoreId;
  readonly kind: ItemKind;
  /** The item's title, for the copy-you-keep search; null when the page has none. */
  readonly title: string | null;
  /** The element the line goes right after. */
  readonly anchor: Element;
  readonly buyPrice: Money | null;
  readonly rentPrice: Money | null;
  /** The store says this item is sold without DRM. */
  readonly isDrmFree: boolean;
}

/** Whether an element is drawn on screen. */
export type VisibilityTest = (element: Element) => boolean;

/** One store's rule. */
interface StoreRule {
  readonly id: StoreId | "amazon-books";
  matchesAddress(address: URL): boolean;
  read(document: Document, address: URL, isShown: VisibilityTest): PageReading | null;
}

/** The element name of Not Yours's own line; anything inside it is never read as the store's. */
export const LABEL_TAG = "not-yours-label";

/** Everything a person can click. */
const CLICKABLE_SELECTOR =
  'button, a, input[type="submit"], input[type="button"], [role="button"], [role="link"]';

/** An element's words as a person or screen reader meets them, whitespace collapsed. */
export function wordsOf(element: Element): string {
  const collapse = (text: string | null | undefined): string =>
    (text ?? "").replace(/\s+/g, " ").trim();
  const shown = collapse(element.textContent);
  if (shown !== "") {
    return shown;
  }
  const label = collapse(element.getAttribute("aria-label"));
  if (label !== "") {
    return label;
  }
  const labelledBy = (element.getAttribute("aria-labelledby") ?? "")
    .split(/\s+/)
    .map((id) => collapse(element.ownerDocument.getElementById(id)?.textContent))
    .filter((text) => text !== "")
    .join(" ");
  if (labelledBy !== "") {
    return labelledBy;
  }
  return element.tagName === "INPUT" ? collapse((element as HTMLInputElement).value) : "";
}

/** The first element any of the selectors finds, in the order given. */
function firstOf(root: ParentNode, selectors: readonly string[]): Element | null {
  for (const selector of selectors) {
    const found = root.querySelector(selector);
    if (found !== null) {
      return found;
    }
  }
  return null;
}

/** The words of the first element any selector finds, or null. */
function wordsAt(root: ParentNode, selectors: readonly string[]): string | null {
  const found = firstOf(root, selectors);
  if (found === null) {
    return null;
  }
  const words = wordsOf(found);
  return words === "" ? null : words;
}

/** The clickable elements under the roots whose words fit, outside Not Yours's own line, shown. */
function buttonsMatching(
  roots: readonly ParentNode[],
  wordsFit: (words: string) => boolean,
  isShown: VisibilityTest,
): Element[] {
  const found: Element[] = [];
  for (const root of roots) {
    for (const element of root.querySelectorAll(CLICKABLE_SELECTOR)) {
      if (found.includes(element) || element.closest(LABEL_TAG) !== null) {
        continue;
      }
      // A link around a button is one control: keep the outermost whose words fit.
      if (found.some((outer) => outer.contains(element))) {
        continue;
      }
      if (wordsFit(wordsOf(element)) && isShown(element)) {
        found.push(element);
      }
    }
  }
  return found;
}

/** The roots to search: the first selector that finds anything, or the whole page. */
function searchRoots(document: Document, scopeSelectors: readonly string[]): ParentNode[] {
  for (const selector of scopeSelectors) {
    const scoped = [...document.querySelectorAll(selector)];
    if (scoped.length > 0) {
      return scoped;
    }
  }
  return [document];
}

/** A host name, without a leading "www.". */
function bareHost(address: URL): string {
  return address.hostname.replace(/^www\./, "");
}

/** Words that mark a button as something other than buying for yourself. */
const NOT_A_PURCHASE =
  /\b(gift|for others|wish ?list|sample|preview|trailer|free trial|try for)\b/i;

/** How a button-row store is read: its buttons sit together in a purchase area. */
interface ButtonRowStore {
  readonly id: StoreId;
  readonly hosts: readonly string[];
  readonly pathFits: (path: string) => boolean;
  readonly kindOf: (address: URL) => ItemKind | null;
  /** Where the purchase buttons are, most specific first; none found means the whole page. */
  readonly scopeSelectors: readonly string[];
  readonly buyWords: RegExp;
  readonly rentWords: RegExp | null;
  /** The container the line goes after, from the Buy button outward; none means the button's parent. */
  readonly anchorSelectors: readonly string[];
  readonly titleSelectors: readonly string[];
  readonly priceSelectors: readonly string[];
}

/** The rule for a button-row store. */
function buttonRowRule(store: ButtonRowStore): StoreRule {
  return {
    id: store.id,
    matchesAddress: (address) =>
      store.hosts.includes(bareHost(address)) && store.pathFits(address.pathname),
    read(document, address, isShown) {
      const kind = store.kindOf(address);
      if (kind === null) {
        return null;
      }
      const roots = searchRoots(document, store.scopeSelectors);
      const purchaseOnly = (pattern: RegExp) => (words: string) =>
        pattern.test(words) && !NOT_A_PURCHASE.test(words);
      const [buyButton] = buttonsMatching(roots, purchaseOnly(store.buyWords), isShown);
      if (buyButton === undefined) {
        return null;
      }
      const rentWords = store.rentWords;
      const [rentButton] =
        rentWords === null ? [] : buttonsMatching(roots, purchaseOnly(rentWords), isShown);
      const anchor =
        closestOf(buyButton, store.anchorSelectors) ?? buyButton.parentElement ?? buyButton;
      const priceNear = wordsAt(anchor, store.priceSelectors);
      return {
        storeId: store.id,
        kind,
        title: wordsAt(document, store.titleSelectors),
        anchor,
        buyPrice: moneyIn(wordsOf(buyButton)) ?? (priceNear === null ? null : moneyIn(priceNear)),
        rentPrice: rentButton === undefined ? null : moneyIn(wordsOf(rentButton)),
        isDrmFree: kind === "ebook" && saysDrmFree(document.body?.textContent ?? ""),
      };
    },
  };
}

/** The nearest ancestor (or the element) that fits any selector, tried in order. */
function closestOf(element: Element, selectors: readonly string[]): Element | null {
  for (const selector of selectors) {
    const found = element.closest(selector);
    if (found !== null) {
      return found;
    }
  }
  return null;
}

/** Words a store uses to say an ebook is sold without DRM. */
const DRM_FREE_WORDS =
  /\b(DRM[- ]free|without (digital rights management|DRM)|no DRM|not DRM[- ]protected)\b/i;

/** Words that undo the above ("not DRM-free"). */
const NOT_DRM_FREE_WORDS = /\bnot DRM[- ]free\b/i;

/**
 * Whether a store's words say an item is sold without DRM.
 *
 * @param words - The page's words.
 * @returns Whether they do.
 */
export function saysDrmFree(words: string): boolean {
  return DRM_FREE_WORDS.test(words) && !NOT_DRM_FREE_WORDS.test(words);
}

/** Steam: one line after the game's own purchase box. */
const STEAM_RULE: StoreRule = {
  id: "steam",
  matchesAddress: (address) =>
    bareHost(address) === "store.steampowered.com" && address.pathname.startsWith("/app/"),
  read(document, _address, isShown) {
    for (const box of document.querySelectorAll(".game_area_purchase_game")) {
      if (box.closest(".game_area_purchase_game_dropdown_subscription") !== null) {
        continue;
      }
      const [button] = buttonsMatching(
        [box],
        (words) => /^(add to cart|buy|purchase|pre-?order)\b/i.test(words),
        isShown,
      );
      const priceWords = wordsAt(box, [
        ".discount_final_price",
        ".game_purchase_price",
        "[data-price-final]",
      ]);
      const buyPrice = priceWords === null ? null : moneyIn(priceWords);
      // A free game is exempt from the law and costs nothing to lose: no line.
      if (button === undefined || buyPrice === null) {
        continue;
      }
      return {
        storeId: "steam",
        kind: "game",
        title: wordsAt(document, ["#appHubAppName", ".apphub_AppName", "h1"]),
        anchor: box,
        buyPrice,
        rentPrice: null,
        isDrmFree: false,
      };
    }
    return null;
  },
};

/** Amazon's product pages: Kindle books and Audible audiobooks, never print, music or video. */
const AMAZON_BOOKS_RULE: StoreRule = {
  id: "amazon-books",
  matchesAddress: (address) =>
    bareHost(address) === "amazon.com" &&
    /\/(dp|gp\/product|gp\/aw\/d)\//.test(address.pathname) &&
    !address.pathname.startsWith("/gp/video"),
  read(document, _address, isShown) {
    const format = [
      "#productSubtitle",
      "#productBinding",
      "#tmmSwatches .selected",
      "#tmmSwatches .a-button-selected",
      "#tmm-grid-swatch-KINDLE.selected",
    ]
      .map((selector) => wordsAt(document, [selector]) ?? "")
      .join(" ");
    const kind: ItemKind | null = /audible|audiobook/i.test(format)
      ? "audiobook"
      : /kindle/i.test(format)
        ? "ebook"
        : null;
    if (kind === null) {
      return null;
    }
    const roots = searchRoots(document, [
      "#rightCol",
      "#buybox",
      "#ebooksBuyBox",
      "#audibleBuyBox",
    ]);
    const [buyButton] = buttonsMatching(
      roots,
      (words) =>
        /^buy now with 1-click\b|^buy with 1-click\b|^buy now\b|^buy for\b/i.test(words) &&
        !NOT_A_PURCHASE.test(words),
      isShown,
    );
    const oneClick = buyButton ?? document.getElementById("one-click-button");
    if (oneClick === null) {
      return null;
    }
    const anchor =
      closestOf(oneClick, ["form", ".a-button-stack", "#buyOneClick"]) ??
      oneClick.parentElement ??
      oneClick;
    const priceWords = wordsAt(document, [
      "#kindle-price",
      "#tmmSwatches .selected .slot-price",
      "#corePriceDisplay_desktop_feature_div .a-offscreen",
      ".kindle-price .a-color-price",
    ]);
    const descriptionWords = [
      "#bookDescription_feature_div",
      "#productDescription",
      "#editorialReviews_feature_div",
      "#detailBullets_feature_div",
      "#detailBulletsWrapper_feature_div",
      "#rich_product_information",
    ]
      .map((selector) => document.querySelector(selector)?.textContent ?? "")
      .join(" ");
    return {
      storeId: kind === "ebook" ? "kindle" : "audible",
      kind,
      title: wordsAt(document, ["#productTitle", "#ebooksProductTitle", "#title"]),
      anchor,
      buyPrice: moneyIn(wordsOf(oneClick)) ?? (priceWords === null ? null : moneyIn(priceWords)),
      rentPrice: null,
      isDrmFree: kind === "ebook" && saysDrmFree(descriptionWords),
    };
  },
};

/** Every rule, in the order an address is tried. */
const STORE_RULES: readonly StoreRule[] = [
  STEAM_RULE,
  AMAZON_BOOKS_RULE,
  buttonRowRule({
    id: "prime-video",
    hosts: ["amazon.com", "primevideo.com"],
    pathFits: (path) => path.startsWith("/gp/video/") || /\/detail\//.test(path),
    kindOf: () => "film",
    scopeSelectors: [
      '[data-testid="dv-action-box"]',
      '[data-automation-id="action-box"]',
      '[data-testid="detail-hero"]',
      "main",
    ],
    buyWords: /^buy\b/i,
    rentWords: /^rent\b/i,
    anchorSelectors: [
      '[data-testid="dv-action-box"]',
      '[data-automation-id="action-box"]',
      '[class*="action-box"]',
    ],
    titleSelectors: ['[data-automation-id="title"]', "h1"],
    priceSelectors: [],
  }),
  buttonRowRule({
    id: "apple-tv",
    hosts: ["tv.apple.com"],
    pathFits: (path) => /\/(movie|show|episode)\//.test(path),
    kindOf: () => "film",
    scopeSelectors: ['[data-testid="product-header"]', ".product-header", "main"],
    buyWords: /^buy\b/i,
    rentWords: /^rent\b/i,
    anchorSelectors: ['[data-testid="button-group"]', ".product-header__buttons", ".button-group"],
    titleSelectors: ['[data-testid="product-title"]', "h1"],
    priceSelectors: [],
  }),
  buttonRowRule({
    id: "google-play",
    hosts: ["play.google.com"],
    pathFits: (path) => /^\/store\/(movies|books|tv)\/details/.test(path),
    kindOf: (address) => (address.pathname.startsWith("/store/books") ? "ebook" : "film"),
    scopeSelectors: ["main", '[role="main"]'],
    buyWords: /\bbuy\b/i,
    rentWords: /\brent\b/i,
    anchorSelectors: [],
    titleSelectors: ['h1[itemprop="name"]', "h1"],
    priceSelectors: [],
  }),
  buttonRowRule({
    id: "fandango",
    hosts: ["athome.fandango.com", "vudu.com"],
    pathFits: (path) => /\/(details|content)\//.test(path),
    kindOf: () => "film",
    scopeSelectors: ["main"],
    buyWords: /^(buy|own)\b/i,
    rentWords: /^rent\b/i,
    anchorSelectors: [],
    titleSelectors: ["h1"],
    priceSelectors: [],
  }),
  buttonRowRule({
    id: "playstation",
    hosts: ["store.playstation.com"],
    pathFits: (path) => /\/(product|concept)\//.test(path),
    kindOf: () => "game",
    scopeSelectors: ['[data-qa^="mfeCtaMain"]', "main"],
    buyWords: /^(add to cart|buy|purchase|pre-?order)\b/i,
    rentWords: null,
    anchorSelectors: ['[data-qa="mfeCtaMain#offer0"]', '[data-qa^="mfeCtaMain#offer"]'],
    titleSelectors: ['[data-qa="mfe-game-title#name"]', "h1"],
    priceSelectors: ['[data-qa$="finalPrice"]'],
  }),
  buttonRowRule({
    id: "xbox",
    hosts: ["xbox.com"],
    pathFits: (path) => /\/games\/store\//.test(path),
    kindOf: () => "game",
    scopeSelectors: ['[class*="ProductActionsPanel"]', '[class*="PurchaseButton"]', "main"],
    buyWords: /^(buy|pre-?order|add to cart)\b/i,
    rentWords: null,
    anchorSelectors: ['[class*="ProductActionsPanel"]'],
    titleSelectors: ["h1"],
    priceSelectors: ['[class*="Price-module__boldText"]', '[class*="Price"]'],
  }),
  buttonRowRule({
    id: "audible",
    hosts: ["audible.com"],
    pathFits: (path) => path.startsWith("/pd/"),
    kindOf: () => "audiobook",
    scopeSelectors: ['[class*="buybox"]', "#adbl-buy-box", "main"],
    buyWords: /^buy (now )?(for|with)\b|^buy now$|^buy$/i,
    rentWords: null,
    anchorSelectors: ["form"],
    titleSelectors: ["h1"],
    priceSelectors: [],
  }),
];

/**
 * Read a store page: which store, what it sells, where the line goes. Null for any page that is
 * not a store's page for a paid digital item with a Buy button on screen.
 *
 * @param document - The page.
 * @param address - The page's address.
 * @param isShown - Whether an element is drawn; the content script tests layout.
 * @returns What the page says, or null.
 */
export function readStorePage(
  document: Document,
  address: string,
  isShown: VisibilityTest = () => true,
): PageReading | null {
  let parsed: URL;
  try {
    parsed = new URL(address);
  } catch {
    return null;
  }
  for (const rule of STORE_RULES) {
    if (rule.matchesAddress(parsed)) {
      const reading = rule.read(document, parsed, isShown);
      if (reading !== null) {
        return reading;
      }
    }
  }
  return null;
}
