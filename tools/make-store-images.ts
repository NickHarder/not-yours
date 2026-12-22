/**
 * Draw the Chrome Web Store images into `store/images/` from the real, built extension, in the
 * family's shared frames (`tools/store-frames.ts`, the same file in every extension of the family)
 * and in the brand guide's order: (1) the effect, the line under a game's Buy button; (2) the
 * purchase box without and with the line; (3) the rental count on a film; (4) the popup; (5)
 * privacy, the closing line over four facts. Then the 440x280 small promo tile and the
 * 1400x560 marquee tile. The store pages are the made-up ones in `tests/pages/`.
 *
 * Run after `npm run build`: `node tools/make-store-images.ts` (needs Playwright's Chromium).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { chromium, type Page } from "playwright";

import { takeShots } from "./promo-shots.ts";
import {
  beforeAfterPictures,
  cardPicture,
  croppedPicture,
  type FamilyMember,
  familyClosingLine,
  familyFontFaceCss,
  marqueeTilePage,
  marqueeTileSizeInPixels,
  pictureAreaHeightInPixels,
  privacyFactsPicture,
  screenshotPage,
  screenshotSizeInPixels,
  smallTilePage,
  smallTileSizeInPixels,
} from "./store-frames.ts";

/** The repository's root, one folder above this tool. */
const REPOSITORY_ROOT = join(import.meta.dirname, "..");

/** Where the images go. */
const STORE_IMAGES_FOLDER = join(REPOSITORY_ROOT, "store", "images");

/** Not Yours's deep accent, as in `src/icons/icon.svg`. */
const ACCENT_COLOR = "#4a5568";

/** A PNG as a data address. */
function dataAddressOf(png: Buffer): string {
  return `data:image/png;base64,${png.toString("base64")}`;
}

/** Draw one page of HTML at a size and return it as a PNG, once its pinned font has loaded. */
async function drawImage(
  page: Page,
  size: { width: number; height: number },
  pageHtml: string,
): Promise<Buffer> {
  await page.setViewportSize(size);
  await page.setContent(pageHtml);
  await page.evaluate(() => document.fonts.ready);
  return page.screenshot();
}

/** Write one image into `store/images/`. */
function writeStoreImage(fileName: string, image: Buffer): void {
  writeFileSync(join(STORE_IMAGES_FOLDER, fileName), image);
  console.log(`store/images/${fileName}`);
}

/** Draw every store image. */
async function main(): Promise<void> {
  mkdirSync(STORE_IMAGES_FOLDER, { recursive: true });
  const shots = await takeShots();
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const iconSvg = readFileSync(join(REPOSITORY_ROOT, "src/icons/icon.svg"), "utf8");
  const notYours: FamilyMember = {
    name: "Not Yours",
    deepAccent: ACCENT_COLOR,
    iconDataUrl: `data:image/svg+xml;base64,${Buffer.from(iconSvg).toString("base64")}`,
  };
  const fontFaceCss = familyFontFaceCss(REPOSITORY_ROOT);
  const screenshot = (
    headline: string,
    subline: string | null,
    pictureHtml: string,
  ): Promise<Buffer> =>
    drawImage(
      page,
      screenshotSizeInPixels,
      screenshotPage(fontFaceCss, headline, subline, pictureHtml),
    );
  try {
    writeStoreImage(
      "screenshot-1-effect.png",
      await screenshot(
        "Buy doesn\u2019t always mean yours.",
        "Not Yours says so under the button.",
        croppedPicture(
          dataAddressOf(shots.gamePage),
          620,
          { x: 0, y: 200, width: 620, height: 320 },
          1.5,
        ),
      ),
    );
    writeStoreImage(
      "screenshot-2-before-after.png",
      await screenshot(
        "See the small print at the Buy button.",
        "One plain line, and a link to a copy you can keep.",
        beforeAfterPictures(
          notYours,
          dataAddressOf(shots.narrowBoxBefore),
          dataAddressOf(shots.narrowBoxAfter),
          pictureAreaHeightInPixels.withSubline,
        ),
      ),
    );
    writeStoreImage(
      "screenshot-3-rentals.png",
      await screenshot(
        "See what renting costs instead.",
        "On films, it counts the rentals a purchase costs.",
        croppedPicture(
          dataAddressOf(shots.filmPage),
          560,
          { x: 20, y: 205, width: 520, height: 245 },
          2,
        ),
      ),
    );
    writeStoreImage(
      "screenshot-4-control.png",
      await screenshot(
        "Turn it off for one store, or all.",
        "The popup says what it did on this page.",
        cardPicture(dataAddressOf(shots.popup), 720, pictureAreaHeightInPixels.withSubline),
      ),
    );
    writeStoreImage(
      "screenshot-5-privacy.png",
      await screenshot(
        familyClosingLine,
        null,
        privacyFactsPicture(notYours, [
          "No account, no server.",
          "No network requests.",
          "Reads only its eight stores.",
          "Keeps only your switches.",
        ]),
      ),
    );
    writeStoreImage(
      "promo-tile-440x280.png",
      await drawImage(page, smallTileSizeInPixels, smallTilePage(fontFaceCss, notYours)),
    );
    writeStoreImage(
      "marquee-tile-1400x560.png",
      await drawImage(
        page,
        marqueeTileSizeInPixels,
        marqueeTilePage(
          fontFaceCss,
          notYours,
          cardPicture(dataAddressOf(shots.narrowBoxAfter), 720, 440),
        ),
      ),
    );
  } finally {
    await browser.close();
  }
}

await main();
