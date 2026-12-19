// @vitest-environment happy-dom
/**
 * The store rules (`src/stores.ts`), on made-up pages in each store's markup (`tests/pages/`):
 * the right store and kind, the line's anchor, the prices; nothing on free, print or unknown pages.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { readStorePage, saysDrmFree, wordsOf } from "../src/stores.ts";

/** Parse a made-up page from `tests/pages/`. */
function page(fileName: string): Document {
  const html = readFileSync(join(import.meta.dirname, "pages", fileName), "utf8");
  return new DOMParser().parseFromString(html, "text/html");
}

describe("the store rules", () => {
  it("labels a paid Steam game after its own purchase box, not the edition below it", () => {
    const document = page("steam-game.html");
    const reading = readStorePage(document, "https://store.steampowered.com/app/123/Example/");
    expect(reading).toMatchObject({
      storeId: "steam",
      kind: "game",
      title: "Example Dungeon",
      buyPrice: { currencySymbol: "$", minorUnits: 2499 },
      rentPrice: null,
      isDrmFree: false,
    });
    expect(reading?.anchor.id).toBe("game_area_purchase_section_add_to_cart_1");
  });

  it("leaves a free Steam game alone", () => {
    const document = page("steam-free.html");
    expect(readStorePage(document, "https://store.steampowered.com/app/9/Arena/")).toBeNull();
  });

  it("labels a Kindle book after its 1-Click form", () => {
    const document = page("kindle-book.html");
    const reading = readStorePage(document, "https://www.amazon.com/Example-Voyage/dp/B0EXAMPLE1");
    expect(reading).toMatchObject({
      storeId: "kindle",
      kind: "ebook",
      title: "The Example Voyage: A Novel",
      buyPrice: { currencySymbol: "$", minorUnits: 1199 },
      isDrmFree: false,
    });
    expect(reading?.anchor.id).toBe("buyOneClick");
  });

  it("notices a Kindle book sold without DRM", () => {
    const document = page("kindle-drm-free.html");
    const reading = readStorePage(document, "https://www.amazon.com/dp/B0EXAMPLE1");
    expect(reading?.isDrmFree).toBe(true);
  });

  it("leaves print books alone, and reads an Audible audiobook on Amazon as Audible", () => {
    expect(
      readStorePage(page("amazon-paperback.html"), "https://www.amazon.com/dp/0000000001"),
    ).toBeNull();
    const reading = readStorePage(
      page("amazon-audiobook.html"),
      "https://www.amazon.com/dp/B0AUDIO",
    );
    expect(reading).toMatchObject({ storeId: "audible", kind: "audiobook" });
  });

  it("reads both prices on Prime Video, after the action box", () => {
    const document = page("prime-video-film.html");
    const reading = readStorePage(document, "https://www.amazon.com/gp/video/detail/B0FILM/");
    expect(reading).toMatchObject({
      storeId: "prime-video",
      kind: "film",
      title: "Example Heist",
      buyPrice: { minorUnits: 1499 },
      rentPrice: { minorUnits: 399 },
    });
    expect(reading?.anchor.getAttribute("data-testid")).toBe("dv-action-box");
  });

  it("reads Apple TV's Buy and Rent buttons", () => {
    const reading = readStorePage(
      page("apple-tv-film.html"),
      "https://tv.apple.com/us/movie/example-heist/umc.cmc.1",
    );
    expect(reading).toMatchObject({
      storeId: "apple-tv",
      buyPrice: { minorUnits: 1999 },
      rentPrice: { minorUnits: 599 },
    });
    expect(reading?.anchor.className).toBe("button-group");
  });

  it("reads a Google Play ebook, skipping the sample and wishlist, and sees DRM free", () => {
    const reading = readStorePage(
      page("google-play-book.html"),
      "https://play.google.com/store/books/details?id=x",
    );
    expect(reading).toMatchObject({
      storeId: "google-play",
      kind: "ebook",
      buyPrice: { minorUnits: 999 },
      isDrmFree: true,
    });
  });

  it("reads PlayStation's price from its offer, and Xbox's from the button, skipping gifts", () => {
    const playStation = readStorePage(
      page("playstation-game.html"),
      "https://store.playstation.com/en-us/product/UP0000-EXAMPLE",
    );
    expect(playStation).toMatchObject({
      storeId: "playstation",
      kind: "game",
      title: "Example Racer",
      buyPrice: { minorUnits: 6999 },
    });
    const xbox = readStorePage(
      page("xbox-game.html"),
      "https://www.xbox.com/en-US/games/store/example-racer/9NEXAMPLE",
    );
    expect(xbox).toMatchObject({ storeId: "xbox", buyPrice: { minorUnits: 5999 } });
    expect(wordsOf(xbox?.anchor.firstElementChild as Element)).toBe("BUY $59.99");
  });

  it("reads Audible's Buy button and ignores the trial", () => {
    const reading = readStorePage(
      page("audible-book.html"),
      "https://www.audible.com/pd/The-Example-Voyage/B0AUDIO",
    );
    expect(reading).toMatchObject({
      storeId: "audible",
      kind: "audiobook",
      buyPrice: { minorUnits: 2495 },
    });
  });

  it("reads nothing on other addresses or pages it can't place", () => {
    expect(
      readStorePage(page("steam-game.html"), "https://www.gog.com/en/game/example"),
    ).toBeNull();
    expect(readStorePage(page("steam-game.html"), "not an address")).toBeNull();
    expect(readStorePage(page("kindle-book.html"), "https://www.amazon.com/s?k=voyage")).toBeNull();
  });

  it("draws nothing when the Buy button isn't on screen", () => {
    const document = page("prime-video-film.html");
    const hidden = (element: Element) => !/^buy/i.test(wordsOf(element));
    expect(
      readStorePage(document, "https://www.primevideo.com/detail/0EXAMPLE/", hidden),
    ).toBeNull();
  });

  it("knows the words stores use for DRM-free", () => {
    expect(saysDrmFree("This content is DRM free.")).toBe(true);
    expect(saysDrmFree("sold without Digital Rights Management software (DRM) applied")).toBe(true);
    expect(saysDrmFree("This content is DRM protected.")).toBe(false);
    expect(saysDrmFree("This title is not DRM-free.")).toBe(false);
  });
});
