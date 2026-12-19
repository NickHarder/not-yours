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
import { labelsStore, SETTINGS_KEY, type Settings, settingsFrom } from "./settings.ts";
import { LABEL_TAG, readStorePage } from "./stores.ts";

/** How long the page must be still before it is read again, in milliseconds. */
const SETTLE_MILLISECONDS = 400;

/**
 * The line's look, in the family's tokens with Not Yours's slate. It carries its own cream
 * ground, so it reads the same on a store's white page and on Steam's or PlayStation's dark one.
 */
const LABEL_STYLE = `
:host { all: initial; display: block; margin: 10px 0; max-width: 36rem; }
.label {
  --ground: #f5f1e8; --ink: #1f2430; --muted: #4f5361; --accent: #4a5568;
  font: 13px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif;
  color: var(--ink); background: var(--ground);
  border-left: 3px solid var(--accent); border-radius: 4px;
  padding: 8px 12px; text-align: left;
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
  host.dataset.fingerprint = fingerprintOf(view);
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = LABEL_STYLE;

  const label = element("div", `label ${view.tone}`);
  label.setAttribute("role", "note");
  label.setAttribute("aria-label", "Not Yours");

  const line = element("p", "line");
  const whyText = element("p", "why-text", view.why);
  whyText.id = "why";
  whyText.hidden = true;
  const whyButton = element("button", "why", "Why?");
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

/** The settings, read once and kept up to date. */
let settings: Settings | null = null;

/** Read the page and put the line where it belongs, or take it away. */
function drawForThisPage(): void {
  if (settings === null) {
    return;
  }
  const reading = readStorePage(document, location.href, isShown);
  const wanted =
    reading !== null && labelsStore(settings, reading.storeId)
      ? { anchor: reading.anchor, view: labelView(reading, settings) }
      : null;
  for (const existing of document.querySelectorAll<HTMLElement>(LABEL_TAG)) {
    const isRight =
      wanted !== null &&
      existing.previousElementSibling === wanted.anchor &&
      existing.dataset.fingerprint === fingerprintOf(wanted.view);
    if (!isRight) {
      existing.remove();
    }
  }
  if (wanted === null) {
    return;
  }
  const next = wanted.anchor.nextElementSibling;
  if (next?.tagName.toLowerCase() === LABEL_TAG) {
    return;
  }
  wanted.anchor.after(buildLabel(wanted.view));
}

/** The pending read, if the page changed recently. */
let pendingRead: ReturnType<typeof setTimeout> | undefined;

/** Read again once the page has been still for a moment. */
function drawSoon(): void {
  clearTimeout(pendingRead);
  pendingRead = setTimeout(() => {
    try {
      drawForThisPage();
    } catch (error: unknown) {
      console.error("Not Yours could not read this page:", error);
    }
  }, SETTLE_MILLISECONDS);
}

chrome.storage.local.get(SETTINGS_KEY).then(
  (stored) => {
    settings = settingsFrom(stored[SETTINGS_KEY]);
    drawSoon();
    new MutationObserver((changes) => {
      const isOnlyOurs = changes.every(
        (change) =>
          change.target instanceof Element &&
          (change.target.tagName.toLowerCase() === LABEL_TAG ||
            [...change.addedNodes, ...change.removedNodes].every(
              (node) => node instanceof Element && node.tagName.toLowerCase() === LABEL_TAG,
            )),
      );
      if (!isOnlyOurs) {
        drawSoon();
      }
    }).observe(document.documentElement, { childList: true, subtree: true });
  },
  (error: unknown) => {
    console.error("Not Yours could not read its settings:", error);
  },
);

chrome.storage.onChanged.addListener((changes, areaName) => {
  const changed = changes[SETTINGS_KEY];
  if (areaName === "local" && changed !== undefined) {
    settings = settingsFrom(changed.newValue);
    drawSoon();
  }
});
