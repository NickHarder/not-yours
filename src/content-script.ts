/**
 * The content script, on the stores' pages only. It reads the page with the store's rule
 * (`stores.ts`), and when the page sells a paid digital item it draws one line right after the
 * purchase area, in its own shadow root (`label-view.ts` says what the line says). Many of these
 * stores change pages without loading one, so it reads again when the page changes, and draws only
 * when what it would draw differs from what is there.
 *
 * It keeps nothing, reads nothing it doesn't draw from, and sends nothing anywhere.
 */
import { type LabelView, labelView } from "./label-view.ts";
import { lineLanguageFor } from "./line-words.ts";
import { PAGE_STATUS_QUESTION, type PageStatus } from "./page-status.ts";
import { labelsStore, SETTINGS_KEY, type Settings, settingsFrom } from "./settings.ts";
import type { StoreId } from "./store-ids.ts";
import { LABEL_TAG, readStorePage } from "./stores.ts";

/** How long the page must be still before it is read again, in milliseconds. */
const SETTLE_MILLISECONDS = 400;

/** The longest a page that never stops changing (a carousel, a countdown) goes unread. */
const LONGEST_WAIT_MILLISECONDS = 2000;

/** The narrowest place the line reads well in, in pixels. */
const NARROWEST_LINE_PIXELS = 200;

/** A store that keeps taking the line away gets its way: the most times it is drawn at one address. */
const MOST_DRAWS_PER_ADDRESS = 10;

/**
 * The line's look, in the family's tokens with Not Yours's slate. It carries its own cream
 * ground, so it reads the same on a store's white page and on Steam's or PlayStation's dark one.
 */
const LABEL_STYLE = `
:host { all: initial; display: block; position: relative; z-index: 1; margin: 10px 0; max-width: 576px; }
.label {
  --ground: #f5f1e8; --ink: #1f2430; --muted: #4f5361; --accent: #4a5568;
  font: 13px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif;
  color: var(--ink); background: var(--ground);
  border-inline-start: 3px solid var(--accent); border-radius: 4px;
  padding: 8px 12px; text-align: start;
}
.label.drm-free { --accent: #1f6b45; }
p { margin: 0; }
p + p { margin-top: 4px; }
.mark { font-weight: 700; color: var(--accent); letter-spacing: 0.02em; margin-right: 2px; }
strong { font-weight: 700; }
.extra { color: var(--muted); }
a { color: var(--accent); text-decoration: underline; text-underline-offset: 2px; }
button {
  font: inherit; color: var(--accent); background: none; border: 0; padding: 0 2px;
  margin-left: 0; text-decoration: underline dotted; text-underline-offset: 2px; cursor: pointer;
}
a:focus-visible, button:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; border-radius: 2px; }
.why-text { color: var(--muted); }
[hidden] { display: none; }
`;

/** The words a line carries, to tell whether the one on the page is already right. */
function fingerprintOf(view: LabelView): string {
  return JSON.stringify(view);
}

/** Make an element with a class and words. */
function element<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  className: string,
  words?: string,
): HTMLElementTagNameMap[Tag] {
  const made = document.createElement(tag);
  if (className !== "") {
    made.className = className;
  }
  if (words !== undefined) {
    made.textContent = words;
  }
  return made;
}

/** Build the line's host element, with its shadow root filled in. */
function buildLabel(view: LabelView): HTMLElement {
  const host = document.createElement(LABEL_TAG);
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = LABEL_STYLE;

  const label = element("div", `label ${view.tone}`);
  label.setAttribute("role", "note");
  label.setAttribute("aria-label", "Not Yours");
  // The page's own language may be one the line doesn't speak, or one read right to left.
  label.lang = view.language;
  label.dir = "ltr";

  const line = element("p", "line");
  const whyText = element("p", "why-text", view.why);
  whyText.id = "why";
  whyText.hidden = true;
  const whyButton = element("button", "why", view.whyWord);
  whyButton.type = "button";
  whyButton.setAttribute("aria-expanded", "false");
  whyButton.setAttribute("aria-controls", "why");
  whyButton.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    whyText.hidden = !whyText.hidden;
    whyButton.setAttribute("aria-expanded", whyText.hidden ? "false" : "true");
  });
  line.append(
    element("span", "mark", "Not Yours"),
    " ",
    element("strong", "", view.lead),
    ` ${view.body} `,
    whyButton,
  );
  label.append(line);

  if (view.rentals !== null || view.copyLink !== null) {
    const extra = element("p", "extra");
    if (view.rentals !== null) {
      extra.append(view.rentals);
    }
    if (view.copyLink !== null) {
      if (view.rentals !== null) {
        extra.append(" ");
      }
      const link = element("a", "", view.copyLink.words);
      link.href = view.copyLink.address;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      extra.append(link);
    }
    label.append(extra);
  }
  label.append(whyText);
  shadow.append(style, label);
  return host;
}

/** Whether an element is drawn on screen. */
function isShown(candidate: Element): boolean {
  return candidate.getClientRects().length > 0;
}

/**
 * Whether a line right after an element gets a row of its own: the element is in the page's flow,
 * and what holds it stacks its contents and is wide enough.
 */
