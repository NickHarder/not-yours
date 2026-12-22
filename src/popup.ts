/**
 * The toolbar popup: the main switch, what happened on this page with its store's switch, every
 * store's switch, and the two optional parts of the line.
 * Every change is saved at once; open store pages redraw from `chrome.storage.onChanged`.
 */
import { PAGE_STATUS_QUESTION, type PageStatus, pageStatusFrom } from "./page-status.ts";
import {
  DEFAULT_SETTINGS,
  labelsStore,
  SETTINGS_KEY,
  type Settings,
  settingsFrom,
  withStore,
} from "./settings.ts";
import { STORE_IDS, STORE_NAMES, type StoreId } from "./store-ids.ts";

/** Thrown when the popup's page lacks an element its script draws into. */
class PopupElementMissingError extends Error {
  override readonly name = "PopupElementMissingError";
}

/** Return the popup's element with this id, of the expected kind. */
function popupElement<ElementKind extends HTMLElement>(
  elementId: string,
  elementKind: new () => ElementKind,
): ElementKind {
  const found = document.getElementById(elementId);
  if (!(found instanceof elementKind)) {
    throw new PopupElementMissingError(`popup.html has no #${elementId}: rebuild the extension.`);
  }
  return found;
}

const mainSwitch = popupElement("switch", HTMLButtonElement);
const summary = popupElement("summary", HTMLParagraphElement);
const storeList = popupElement("stores", HTMLUListElement);
const pageStatusLine = popupElement("page-status", HTMLParagraphElement);
const storeHereRow = popupElement("store-here", HTMLDivElement);
const storeHereLabel = popupElement("store-here-label", HTMLSpanElement);
const storeHereSwitch = popupElement("store-here-switch", HTMLButtonElement);
const copyLinksSwitch = popupElement("copy-links", HTMLButtonElement);
const rentalsSwitch = popupElement("rentals", HTMLButtonElement);

/** The settings as last read or saved. */
let settings: Settings = DEFAULT_SETTINGS;

/** What the open tab said, or null when Not Yours doesn't run there. */
let page: PageStatus | null = null;

/** Show a switch's state in its words and its ARIA state. */
function showSwitch(control: HTMLButtonElement, isOn: boolean, isEnabled = true): void {
  control.textContent = isOn ? "On" : "Off";
  control.setAttribute("aria-checked", isOn ? "true" : "false");
  control.disabled = !isEnabled;
}

/** Switch a store to the other side of a control's state. */
function flipStore(storeId: StoreId, control: HTMLButtonElement): void {
  void save(withStore(settings, storeId, control.getAttribute("aria-checked") !== "true"));
}

/** What happened on this page, in one line. */
function pageStatusWords(): string {
  if (page === null) {
    return "Open an item on one of its stores. Already there? Reload the page.";
  }
  if (page.storeId === null) {
    return "No Buy button to label here.";
  }
  return labelsStore(settings, page.storeId)
    ? "The line is under the Buy button."
    : "The Buy button has no line.";
}

/** A switch row for one store, built once. */
const storeSwitches = STORE_IDS.map((storeId) => {
  const row = document.createElement("li");
  row.className = "switch-row";
  const name = document.createElement("span");
  name.id = `store-${storeId}-label`;
  name.textContent = STORE_NAMES[storeId];
  const control = document.createElement("button");
  control.type = "button";
  control.setAttribute("role", "switch");
  control.setAttribute("aria-labelledby", name.id);
  control.addEventListener("click", () => {
    flipStore(storeId, control);
  });
  row.append(name, control);
  storeList.append(row);
  return { storeId, control };
});

/** Draw every switch from the settings. */
function draw(): void {
  showSwitch(mainSwitch, settings.isOn);
  summary.textContent = settings.isOn
    ? "Says when Buy gets you a license the store can take back."
    : "Off. Buy buttons are left as the stores draw them.";
  for (const { storeId, control } of storeSwitches) {
    showSwitch(control, labelsStore({ ...settings, isOn: true }, storeId), settings.isOn);
  }
  pageStatusLine.textContent = pageStatusWords();
  const storeHere = page?.storeId ?? null;
  storeHereRow.hidden = storeHere === null;
  if (storeHere !== null) {
    storeHereLabel.textContent = `Label ${STORE_NAMES[storeHere]}`;
    showSwitch(storeHereSwitch, labelsStore({ ...settings, isOn: true }, storeHere), settings.isOn);
  }
  showSwitch(copyLinksSwitch, settings.showCopyLinks, settings.isOn);
  showSwitch(rentalsSwitch, settings.showRentals, settings.isOn);
}

/** Save new settings and redraw. */
async function save(next: Settings): Promise<void> {
  const previous = settings;
  settings = next;
  draw();
  try {
    await chrome.storage.local.set({ [SETTINGS_KEY]: next });
  } catch (error: unknown) {
    console.error("Not Yours could not save its settings:", error);
    settings = previous;
    draw();
    summary.textContent = "Couldn't save that. Try again.";
  }
}

/** Ask the open tab what is on it. Knowing which tab is open needs no permission. */
async function askThisPage(): Promise<PageStatus | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) {
    return null;
  }
  try {
    return pageStatusFrom(await chrome.tabs.sendMessage(tab.id, PAGE_STATUS_QUESTION));
  } catch {
    // No content script there: not one of the stores, or a tab older than the extension.
    return null;
  }
}

storeHereSwitch.addEventListener("click", () => {
  if (page?.storeId != null) {
    flipStore(page.storeId, storeHereSwitch);
  }
});
mainSwitch.addEventListener("click", () => {
  void save({ ...settings, isOn: !settings.isOn });
});
copyLinksSwitch.addEventListener("click", () => {
  void save({ ...settings, showCopyLinks: !settings.showCopyLinks });
});
rentalsSwitch.addEventListener("click", () => {
  void save({ ...settings, showRentals: !settings.showRentals });
});

Promise.all([chrome.storage.local.get(SETTINGS_KEY), askThisPage()]).then(
  ([stored, status]) => {
    settings = settingsFrom(stored[SETTINGS_KEY]);
    page = status;
    draw();
  },
  (error: unknown) => {
    console.error("Not Yours could not read its settings:", error);
    draw();
    summary.textContent = "Couldn't read the settings. Try reopening.";
  },
);
