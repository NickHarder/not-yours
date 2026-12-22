/**
 * The store rules: which addresses Not Yours reads, how it tells a page sells a digital item, where
 * its Buy button is and what the button and its rental sibling cost. Buttons are found by their own
 * words inside the store's purchase area, so a redesign moves the line rather than breaking it, and
 * when nothing matches nothing is drawn: a wrong line is worse than none.
 *
 * Pure DOM reading: no `chrome`, no network. The content script passes its layout tests; the unit
 * tests mostly pass none, since their pages have no layout.
 */
import { lastMoneyIn, type Money, moneyIn, saysFree } from "./money.ts";
import type { StoreId } from "./store-ids.ts";

/** What is being sold, which decides the explanation and the copy-you-keep link. */
export type ItemKind = "game" | "film" | "ebook" | "audiobook";

/** What a store page says, read by its rule. */
export interface PageReading {
  readonly storeId: StoreId;
  readonly kind: ItemKind;
  /** The item's title, for the copy-you-keep search; null when the page has none. */
  readonly title: string | null;
  /** The Buy button, which the line must stay clear of. */
  readonly button: Element;
  /** The element the line goes right after. */
  readonly anchor: Element;
  readonly buyPrice: Money | null;
  readonly rentPrice: Money | null;
  /** The store says this item is sold without DRM. */
  readonly isDrmFree: boolean;
}

/** Whether an element is drawn on screen. */
export type VisibilityTest = (element: Element) => boolean;

/** Whether a line put right after an element gets its own row, wide enough to read. */
export type RoomTest = (element: Element) => boolean;

/** What a rule may ask about the page's layout. */
interface Layout {
  readonly isShown: VisibilityTest;
  readonly hasRoomAfter: RoomTest;
}

/** One store's rule. */
interface StoreRule {
  matchesAddress(address: URL): boolean;
  read(document: Document, address: URL, layout: Layout): PageReading | null;
}

/** The element name of Not Yours's own line; anything inside it is never read as the store's. */
export const LABEL_TAG = "not-yours-label";