function hasRoomAfter(candidate: Element): boolean {
  const own = getComputedStyle(candidate);
  if (own.position === "absolute" || own.position === "fixed" || own.float !== "none") {
    return false;
  }
  let holder = candidate.parentElement;
  while (holder !== null && /^(inline|contents)$/.test(getComputedStyle(holder).display)) {
    holder = holder.parentElement;
  }
  if (holder === null) {
    return false;
  }
  const { display, flexDirection, paddingLeft, paddingRight } = getComputedStyle(holder);
  const room =
    holder.clientWidth - Number.parseFloat(paddingLeft) - Number.parseFloat(paddingRight);
  if (room < NARROWEST_LINE_PIXELS) {
    return false;
  }
  return display.includes("flex")
    ? flexDirection.startsWith("column")
    : !/grid|table$|table-row/.test(display);
}

/** The space the line keeps from the Buy button, in pixels. */
const CLEAR_OF_BUTTON_PIXELS = 10;

/** Move the line down when the store's Buy button hangs below its box, as Steam's does. */
function keepClearOf(button: Element, line: HTMLElement): void {
  const overlap = button.getBoundingClientRect().bottom - line.getBoundingClientRect().top;
  if (overlap > -CLEAR_OF_BUTTON_PIXELS) {
    const margin = Number.parseFloat(getComputedStyle(line).marginTop);
    line.style.marginTop = `${Math.ceil(margin + overlap + CLEAR_OF_BUTTON_PIXELS)}px`;
  }
}

/** The settings, read once and kept up to date. */
let settings: Settings | null = null;

/** The line on the page now, and the words it carries. */
let drawnLine: { readonly host: HTMLElement; readonly fingerprint: string } | null = null;

/** The store whose item the page sells, labelled or not, for the popup. */
let storeHere: StoreId | null = null;

/** How many times the line was drawn at the address the tab shows. */
let draws = { address: "", count: 0 };

/** Read the page and put the line where it belongs, or take it away. */
function drawForThisPage(): void {
  if (settings === null) {
    return;
  }
  const reading = readStorePage(document, location.href, isShown, hasRoomAfter);
  storeHere = reading?.storeId ?? null;
  const wanted =
    reading !== null && labelsStore(settings, reading.storeId)
      ? {
          ...reading,
          view: labelView(reading, settings, lineLanguageFor(document.documentElement.lang)),
        }
      : null;
  const fingerprint = wanted === null ? "" : fingerprintOf(wanted.view);
  const isRight =
    wanted !== null &&
    drawnLine?.fingerprint === fingerprint &&
    drawnLine.host.previousElementSibling === wanted.anchor;
  for (const line of document.querySelectorAll(LABEL_TAG)) {
    if (!isRight || line !== drawnLine?.host) {
      line.remove();
    }
  }
  if (wanted === null || isRight) {
    return;
  }
  if (draws.address !== location.href) {
    draws = { address: location.href, count: 0 };
  }
  if (draws.count >= MOST_DRAWS_PER_ADDRESS) {
    return;
  }
  draws.count += 1;
  drawnLine = { host: buildLabel(wanted.view), fingerprint };
  wanted.anchor.after(drawnLine.host);
  keepClearOf(wanted.button, drawnLine.host);
}

/** The pending read, if the page changed recently. */
let pendingRead: ReturnType<typeof setTimeout> | undefined;

/** When the oldest change not yet read happened, or null when none waits. */
let waitingSince: number | null = null;

/** Read again once the page has been still for a moment, or has changed for long enough. */
function drawSoon(): void {
  const now = performance.now();
  waitingSince ??= now;
  const longestLeft = waitingSince + LONGEST_WAIT_MILLISECONDS - now;
  clearTimeout(pendingRead);
  pendingRead = setTimeout(
    () => {
      waitingSince = null;
      try {
        drawForThisPage();
      } catch (error: unknown) {
        console.error("Not Yours could not read this page:", error);
      }
    },
    Math.max(0, Math.min(SETTLE_MILLISECONDS, longestLeft)),
  );
}

chrome.storage.local.get(SETTINGS_KEY).then(
  (stored) => {
    settings = settingsFrom(stored[SETTINGS_KEY]);
    drawSoon();
    new MutationObserver((changes) => {
      const isOnlyOurs = changes.every(
        (change) =>
          change.type === "childList" &&
          change.target instanceof Element &&
          (change.target.tagName.toLowerCase() === LABEL_TAG ||
            [...change.addedNodes, ...change.removedNodes].every(
              (node) => node instanceof Element && node.tagName.toLowerCase() === LABEL_TAG,
            )),
      );
      if (!isOnlyOurs) {
        drawSoon();
      }
    }).observe(document.documentElement, {
      childList: true,
      // PlayStation turns "Subscribe" into "Add to Cart" by changing the words alone.
      characterData: true,
      // Amazon folds and unfolds its audiobook offers by changing a class alone.
      attributeFilter: ["class"],
      subtree: true,
    });
  },
  (error: unknown) => {
    console.error("Not Yours could not read its settings:", error);
  },
);

chrome.runtime.onMessage.addListener((question: unknown, _sender, answer) => {
  if (question === PAGE_STATUS_QUESTION) {
    const status: PageStatus = { storeId: storeHere };
    answer(status);
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  const changed = changes[SETTINGS_KEY];
  if (areaName === "local" && changed !== undefined) {
    settings = settingsFrom(changed.newValue);
    draws = { address: "", count: 0 };
    drawSoon();
  }
});
