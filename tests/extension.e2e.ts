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
  "https://store.steampowered.com/app/124/Example_Dungeon/": "steam-game-german.html",
  "https://store.steampowered.com/app/9/Example_Arena/": "steam-free.html",
  "https://www.amazon.com/Example-Voyage/dp/B0EXAMPLE1": "kindle-book.html",
  "https://www.amazon.com/Example-Voyage/dp/B0EXAMPLE2": "kindle-book-2026.html",
  "https://www.amazon.com/Example-Voyage/dp/B0EXAMPLE3": "amazon-audiobook-2026.html",
  "https://www.amazon.com/Example-Voyage/dp/0000000001": "amazon-paperback.html",
  "https://www.amazon.com/gp/video/detail/B0FILM/": "prime-video-film.html",
  "https://store.playstation.com/en-us/concept/1": "playstation-game.html",
  "https://play.google.com/store/movies/details/Example_Heist?id=x.P": "google-play-film.html",
  "https://play.google.com/store/books/details/Example_Atlas?id=x": "google-play-ebook-sale.html",
  "https://athome.fandango.com/content/browse/details/Example-Heist/1": "fandango-film.html",
  "https://www.audible.com/pd/The-Example-Voyage/B0AUDIO": "audible-book.html",
};

/** The stores whose buttons sit in narrow or side-by-side boxes, by address and Buy button. */
const TIGHT_PAGES: Readonly<Record<string, string>> = {
  "https://store.steampowered.com/app/123/Example_Dungeon/": ".btn_addtocart a",
  "https://store.playstation.com/en-us/concept/1": '[data-qa="mfeCtaMain#cta#action"]',
  "https://play.google.com/store/movies/details/Example_Heist?id=x.P": 'button[aria-label*="Buy"]',
  "https://play.google.com/store/books/details/Example_Atlas?id=x": "#buttons button",
  "https://athome.fandango.com/content/browse/details/Example-Heist/1": "#own-action-button-UHD",
  "https://www.audible.com/pd/The-Example-Voyage/B0AUDIO": "#adbl-buy-now-login-button",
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
  // Nothing in this test reaches a real store, not even for its icon.
  await context.route(/^https?:/, (route) => route.abort());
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

describe.concurrent("The line on store pages", () => {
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

  it("speaks the page's language, and reads left to right in English on an Arabic page", async () => {
    const german = await openWithLine("https://store.steampowered.com/app/124/Example_Dungeon/");
    expect(await lineWords(german)).toContain("Eine Lizenz, keine eigene Kopie. Steam kann");
    expect(await german.locator("not-yours-label .label").getAttribute("lang")).toBe("de");
    expect(await german.locator("not-yours-label a").getAttribute("href")).toContain("gog.com/de/");
    expect(await axeViolations(german, "not-yours-label")).toEqual([]);
    await german.close();

    const page = await openWithLine("https://store.steampowered.com/app/123/Example_Dungeon/");
    await page.evaluate(() => {
      document.documentElement.lang = "ar";
      document.documentElement.dir = "rtl";
      document.querySelector("not-yours-label")?.remove();
      document.body.append(document.createElement("div"));
    });
    const label = page.locator("not-yours-label .label");
    await label.waitFor({ timeout: 10_000 });
    expect(await lineWords(page)).toContain("License, not a copy.");
    expect(await label.getAttribute("lang")).toBe("en");
    expect(await label.evaluate((line) => getComputedStyle(line).direction)).toBe("ltr");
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

  for (const [address, button] of Object.entries(TIGHT_PAGES)) {
    it(`gives the line a row of its own under the button on ${new URL(address).host}${new URL(address).pathname.slice(0, 13)}`, async () => {
      const page = await openWithLine(address);
      const line = await page.locator("not-yours-label").boundingBox();
      const buy = await page.locator(button).first().boundingBox();
      if (line === null || buy === null) {
        throw new Error("the line or the button isn't drawn");
      }
      expect(line.width).toBeGreaterThanOrEqual(220);
      expect(line.y).toBeGreaterThanOrEqual(buy.y + buy.height + 8);
      expect(line.y - (buy.y + buy.height)).toBeLessThan(80);
      await page.close();
    });
  }

  it("notices when only the words on the button change", async () => {
    const page = await openWithLine("https://store.playstation.com/en-us/concept/1");
    const say = (words: string) =>
      page.evaluate((next) => {
        const button = document.querySelector('[data-qa="mfeCtaMain#cta#action"] span');
        (button?.firstChild as Text).data = next;
      }, words);
    await say("Subscribe");
    await page.locator("not-yours-label").waitFor({ state: "detached", timeout: 5000 });
    await say("Add to Cart");
    await page.locator("not-yours-label").waitFor({ timeout: 5000 });
    await page.close();
  });

  it("sits right under Amazon's Buy button, inside its narrow purchase box", async () => {
    const page = await openWithLine("https://www.amazon.com/Example-Voyage/dp/B0EXAMPLE2");
    const line = await page.locator("not-yours-label").boundingBox();
    const box = await page.locator("#buybox").boundingBox();
    const buy = await page.locator("#one-click-button").boundingBox();
    if (line === null || box === null || buy === null) {
      throw new Error("the line, the box or the button isn't drawn");
    }
    expect(line.y - (buy.y + buy.height)).toBeGreaterThanOrEqual(8);
    expect(line.y - (buy.y + buy.height)).toBeLessThan(20);
    expect(line.x).toBeGreaterThan(box.x);
    expect(line.x + line.width).toBeLessThan(box.x + box.width);
    await page.close();
  });

  it("labels an Amazon audiobook once the offer to buy is chosen", async () => {
    const storePage = await context.newPage();
    await storePage.goto("https://www.amazon.com/Example-Voyage/dp/B0EXAMPLE3");
    await storePage.waitForTimeout(1000);
    expect(await storePage.locator("not-yours-label").count()).toBe(0);
    await storePage.click("#choose-buy");
    await storePage.locator("not-yours-label").waitFor({ state: "visible" });
    await storePage.close();
  });

  it("draws on a page that never stops changing", async () => {
    const page = await context.newPage();
    await page.goto("https://store.steampowered.com/app/123/Example_Dungeon/");
    await page.evaluate(() => {
      const clock = document.body.appendChild(document.createElement("div"));
      setInterval(() => clock.replaceChildren(String(performance.now())), 50);
    });
    await page.locator("not-yours-label .label").waitFor({ timeout: 6000 });
    await page.close();
  });

  it("gives up when the store keeps taking the line away", async () => {
    const page = await openWithLine("https://store.steampowered.com/app/123/Example_Dungeon/");
    const draws = await page.evaluate(async () => {
      let count = 0;
      const box = document.querySelector(".game_area_purchase_game_wrapper") as Element;
      new MutationObserver(() => {
        const line = box.querySelector("not-yours-label");
        if (line !== null) {
          count += 1;
          line.remove();
          box.append(document.createElement("i"));
        }
      }).observe(box, { childList: true });
      box.append(document.createElement("i"));
      box.querySelector("not-yours-label")?.remove();
      await new Promise((resolve) => setTimeout(resolve, 6000));
      return count;
    });
    expect(draws).toBeLessThanOrEqual(10);
    expect(await page.locator("not-yours-label").count()).toBe(0);
    await page.close();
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
});

// These change the settings every page shares, or read whole pages: one at a time.
describe("The popup and the pages", () => {
  it("shows the store in front, and its switch, in the popup", async () => {
    const store = await openWithLine("https://store.steampowered.com/app/123/Example_Dungeon/");
    const popup = await context.newPage();
    await popup.addInitScript(() => {
      // The toolbar's popup leaves the store tab active; a popup opened as a tab has to be told.
      const query = chrome.tabs.query.bind(chrome.tabs);
      chrome.tabs.query = (async () => {
        const tabs = await query({});
        for (const tab of tabs) {
          const answer = await chrome.tabs
            .sendMessage(tab.id as number, "not-yours-page-status")
            .catch(() => undefined);
          if (answer !== undefined) {
            return [tab];
          }
        }
        return [];
      }) as typeof chrome.tabs.query;
    });
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);
    await expect
      .poll(() => popup.locator("#page-status").innerText())
      .toBe("The line is under the Buy button.");
    const here = popup.getByRole("switch", { name: "Label Steam" });
    await here.focus();
    await popup.keyboard.press("Space");
    await expect.poll(() => store.locator("not-yours-label").count()).toBe(0);
    expect(await popup.locator("#page-status").innerText()).toBe("The Buy button has no line.");
    await popup.keyboard.press("Space");
    await expect.poll(() => store.locator("not-yours-label").count()).toBe(1);
    expect(await axeViolations(popup)).toEqual([]);
    await popup.close();
    await store.close();
  });

  it("takes a store's line away the moment it's switched off in the popup", async () => {
    const store = await openWithLine("https://store.steampowered.com/app/123/Example_Dungeon/");
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);
    // Opened as a tab, the popup finds itself in front, not the store.
    expect(await popup.locator("#page-status").innerText()).toBe(
      "Open an item on one of its stores. Already there? Reload the page.",
    );
    await popup.getByText("All stores").click();
    const steamSwitch = popup.getByRole("switch", { name: "Steam", exact: true });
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
