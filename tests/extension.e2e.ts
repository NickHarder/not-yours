/**
 * Not Yours end to end: the built extension in Chromium, on made-up store pages (`tests/pages/`)
 * served at the stores' addresses. The line appears after Steam's purchase box with a GOG link,
 * after a Kindle book's 1-Click form, and after Prime Video's buttons with the rental count; "Why?"
 * opens in place; a store switched off in the popup loses its line at once; a free game and a
 * paperback get none; and the line and every extension page pass axe-core, light and dark.
 */
import { mkdtempSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { type BrowserContext, chromium, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/** axe-core's script, run in each page for the accessibility checks. */
const AXE_SOURCE = readFileSync(
  createRequire(import.meta.url).resolve("axe-core/axe.min.js"),
  "utf8",
);

/** The built extension, which `npm run e2e` writes before this test runs. */
const BUILT_EXTENSION_FOLDER = join(import.meta.dirname, "..", "dist");

/** Each store address the test opens, and the made-up page served there. */
const SERVED_PAGES: Readonly<Record<string, string>> = {
  "https://store.steampowered.com/app/123/Example_Dungeon/": "steam-game.html",
  "https://store.steampowered.com/app/9/Example_Arena/": "steam-free.html",
  "https://www.amazon.com/Example-Voyage/dp/B0EXAMPLE1": "kindle-book.html",
  "https://www.amazon.com/Example-Voyage/dp/0000000001": "amazon-paperback.html",
  "https://www.amazon.com/gp/video/detail/B0FILM/": "prime-video-film.html",
};

let context: BrowserContext;
let extensionId: string;

beforeAll(async () => {
  const profileFolder = mkdtempSync(join(tmpdir(), "not-yours-profile-"));
  context = await chromium.launchPersistentContext(profileFolder, {
    channel: "chromium",
    locale: "en-US",
    args: [
      `--disable-extensions-except=${BUILT_EXTENSION_FOLDER}`,
      `--load-extension=${BUILT_EXTENSION_FOLDER}`,
    ],
  });
  for (const [address, fileName] of Object.entries(SERVED_PAGES)) {
    const body = readFileSync(join(import.meta.dirname, "pages", fileName), "utf8");
    await context.route(address, (route) => route.fulfill({ contentType: "text/html", body }));
  }
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  extensionId = new URL(worker.url()).host;
});

afterAll(async () => {
  await context.close();
});

/** Open a store page and wait for the line, returning the page. */
async function openWithLine(address: string): Promise<Page> {
  const page = await context.newPage();
  await page.goto(address);
  await page.locator("not-yours-label .label").waitFor({ timeout: 10_000 });
  return page;
}

/** The line's words, whitespace collapsed. */
async function lineWords(page: Page): Promise<string> {
  const words = (await page.locator("not-yours-label .label").innerText()) ?? "";
  return words.replace(/\s+/g, " ").trim();
}

/** Run axe-core on a page and return its violations as lines. */
async function axeViolations(page: Page, include?: string): Promise<string[]> {
  await page.evaluate(AXE_SOURCE);
  return (await page.evaluate(async (scope) => {
    const axe = (
      window as unknown as {
        axe: { run: (context?: unknown) => Promise<{ violations: unknown[] }> };
      }
    ).axe;
    const result = await axe.run(scope === undefined ? document : { include: [[scope]] });
    return result.violations.map((violation) => {
      const { id, nodes } = violation as { id: string; nodes: Array<{ target: string[] }> };
      return `${id}: ${nodes.map((node) => node.target.join(" ")).join(", ")}`;
    });
  }, include)) as string[];
}

describe("Not Yours, end to end", () => {
  it("labels a Steam game after its purchase box, with a GOG link", async () => {
    const page = await openWithLine("https://store.steampowered.com/app/123/Example_Dungeon/");
    expect(await lineWords(page)).toBe(
      "Not Yours License, not a copy. Steam can take this from your library. Why? Look for a DRM-free copy on GOG",
    );
    const placedAfter = await page.evaluate(
      () => document.querySelector("not-yours-label")?.previousElementSibling?.id,
    );
    expect(placedAfter).toBe("game_area_purchase_section_add_to_cart_1");
    expect(await page.locator("not-yours-label").count()).toBe(1);
    expect(await page.locator("not-yours-label a").getAttribute("href")).toBe(
      "https://www.gog.com/en/games?query=Example%20Dungeon",
    );
    await page.close();
  });

  it("opens Why in place, and the line passes axe-core", async () => {
    const page = await openWithLine("https://store.steampowered.com/app/123/Example_Dungeon/");
    const why = page.locator("not-yours-label button.why");
    expect(await why.getAttribute("aria-expanded")).toBe("false");
    await why.click();
    expect(await why.getAttribute("aria-expanded")).toBe("true");
    expect(await page.locator("not-yours-label #why").innerText()).toContain("The Crew");
    expect(await axeViolations(page, "not-yours-label")).toEqual([]);
    await page.close();
  });

  it("labels a Kindle book after its 1-Click form, and leaves a paperback alone", async () => {
    const page = await openWithLine("https://www.amazon.com/Example-Voyage/dp/B0EXAMPLE1");
    expect(await lineWords(page)).toContain("Amazon can take this from your library.");
    const placedAfter = await page.evaluate(
      () => document.querySelector("not-yours-label")?.previousElementSibling?.id,
    );
    expect(placedAfter).toBe("buyOneClick");
    await page.close();
    const paperback = await context.newPage();
    await paperback.goto("https://www.amazon.com/Example-Voyage/dp/0000000001");
    await paperback.waitForTimeout(1500);
    expect(await paperback.locator("not-yours-label").count()).toBe(0);
    await paperback.close();
  });

  it("counts rentals on Prime Video", async () => {
    const page = await openWithLine("https://www.amazon.com/gp/video/detail/B0FILM/");
    expect(await lineWords(page)).toContain("Buying costs about 4 rentals.");
    await page.close();
  });

  it("leaves a free game alone", async () => {
    const page = await context.newPage();
    await page.goto("https://store.steampowered.com/app/9/Example_Arena/");
    await page.waitForTimeout(1500);
    expect(await page.locator("not-yours-label").count()).toBe(0);
    await page.close();
  });

  it("takes a store's line away the moment it's switched off in the popup", async () => {
    const store = await openWithLine("https://store.steampowered.com/app/123/Example_Dungeon/");
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);
    const steamSwitch = popup.getByRole("switch", { name: "Steam" });
    await expect.poll(() => steamSwitch.getAttribute("aria-checked")).toBe("true");
    await steamSwitch.click();
    await expect.poll(() => steamSwitch.getAttribute("aria-checked")).toBe("false");
    await expect.poll(() => store.locator("not-yours-label").count()).toBe(0);
    await steamSwitch.click();
    await expect.poll(() => store.locator("not-yours-label").count()).toBe(1);
    await popup.close();
    await store.close();
  });

  for (const pageName of ["popup", "welcome", "privacy"]) {
    it(`has no accessibility violations axe can find on the ${pageName} page, light and dark`, async () => {
      for (const colorScheme of ["light", "dark"] as const) {
        const page = await context.newPage();
        await page.emulateMedia({ colorScheme });
        await page.goto(`chrome-extension://${extensionId}/${pageName}.html`);
        await page.waitForLoadState("load");
        const violations = await axeViolations(page);
        expect(violations, `${pageName} (${colorScheme}): ${violations.join("; ")}`).toEqual([]);
        await page.close();
      }
    });
  }
});
