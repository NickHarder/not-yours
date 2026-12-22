/**
 * The toolbar popup: the main switch, a switch per store, and the two optional parts of the line.
 * Every change is saved at once; open store pages redraw from `chrome.storage.onChanged`.
 */
import {
  DEFAULT_SETTINGS,
  labelsStore,
  SETTINGS_KEY,
  type Settings,
  settingsFrom,
  withStore,
} from "./settings.ts";
import { STORE_IDS, STORE_NAMES } from "./store-ids.ts";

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
const copyLinksSwitch = popupElement("copy-links", HTMLButtonElement);
const rentalsSwitch = popupElement("rentals", HTMLButtonElement);

/** The settings as last read or saved. */
let settings: Settings = DEFAULT_SETTINGS;

/** Show a switch's state in its words and its ARIA state. */
function showSwitch(control: HTMLButtonElement, isOn: boolean, isEnabled = true): void {
  control.textContent = isOn ? "On" : "Off";
  control.setAttribute("aria-checked", isOn ? "true" : "false");
  control.disabled = !isEnabled;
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
    const turnOn = control.getAttribute("aria-checked") !== "true";
    void save(withStore(settings, storeId, turnOn));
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

mainSwitch.addEventListener("click", () => {
  void save({ ...settings, isOn: !settings.isOn });
});
copyLinksSwitch.addEventListener("click", () => {
  void save({ ...settings, showCopyLinks: !settings.showCopyLinks });
});
rentalsSwitch.addEventListener("click", () => {
  void save({ ...settings, showRentals: !settings.showRentals });
});

chrome.storage.local.get(SETTINGS_KEY).then(
  (stored) => {
    settings = settingsFrom(stored[SETTINGS_KEY]);
    draw();
  },
  (error: unknown) => {
    console.error("Not Yours could not read its settings:", error);
    draw();
    summary.textContent = "Couldn't read the settings. Try reopening.";
  },
);
