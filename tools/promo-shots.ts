/**
 * The pictures Not Yours's store images and promo videos are made of, taken from the real, built
 * extension in Chromium on the made-up store pages in `tests/pages/` (made-up titles, no store's
 * real look or listing), served at the stores' addresses: a game's purchase box without and with
 * the line, a film page with the rental count, a film's Buy button without and with the line, that
 * line alone, and the popup.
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

/** The film page for the videos: its Buy button alone, in a column that lets the line read large. */
const BUY_ONLY_ADDRESS = "https://www.amazon.com/gp/video/detail/B0FILMBUY/";
const BUY_ONLY_CSS = `
  .hero, h1, p, button:not([data-buy]) { display: none; }
  main { padding: 14px 12px !important; width: 316px; box-sizing: border-box; }
  button { width: 100%; font-size: 17px !important; font-weight: 700; background: #fff !important; color: #0f171e !important; }`;

/** A part of a picture, in shares of the picture's width and height. */
export interface PictureShare {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Every picture the store images and videos use. */
export interface Shots {
  /** The game's purchase box and its line alone, in a window that lets them read largest. */
  readonly closeBox: Buffer;
  /** The box in a phone-wide window, without and with the line. */
  readonly narrowBoxBefore: Buffer;
  readonly narrowBoxAfter: Buffer;
  /** A film's Buy button, without and with the line under it; the same clip in both. */
  readonly buyBefore: Buffer;
  readonly buyAfter: Buffer;
  /** Where the line starts in that clip, as a share of its height. */
  readonly buyLineTop: number;
  readonly filmPage: Buffer;
  /** That line alone. */
  readonly line: Buffer;
  /** Its second sentence, row by row, as shares of the line's width and height. */
  readonly takeBackRows: readonly PictureShare[];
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
      if (address === BUY_ONLY_ADDRESS) {
        const film = readFileSync(
          join(REPOSITORY_ROOT, "tests/pages/prime-video-film.html"),
          "utf8",
        );
        const body = film
          .replace(/<button[^>]*>Rent[^<]*<\/button>/, "")
          .replace('type="button">Buy', 'type="button" data-buy>Buy');
        return route.fulfill({ contentType: "text/html", body });
      }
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
    const narrow = await context.newPage();
    await narrow.setViewportSize({ width: 430, height: 600 });
    await narrow.goto(GAME_ADDRESS);
    await narrow.waitForTimeout(800);
    const narrowClip = await boxClip(narrow, 134);
    const narrowBoxBefore = await narrow.screenshot({ clip: narrowClip });

    const buy = await context.newPage();
    await buy.setViewportSize({ width: 316, height: 400 });
    await buy.goto(BUY_ONLY_ADDRESS);
    await buy.addStyleTag({ content: BUY_ONLY_CSS });
    await buy.waitForTimeout(800);
    const buyHeight = 142;
    const buyClip = { x: 0, y: 0, width: 316, height: buyHeight };
    const buyBefore = await buy.screenshot({ clip: buyClip });
    await switchOn(true);
    await buy.locator("not-yours-label .label").waitFor();
    const buyAfter = await buy.screenshot({ clip: buyClip });
    const line = await buy.locator("not-yours-label .label").screenshot();
    const { lineTop, takeBackRows } = await buy.evaluate(() => {
      const label = document.querySelector("not-yours-label")?.shadowRoot?.querySelector(".label");
      const sentence = label?.querySelector("strong")?.nextSibling;
      if (!label || !sentence) {
        throw new Error("the line has no second sentence");
      }
      const box = label.getBoundingClientRect();
      const range = document.createRange();
      const words = sentence.textContent ?? "";
      range.setStart(sentence, words.length - words.trimStart().length);
      range.setEnd(sentence, words.trimEnd().length);
      return {
        lineTop: box.top,
        takeBackRows: [...range.getClientRects()]
          .filter((row) => row.width > 8)
          .map((row) => ({
            left: (row.left - box.left) / box.width,
            top: (row.top - box.top) / box.height,
            width: row.width / box.width,
            height: row.height / box.height,
          })),
      };
    });
    await buy.close();
    await narrow.locator("not-yours-label .label").waitFor();
    const narrowBoxAfter = await narrow.screenshot({ clip: narrowClip });
    await narrow.close();
    await game.locator("not-yours-label .label").waitFor();
    await game.setViewportSize({ width: 580, height: 600 });
    const closeBox = await game.screenshot({ clip: await boxClip(game, 112) });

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
      narrowBoxBefore,
      narrowBoxAfter,
      buyBefore,
      buyAfter,
      buyLineTop: lineTop / buyHeight,
      filmPage,
      line,
      takeBackRows,
      popup,
    };
  } finally {
    await context.close();
  }
}