/** Everything a person can click; `adbl-button` is Audible's own button element. */
const CLICKABLE_SELECTOR =
  'button, a, input[type="submit"], input[type="button"], [role="button"], [role="link"], adbl-button';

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
  clickableSelector: string = CLICKABLE_SELECTOR,
): Element[] {
  const found: Element[] = [];
  for (const root of roots) {
    for (const element of root.querySelectorAll(clickableSelector)) {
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

/** The purchase areas to search: what the first selector that finds anything finds. */
function searchRoots(document: Document, scopeSelectors: readonly string[]): Element[] {
  for (const selector of scopeSelectors) {
    const scoped = [...document.querySelectorAll(selector)];
    if (scoped.length > 0) {
      return scoped;
    }
  }
  return [];
}

/** How far out from the purchase area the line may go before it would read as something else's. */
const MOST_STEPS_OUTWARD = 12;

/**
 * Where the line goes: after the purchase area, or after the nearest element around it that leaves
 * the line a row of its own. Stores lay buttons out side by side in narrow boxes, where a line
 * would be squeezed or would push a button aside.
 */
function placeFor(purchaseArea: Element, hasRoomAfter: RoomTest): Element | null {
  let place: Element | null = purchaseArea;
  for (let steps = 0; place !== null && steps <= MOST_STEPS_OUTWARD; steps += 1) {
    if (place === place.ownerDocument.body) {
      return null;
    }
    if (hasRoomAfter(place)) {
      return place;
    }
    place = place.parentElement;
  }
  return null;
}

/** The smallest element that holds both, or the first when there is no second. */
function smallestAround(first: Element, second: Element | undefined): Element {
  let around: Element | null = first;
  while (second !== undefined && around !== null && !around.contains(second)) {
    around = around.parentElement;
  }
  return around ?? first;
}

/** A host name, without a leading "www.". */
function bareHost(address: URL): string {
  return address.hostname.replace(/^www\./, "");
}

/** Words that mark a button as something other than buying for yourself. */
const NOT_A_PURCHASE =
  /\b(gift|for others|wish ?list|sample|preview|trailer|free trial|try for)\b|geschenk|cadeau|regal|presente|ギフト|선물/i;

/**
 * "Buy" and "Rent" as the stores' buttons say them, in the languages read on their live pages. They
 * stand anywhere among the button's words ("Für 7,99 $ kaufen"), so they are used only where the
 * store writes the price on the button, or inside its purchase area.
 */
const BUY_WORDS =
  /(?<!\p{L})(buy|kaufen|acheter|comprar|acquista|kopen|köp|kup|satın al)(?!\p{L})|購入|購買|구매/iu;
const RENT_WORDS =
  /(?<!\p{L})(rent|ausleihen|leihen|louer|alquilar|alugar|noleggia|huren|hyr|wypożycz|kirala)(?!\p{L})|レンタル|租借|대여/iu;

/** Google Play names the format on a book's button, and no "Buy": "$13.99 $2.99 Ebook". */
const BOOK_WORDS =
  /(?<!\p{L})(e-?book|e-boek|audiobook|hörbuch|livre audio|audiolibro|audiolivro|audioboek)(?!\p{L})|電子書籍|오디오북|オーディオブック/iu;

/** The picture quality a film button names; "4K" and "UHD" are the same one. */
function qualityIn(words: string): string | null {
  const quality = /\b(SD|HD|UHD|4K)(?![a-z])/.exec(words)?.[1] ?? null;
  return quality === "4K" ? "UHD" : quality;
}

/** How a button-row store is read: its buttons sit together in a purchase area. */
interface ButtonRowStore {
  readonly id: StoreId;
  readonly hosts: readonly string[];
  readonly pathFits: (path: string) => boolean;
  readonly kindOf: (address: URL) => ItemKind;
  /** Where the purchase buttons are, most specific first; none found means no line. */
  readonly scopeSelectors: readonly string[];
  /** What to look for there, when it is narrower than everything a person can click. */
  readonly clickableSelector?: string;
  readonly buyWords: RegExp;
  readonly rentWords: RegExp | null;
  /** The store writes the price on the button, so "Buy Tickets" in its menu is not a Buy button. */
  readonly priceIsOnButton: boolean;
  /** The purchase area the line goes after; none found means the smallest box around the buttons. */
  readonly anchorSelectors: readonly string[];
  readonly titleSelectors: readonly string[];
  /** Where the price is, inside the purchase area, when it isn't on the button. */
  readonly priceSelectors: readonly string[];
  /** The store's own words for an ebook without DRM, or null when it has none. */
  readonly drmFreeWords: RegExp | null;
}

/** The rule for a button-row store. */
function buttonRowRule(store: ButtonRowStore): StoreRule {
  return {
    matchesAddress: (address) =>
      store.hosts.includes(bareHost(address)) && store.pathFits(address.pathname),
    read(document, address, layout) {
      const roots = searchRoots(document, store.scopeSelectors);
      const purchaseOnly = (pattern: RegExp) => (words: string) =>
        pattern.test(words) &&
        !NOT_A_PURCHASE.test(words) &&
        (!store.priceIsOnButton || moneyIn(words) !== null);
      const find = (pattern: RegExp): Element[] =>
        buttonsMatching(roots, purchaseOnly(pattern), layout.isShown, store.clickableSelector);
      const [buyButton] = find(store.buyWords);
      if (buyButton === undefined) {
        return null;
      }
      const buyWords = wordsOf(buyButton);
      const rentButtons = store.rentWords === null ? [] : find(store.rentWords);
      const rentButton =
        rentButtons.find((button) => qualityIn(wordsOf(button)) === qualityIn(buyWords)) ??
        rentButtons[0];
      const purchaseArea =
        closestOf(buyButton, store.anchorSelectors) ?? smallestAround(buyButton, rentButton);
      const priceNear = wordsAt(purchaseArea, store.priceSelectors) ?? "";
      const anchor = placeFor(purchaseArea, layout.hasRoomAfter);
      if (anchor === null || saysFree(buyWords) || saysFree(priceNear)) {
        return null;
      }
      const kind = store.kindOf(address);
      return {
        storeId: store.id,
        kind,
        title: wordsAt(document, store.titleSelectors),
        button: buyButton,
        anchor,
        buyPrice: lastMoneyIn(buyWords) ?? moneyIn(priceNear),
        rentPrice: rentButton === undefined ? null : lastMoneyIn(wordsOf(rentButton)),
        isDrmFree:
          kind === "ebook" &&
          store.drmFreeWords !== null &&
          store.drmFreeWords.test(document.body.textContent ?? ""),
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

/** Whether a Steam purchase box asks for money: its price in cents, or else its price in words. */
function steamBoxIsPaid(box: Element, buyPrice: Money | null): boolean {
  const cents = box.querySelector("[data-price-final]")?.getAttribute("data-price-final");
  return cents === null || cents === undefined ? buyPrice !== null : Number(cents) > 0;
}

/** Steam: one line after the game's own purchase box, whatever language the store is in. */
const STEAM_RULE: StoreRule = {
  matchesAddress: (address) =>
    bareHost(address) === "store.steampowered.com" &&
    /^\/(app|sub|bundle)\//.test(address.pathname),
  read(document, _address, { isShown, hasRoomAfter }) {
    // A Steam Controller is a thing in a box, and yours.
    if (/\bhardware\b/i.test(wordsAt(document, [".breadcrumbs"]) ?? "")) {
      return null;
    }
    for (const box of document.querySelectorAll(".game_area_purchase_game")) {
      if (box.matches(".game_area_purchase_game_dropdown_subscription")) {
        continue;
      }
      const button = [...box.querySelectorAll(".btn_addtocart a, .btn_addtocart button")].find(
        isShown,
      );
      const buyPrice = moneyIn(
        wordsAt(box, [".discount_final_price", ".game_purchase_price"]) ?? "",
      );
      // A free game costs nothing to lose: no line.
      if (button === undefined || !steamBoxIsPaid(box, buyPrice)) {
        continue;
      }
      const anchor = placeFor(box, hasRoomAfter);
      if (anchor === null) {
        return null;
      }
      return {
        storeId: "steam",
        kind: "game",
        // A bundle's name finds nothing on another store.
        title: wordsAt(document, ["#appHubAppName", ".apphub_AppName"]),
        button,
        anchor,
        buyPrice,
        rentPrice: null,
        isDrmFree: false,
      };
    }
    return null;
  },
};

/** The format an Amazon book page shows, in its older and its newer layout. */
function amazonFormat(document: Document): string {
  const byline = wordsAt(document, ["#bylineInfo"]) ?? "";
  return (
    [
      "#productSubtitle",
      "#productBinding",
      "#tmmSwatches .selected",
      "#tmmSwatches .a-button-selected",
      "#tmm-grid-swatch-KINDLE.selected",
      "#inline-twister-row-media_format .a-button-selected",
    ]
      .map((selector) => wordsAt(document, [selector]) ?? "")
      // "by Andy Weir (Author) Format: Kindle Edition"; before it, a publisher may be "Audible Studios".
      .concat(/\bFormato?: (.*)$/.exec(byline)?.[1] ?? "")
      .join(" ")
  );
}

/** Amazon's product pages: Kindle books and Audible audiobooks, never print, music or video. */
const AMAZON_BOOKS_RULE: StoreRule = {
  matchesAddress: (address) =>
    bareHost(address) === "amazon.com" &&
    /\/(dp|gp\/product|gp\/aw\/d)\//.test(address.pathname) &&
    !address.pathname.startsWith("/gp/video"),
  read(document, _address, { isShown, hasRoomAfter }) {
    const format = amazonFormat(document);
    const kind: ItemKind | null = /audible|audiobook|audiolibro/i.test(format)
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
        /^buy now with 1-click\b|^buy with 1-click\b|^buy now\b|^buy for\b|^comprar (ahora|en 1-clic)\b/i.test(
          words,
        ) && !NOT_A_PURCHASE.test(words),
      isShown,
    );
    // Other wordings ("Pre-order with 1-Click") keep the button's id.
    const byId = document.getElementById("one-click-button");
    const oneClick = buyButton ?? (byId !== null && isShown(byId) ? byId : null);
    if (oneClick === null) {
      return null;
    }
    const purchaseArea = closestOf(oneClick, ["form", ".a-button-stack", "#buyOneClick"]);
    const anchor = placeFor(purchaseArea ?? oneClick, hasRoomAfter);
    const priceWords =
      wordsAt(document, [
        "#kindle-price",
        "#buybox .apex-pricetopay-accessibility-label",
        "#audibleCashAccordionRow .adbl_bb_pay_price",
        "#tmmSwatches .selected .slot-price",
        "#corePriceDisplay_desktop_feature_div .a-offscreen",
        ".kindle-price .a-color-price",
      ]) ?? "";
    if (anchor === null || saysFree(priceWords)) {
      return null;
    }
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
      button: oneClick,
      anchor,
      buyPrice: lastMoneyIn(wordsOf(oneClick)) ?? moneyIn(priceWords),
      rentPrice: null,
      isDrmFree: kind === "ebook" && saysDrmFree(descriptionWords),
    };
  },
};

/** "Subscribe" on PlayStation's button: PlayStation Plus is a subscription, sold as one. */
const SUBSCRIBE_WORDS = /subscri|abonn|abbon|suscri|assin|subskry|購読|구독|訂閱/i;

/**
 * PlayStation, in any language: the chosen offer has a price, where a subscription's offer says
 * "Included" and a free game's says "Free".
 */
const PLAYSTATION_RULE: StoreRule = {
  matchesAddress: (address) =>
    bareHost(address) === "store.playstation.com" && /\/(product|concept)\//.test(address.pathname),
  read(document, _address, { isShown, hasRoomAfter }) {
    const area = document.querySelector('[data-qa="mfeCtaMain"]');
    const button = area?.querySelector('[data-qa="mfeCtaMain#cta#action"]') ?? null;
    if (area === null || button === null || !isShown(button)) {
      return null;
    }
    const chosen = [...area.querySelectorAll<HTMLInputElement>('input[type="radio"]')].findIndex(
      (offer) => offer.checked,
    );
    const price = area.querySelector(
      `[data-qa="mfeCtaMain#offer${Math.max(0, chosen)}#finalPrice"]`,
    );
    const buyPrice = price === null ? null : moneyIn(wordsOf(price));
    const anchor = placeFor(area, hasRoomAfter);
    if (buyPrice === null || anchor === null || SUBSCRIBE_WORDS.test(wordsOf(button))) {
      return null;
    }
    return {
      storeId: "playstation",
      kind: "game",
      title: wordsAt(document, ['[data-qa="mfe-game-title#name"]', "h1"]),
      button,
      anchor,
      buyPrice,
      rentPrice: null,
      isDrmFree: false,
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
      '[class*="action-box"]',
      '[data-testid="dv-action-box"]',
      '[data-automation-id="action-box"]',
      "main",
    ],
    buyWords: BUY_WORDS,
    rentWords: RENT_WORDS,
    priceIsOnButton: true,
    anchorSelectors: [
      '[data-testid="dv-action-box"]',
      '[data-automation-id="action-box"]',
      '[class*="action-box"]',
    ],
    titleSelectors: ['[data-automation-id="title"]', "h1"],
    priceSelectors: [],
    drmFreeWords: null,
  }),
  buttonRowRule({
    id: "google-play",
    hosts: ["play.google.com"],
    pathFits: (path) => /^\/store\/(movies|books|audiobooks|tv)\/details/.test(path),
    kindOf: (address) =>
      address.pathname.startsWith("/store/books")
        ? "ebook"
        : address.pathname.startsWith("/store/audiobooks")
          ? "audiobook"
          : "film",
    scopeSelectors: ["body"],
    // The page's own purchase buttons; every title it suggests is a link with a price.
    clickableSelector: "button",
    buyWords: new RegExp(`${BUY_WORDS.source}|${BOOK_WORDS.source}`, "iu"),
    rentWords: RENT_WORDS,
    priceIsOnButton: true,
    anchorSelectors: [],
    titleSelectors: ['h1[itemprop="name"]', "h1"],
    priceSelectors: [],
    drmFreeWords: /\bcontent is DRM[- ]free\b/i,
  }),
  buttonRowRule({
    id: "fandango",
    hosts: ["athome.fandango.com"],
    pathFits: (path) => /\/details\//.test(path),
    kindOf: () => "film",
    scopeSelectors: ["main", "body"],
    buyWords: /^(buy|own)\b/i,
    rentWords: /^rent\b/i,
    priceIsOnButton: true,
    anchorSelectors: [],
    titleSelectors: ["h1"],
    priceSelectors: [],
    drmFreeWords: null,
  }),
  PLAYSTATION_RULE,
  buttonRowRule({
    id: "xbox",
    hosts: ["xbox.com"],
    // Game Pass is a subscription, sold as one.
    pathFits: (path) => /\/games\/store\/(?!([\w-]*-)?game-pass)/.test(path),
    kindOf: () => "game",
    scopeSelectors: ['[class*="ProductActionsPanel"]', '[class*="PurchaseButton"]'],
    buyWords: new RegExp(`^(pre-?order|add to (cart|basket))\\b|${BUY_WORDS.source}`, "iu"),
    rentWords: null,
    priceIsOnButton: false,
    anchorSelectors: ['[class*="ProductActionsPanel"]'],
    titleSelectors: ["h1"],
    priceSelectors: ['[class*="Price-module__boldText"]', '[class*="Price"]'],
    drmFreeWords: null,
  }),
  buttonRowRule({
    id: "audible",
    hosts: ["audible.com"],
    pathFits: (path) => path.startsWith("/pd/"),
    kindOf: () => "audiobook",
    scopeSelectors: ["#adbl-buy-box", "#adbl-buybox-area", '[class*="buybox"]'],
    buyWords: /^(buy|pre-?order) (now )?(for|with)\b|^(buy|pre-?order)( now)?$/i,
    rentWords: null,
    priceIsOnButton: false,
    anchorSelectors: ["form"],
    titleSelectors: ["h1"],
    priceSelectors: [],
    drmFreeWords: null,
  }),
];

/**
 * Read a store page: which store, what it sells, where the line goes. Null for any page that is
 * not a store's page for a paid digital item with a Buy button on screen.
 *
 * @param document - The page.
 * @param address - The page's address.
 * @param isShown - Whether an element is drawn; the content script tests layout.
 * @param hasRoomAfter - Whether a line after an element gets a readable row of its own.
 * @returns What the page says, or null.
 */
export function readStorePage(
  document: Document,
  address: string,
  isShown: VisibilityTest = () => true,
  hasRoomAfter: RoomTest = () => true,
): PageReading | null {
  let parsed: URL;
  try {
    parsed = new URL(address);
  } catch {
    return null;
  }
  for (const rule of STORE_RULES) {
    if (rule.matchesAddress(parsed)) {
      const reading = rule.read(document, parsed, { isShown, hasRoomAfter });
      if (reading !== null) {
        return reading;
      }
    }
  }
  return null;
}
