/**
 * The settings (`src/settings.ts`): defaults for anything missing or malformed, per-store switches.
 */
import { describe, expect, it } from "vitest";

import { DEFAULT_SETTINGS, labelsStore, settingsFrom, withStore } from "../src/settings.ts";

describe("settings", () => {
  it("starts with everything on", () => {
    expect(settingsFrom(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(labelsStore(DEFAULT_SETTINGS, "steam")).toBe(true);
  });

  it("keeps good values and drops bad ones", () => {
    const settings = settingsFrom({
      isOn: true,
      storesOff: ["steam", "not-a-store", 3],
      showCopyLinks: "yes",
      showRentals: false,
    });
    expect(settings).toEqual({
      isOn: true,
      storesOff: ["steam"],
      showCopyLinks: true,
      showRentals: false,
    });
  });

  it("switches one store off and on, and the main switch wins", () => {
    const steamOff = withStore(DEFAULT_SETTINGS, "steam", false);
    expect(labelsStore(steamOff, "steam")).toBe(false);
    expect(labelsStore(steamOff, "kindle")).toBe(true);
    expect(withStore(steamOff, "steam", true).storesOff).toEqual([]);
    expect(labelsStore({ ...DEFAULT_SETTINGS, isOn: false }, "kindle")).toBe(false);
  });
});
