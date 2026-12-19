/**
 * The pictures Not Yours's store images and promo videos are made of, taken from the real, built
 * extension in Chromium on the made-up store pages in `tests/pages/` (made-up titles, no store's
 * real look or listing), served at the stores' addresses: a game page with the line, its purchase
 * box without and with the line, a film page with the rental count, the line alone, the popup and
 * the welcome page.
 */
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { chromium, type Page } from "playwright";

/** The repository's root, one folder above this tool. */
const REPOSITORY_ROOT = join(import.meta.dirname, "..");

/** The made-up game and film pages, at the addresses the extension reads. */
const GAME_ADDRESS = "https://store.steampowered.com/app/123/Example_Dungeon/";
const FILM_ADDRESS = "https://www.amazon.com/gp/video/detail/B0FILM/";
const SERVED_PAGES: Readonly<Record<string, string>> = {
  [GAME_ADDRESS]: "steam-game.html",
  [FILM_ADDRESS]: "prime-video-film.html",
};

/** Every picture the store images and videos use. */
export interface Shots {
  readonly gamePage: Buffer;
  readonly boxBefore: Buffer;
  readonly boxAfter: Buffer;
  readonly filmPage: Buffer;
  readonly line: Buffer;
  readonly popup: Buffer;
  readonly welcome: Buffer;
}

/** The game's purchase box and the room under it for the line, as a clip. */
async function boxClip(
  page: Page,
): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await page.locator(".game_area_purchase_game").first().boundingBox();
  if (box === null) {
    throw new Error("the made-up game page has no purchase box");
  }
  return { x: box.x - 16, y: box.y - 16, width: box.width + 32, height: box.height + 112 };
}

/** Take the pictures from the built extension in `dist/`. */
export async function takeShots(): Promise<Shots> {
  const extensionFolder = join(REPOSITORY_ROOT, "dist");
  const context = await chromium.launchPersistentContext(
    mkdtempSync(join(tmpdir(), "not-yours-profile-")),
    {
      channel: "chromium",
      viewport: { width: 1060, height: 700 },
      deviceScaleFactor: 2,
      colorScheme: "light",
      args: [
        `--disable-extensions-except=${extensionFolder}`,
        `--load-extension=${extensionFolder}`,
      ],
    },
  );
  try {
    await context.route("**/*", (route) => {
      const address = route.request().url();
      const fileName = SERVED_PAGES[address];
      if (fileName !== undefined) {
        const body = readFileSync(join(REPOSITORY_ROOT, "tests/pages", fileName), "utf8");
        return route.fulfill({ contentType: "text/html", body });
      }
      return address.startsWith("chrome-extension://") ? route.continue() : route.abort();
    });
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    const extensionId = new URL(worker.url()).host;
    const switchOn = (isOn: boolean): Promise<unknown> =>
      worker.evaluate((on) => chrome.storage.local.set({ notYoursSettings: { isOn: on } }), isOn);

    await switchOn(false);
    const game = await context.newPage();
    // A narrow window, so the purchase box and the line read large in the frames.
    await game.setViewportSize({ width: 620, height: 600 });
    await game.goto(GAME_ADDRESS);
    await game.waitForTimeout(800);
    const clip = await boxClip(game);
    const boxBefore = await game.screenshot({ clip });
    await switchOn(true);
    await game.locator("not-yours-label .label").waitFor();
    const boxAfter = await game.screenshot({ clip });
    const gamePage = await game.screenshot();
    const line = await game.locator("not-yours-label").screenshot();

    const film = await context.newPage();
    await film.goto(FILM_ADDRESS);
    await film.locator("not-yours-label .label").waitFor();
    const filmPage = await film.screenshot();

    const popupPage = await context.newPage();
    await popupPage.setViewportSize({ width: 320, height: 200 });
    await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
    await popupPage.waitForTimeout(300);
    const popup = await popupPage.locator("body").screenshot();
    const welcomePage = await context.newPage();
    await welcomePage.setViewportSize({ width: 1000, height: 620 });
    await welcomePage.goto(`chrome-extension://${extensionId}/welcome.html`);
    const welcome = await welcomePage.screenshot();
    return { gamePage, boxBefore, boxAfter, filmPage, line, popup, welcome };
  } finally {
    await context.close();
  }
}
