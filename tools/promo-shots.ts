/**
 * The pictures Not Yours's store images and promo videos are made of, taken from the real, built
 * extension in Chromium on the made-up store pages in `tests/pages/` (made-up titles, no store's
 * real look or listing), served at the stores' addresses: a game's purchase box without and with
 * the line (wide, close, and phone-wide), an ebook's box with it, a film page with the rental count, the line
 * alone, and the popup.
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
const BOOK_ADDRESS = "https://www.amazon.com/Example-Voyage/dp/B0EXAMPLE1";
const SERVED_PAGES: Readonly<Record<string, string>> = {
  [GAME_ADDRESS]: "steam-game.html",
  [FILM_ADDRESS]: "prime-video-film.html",
  [BOOK_ADDRESS]: "kindle-book.html",
};

/** Packs the made-up book page into one wide box: the cover, then the title over its Buy button. */
const BOOK_BOX_CSS = `
  #dp { display: grid !important; grid-template: auto 1fr / 118px 1fr; gap: 6px 26px !important; padding: 22px !important; }
  #leftCol { grid-row: 1 / 3; width: 118px !important; height: auto !important; }
  #leftCol::after { content: "The Example Voyage"; display: block; padding: 14px 12px; color: #fff; font: 700 17px/1.2 Georgia, serif; }
  #rightCol { width: auto !important; border: 0 !important; padding: 0 !important; }
  #tmmSwatches, #bookDescription_feature_div, #buybox > .a-button { display: none; }
  #title { margin: 0; } #kindle-price { font-size: 20px !important; }
  not-yours-label { margin-bottom: 0 !important; }`;

/** Every picture the store images and videos use. */
export interface Shots {
  /** The game's purchase box and its line alone, in a window that lets them read largest. */
  readonly closeBox: Buffer;
  readonly boxBefore: Buffer;
  readonly boxAfter: Buffer;
  /** The same box in a phone-wide window, for the upright video. */
  readonly narrowBoxBefore: Buffer;
  readonly narrowBoxAfter: Buffer;
  /** A made-up ebook's cover, title and Buy button, with the line. */
  readonly bookBox: Buffer;
  readonly filmPage: Buffer;
  readonly line: Buffer;
  /** The popup over the game page, down to the page's own switch. */
  readonly popup: Buffer;
}

/** The game's purchase box and the room under it for the line, as a clip. */
async function boxClip(
  page: Page,
  roomForLine: number,
): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await page.locator(".game_area_purchase_game").first().boundingBox();
  if (box === null) {
    throw new Error("the made-up game page has no purchase box");
  }
  return { x: box.x - 16, y: box.y - 16, width: box.width + 32, height: box.height + roomForLine };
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
    const clip = await boxClip(game, 112);
    const boxBefore = await game.screenshot({ clip });
    const narrow = await context.newPage();
    await narrow.setViewportSize({ width: 430, height: 600 });
    await narrow.goto(GAME_ADDRESS);
    await narrow.waitForTimeout(800);
    const narrowClip = await boxClip(narrow, 134);
    const narrowBoxBefore = await narrow.screenshot({ clip: narrowClip });
    await switchOn(true);
    await narrow.locator("not-yours-label .label").waitFor();
    const narrowBoxAfter = await narrow.screenshot({ clip: narrowClip });
    await narrow.close();
    await game.locator("not-yours-label .label").waitFor();
    const boxAfter = await game.screenshot({ clip });
    const line = await game.locator("not-yours-label").screenshot();
    await game.setViewportSize({ width: 580, height: 600 });
    const closeBox = await game.screenshot({ clip: await boxClip(game, 112) });

    const book = await context.newPage();
    await book.setViewportSize({ width: 710, height: 400 });
    await book.goto(BOOK_ADDRESS);
    await book.addStyleTag({ content: BOOK_BOX_CSS });
    await book.locator("not-yours-label .label").waitFor();
    const bookBox = await book.locator("#dp").screenshot();

    const film = await context.newPage();
    await film.setViewportSize({ width: 560, height: 560 });
    await film.goto(FILM_ADDRESS);
    await film.locator("not-yours-label .label").waitFor();
    const filmPage = await film.screenshot();

    const popupPage = await context.newPage();
    await popupPage.setViewportSize({ width: 320, height: 200 });
    // The toolbar's popup finds the store tab active; a popup opened as a tab is told which it is.
    await popupPage.addInitScript((storeAddress) => {
      const query = chrome.tabs.query.bind(chrome.tabs);
      chrome.tabs.query = (async () => {
        for (const tab of await query({})) {
          const answer: unknown = await chrome.tabs
            .sendMessage(tab.id as number, "not-yours-page-status")
            .catch(() => undefined);
          if ((answer as { storeId?: string } | undefined)?.storeId === storeAddress) {
            return [tab];
          }
        }
        return [];
      }) as typeof chrome.tabs.query;
    }, "steam");
    await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
    await popupPage.locator("#store-here").waitFor();
    const lastRow = await popupPage.locator("#store-here").boundingBox();
    const popup = await popupPage.screenshot({
      clip: { x: 0, y: 0, width: 320, height: (lastRow?.y ?? 200) + (lastRow?.height ?? 0) + 14 },
      fullPage: true,
    });
    return {
      closeBox,
      boxBefore,
      boxAfter,
      narrowBoxBefore,
      narrowBoxAfter,
      bookBox,
      filmPage,
      line,
      popup,
    };
  } finally {
    await context.close();
  }
}
