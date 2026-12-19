/**
 * Not Yours's settings, kept in `chrome.storage.local` under one key: the main switch, a switch
 * per store, and the two optional parts of the line (a link to a copy you keep, the rental count).
 * Read by the content script, written by the popup.
 */
import { STORE_IDS, type StoreId } from "./store-ids.ts";

/** The key the settings are kept under. */
export const SETTINGS_KEY = "notYoursSettings";

/** Every setting, as the popup shows them. */
export interface Settings {
  /** Label Buy buttons at all. */
  readonly isOn: boolean;
  /** The stores switched off; every other store is on. */
  readonly storesOff: readonly StoreId[];
  /** Link to a DRM-free copy where one is likely. */
  readonly showCopyLinks: boolean;
  /** Say how many rentals a purchase costs where the page shows both prices. */
  readonly showRentals: boolean;
}

/** The settings of a new install: everything on. */
export const DEFAULT_SETTINGS: Settings = {
  isOn: true,
  storesOff: [],
  showCopyLinks: true,
  showRentals: true,
};

/** Whether a value is one of the store ids. */
function isStoreId(value: unknown): value is StoreId {
  return typeof value === "string" && (STORE_IDS as readonly string[]).includes(value);
}

/**
 * Read stored settings, keeping the default for anything missing or malformed.
 *
 * @param storedValue - What storage holds under {@link SETTINGS_KEY}.
 * @returns The settings.
 */
export function settingsFrom(storedValue: unknown): Settings {
  if (typeof storedValue !== "object" || storedValue === null) {
    return DEFAULT_SETTINGS;
  }
  const stored = storedValue as Record<string, unknown>;
  const flag = (key: keyof Settings, fallback: boolean): boolean =>
    typeof stored[key] === "boolean" ? (stored[key] as boolean) : fallback;
  return {
    isOn: flag("isOn", DEFAULT_SETTINGS.isOn),
    storesOff: Array.isArray(stored.storesOff) ? stored.storesOff.filter(isStoreId) : [],
    showCopyLinks: flag("showCopyLinks", DEFAULT_SETTINGS.showCopyLinks),
    showRentals: flag("showRentals", DEFAULT_SETTINGS.showRentals),
  };
}

/**
 * Whether Not Yours labels a store's pages under these settings.
 *
 * @param settings - The settings.
 * @param storeId - The store.
 * @returns Whether the line is drawn there.
 */
export function labelsStore(settings: Settings, storeId: StoreId): boolean {
  return settings.isOn && !settings.storesOff.includes(storeId);
}

/**
 * The settings with one store switched on or off.
 *
 * @param settings - The settings now.
 * @param storeId - The store.
 * @param isOn - Its new switch.
 * @returns The new settings.
 */
export function withStore(settings: Settings, storeId: StoreId, isOn: boolean): Settings {
  const others = settings.storesOff.filter((id) => id !== storeId);
  return { ...settings, storesOff: isOn ? others : [...others, storeId] };
}
