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

  it("reads a Google Play film whose price comes first, on sale, and matches the rental", () => {
    const reading = readStorePage(
      page("google-play-film.html"),
      "https://play.google.com/store/movies/details/Example_Heist?id=x.P",
    );
    expect(reading).toMatchObject({
      storeId: "google-play",
      kind: "film",
      title: "Example Heist",
      buyPrice: { minorUnits: 1499 },
      rentPrice: { minorUnits: 399 },
    });
    expect(reading?.anchor.className).toBe("row");
  });

  it("reads a Google Play ebook button that never says Buy, and ignores DRM talk in reviews", () => {
    const reading = readStorePage(
      page("google-play-ebook-sale.html"),
      "https://play.google.com/store/books/details/Example_Atlas?id=x",
    );
    expect(reading).toMatchObject({
      kind: "ebook",
      buyPrice: { minorUnits: 299 },
      isDrmFree: false,
    });
    const audiobook = page("google-play-ebook-sale.html");
    for (const words of audiobook.querySelectorAll("button span")) {
      words.textContent = "$17.99 Audiobook";
    }
    expect(
      readStorePage(audiobook, "https://play.google.com/store/audiobooks/details/Atlas?id=x"),
    ).toMatchObject({ kind: "audiobook", buyPrice: { minorUnits: 1799 } });
  });

  it("reads Fandango's buttons, never its menu's Buy Tickets", () => {
    const address = "https://athome.fandango.com/content/browse/details/Example-Heist/1";
    const document = page("fandango-film.html");
    expect(readStorePage(document, address)).toMatchObject({
      storeId: "fandango",
      buyPrice: { minorUnits: 2499 },
      rentPrice: { minorUnits: 599 },
    });
    document.getElementById("hero")?.remove();
    expect(readStorePage(document, address)).toBeNull();
  });

  it("never takes a store's menu for its Buy button before the page has loaded", () => {
    const document = page("playstation-game.html");
    document.querySelector('[data-qa="mfeCtaMain"]')?.remove();
    expect(
      readStorePage(document, "https://store.playstation.com/en-us/concept/10002861"),
    ).toBeNull();
  });

  it("goes outward from the buttons to the first place with room, or draws nothing", () => {
    const address = "https://athome.fandango.com/content/browse/details/Example-Heist/1";
    const document = page("fandango-film.html");
    const shown = () => true;
    const reading = readStorePage(document, address, shown, (place) => place.id === "hero");
    expect(reading?.anchor.id).toBe("hero");
    expect(readStorePage(document, address, shown, () => false)).toBeNull();
  });

  it("compares the rental of the same quality", () => {
    const document = page("prime-video-film.html");
    const box = document.querySelector('[data-testid="dv-action-box"]') as Element;
    box.innerHTML =
      "<button>Rent UHD$5.99</button><button>Rent HD$3.99</button><button>Buy HD(Extras included)$14.99</button>";
    expect(
      readStorePage(document, "https://www.primevideo.com/region/na/detail/B0EXAMPLE/"),
    ).toMatchObject({ buyPrice: { minorUnits: 1499 }, rentPrice: { minorUnits: 399 } });
  });

  it("reads Steam in any language and currency, and on bundle pages", () => {
    const reading = readStorePage(
      page("steam-game-german.html"),
      "https://store.steampowered.com/app/123/Example_Dungeon/?l=german",
    );
    expect(reading).toMatchObject({
      title: "Example Dungeon",
      buyPrice: { currencySymbol: "€", minorUnits: 2499 },
    });
    expect(
      readStorePage(page("steam-game.html"), "https://store.steampowered.com/bundle/1/Example/"),
    ).not.toBeNull();
  });

  it("leaves things you hold alone: Steam's hardware, and Game Pass, sold as a subscription", () => {
    expect(
      readStorePage(page("steam-hardware.html"), "https://store.steampowered.com/app/1/Pad/"),
    ).toBeNull();
    expect(
      readStorePage(
        page("xbox-game.html"),
        "https://www.xbox.com/en-us/games/store/xbox-game-pass-ultimate/cfq7ttc0khs0",
      ),
    ).toBeNull();
  });

  it("reads Amazon's 2026 book page, which names the format beside the author", () => {
    const address = "https://www.amazon.com/dp/B0EXAMPLE1";
    const document = page("kindle-book-2026.html");
    expect(readStorePage(document, address)).toMatchObject({
      storeId: "kindle",
      kind: "ebook",
      buyPrice: { minorUnits: 1499 },
    });
    const price = document.querySelector(".apex-pricetopay-accessibility-label") as Element;
    price.textContent = "$0.00 with 100 percent savings";
    expect(readStorePage(document, address)).toBeNull();
    expect(readStorePage(page("amazon-audiobook-2026.html"), address)).toMatchObject({
      storeId: "audible",
      kind: "audiobook",
      buyPrice: { minorUnits: 2522 },
    });
  });

  it("leaves a hardcover alone when its publisher is Audible Studios", () => {
    const document = page("amazon-audiobook-2026.html");
    const byline = document.getElementById("bylineInfo") as Element;
    byline.textContent = "A. Writer (Author), Audible Studios (Publisher) Format: Hardcover";
    const chosen = document.querySelector(".a-button-selected") as Element;
    chosen.textContent = "Hardcover";
    expect(readStorePage(document, "https://www.amazon.com/dp/0000000001")).toBeNull();
  });

  it("reads Google Play's buttons in other languages", () => {
    // Each pair as the live store wrote it in December 2026.
    const films: Array<[string, string]> = [
      ["Für 7,99 $ kaufen", "Für 4,99 $ ausleihen"],
      ["Acheter pour 7,99 $US", "Louer pour 4,99 $US"],
      ["Comprar por $7.99", "Alquilar por $4.99"],
      ["Comprar (US$ 7,99)", "Alugar (US$ 4,99)"],
      ["Acquista a 7,99 USD", "Noleggia a 4,99 USD"],
      ["Kopen voor US$ 7,99", "Huren voor US$ 4,99"],
      ["Kup za 7,99 USD", "Wypożycz za 4,99 USD"],
      ["Köp för 7,99 US$", "Hyr för 4,99 US$"],
      ["Satın Al ($7,99)", "Kirala ($4,99)"],
      ["購入 $7.99", "レンタル $4.99"],
      ["購買：US$7.99", "租借：US$4.99"],
      ["구매 US$7.99", "대여 US$4.99"],
    ];
    for (const [buy, rent] of films) {
      const document = page("google-play-film.html");
      const [buyButton, rentButton] = document.querySelectorAll("button");
      (buyButton as Element).textContent = buy;
      (rentButton as Element).textContent = rent;
      const reading = readStorePage(document, "https://play.google.com/store/movies/details?id=x");
      expect(reading, buy).toMatchObject({
        buyPrice: { minorUnits: 799 },
        rentPrice: { minorUnits: 499 },
      });
    }
    const books = [
      "13,99 $ E-Book für 2,99 $",
      "$13.99 eBook $2.99",
      "US$ 13,99 E-boek US$ 2,99",
      "$13.99 電子書籍 $2.99",
      "14,95 $ Hörbuch für 2,99 $",
      "14,95 $US Livre audio : 2,99 $US",
      "US$14.95 오디오북 US$2.99",
    ];
    for (const words of books) {
      const document = page("google-play-ebook-sale.html");
      (document.querySelector("#buttons button") as Element).textContent = words;
      const reading = readStorePage(document, "https://play.google.com/store/books/details?id=x");
      expect(reading?.buyPrice?.minorUnits, words).toBe(299);
    }
  });

  it("reads PlayStation in any language, by the chosen offer's price", () => {
    const address = "https://store.playstation.com/de-de/concept/1";
    const withOffers = (button: string, chosen: number): Document => {
      const document = page("playstation-game.html");
      const cta = document.querySelector('[data-qa="mfeCtaMain#cta"]') as Element;
      document.querySelector('[data-qa="mfeCtaMain#offer0"]')?.remove();
      ["Enthalten", "€19,99"].forEach((price, offer) => {
        const label = document.createElement("label");
        label.innerHTML = `<input type="radio" name="offer"><span data-qa="mfeCtaMain#offer${offer}#finalPrice">${price}</span>`;
        (label.querySelector("input") as HTMLInputElement).checked = offer === chosen;
        cta.before(label);
      });
      const action = document.querySelector('[data-qa="mfeCtaMain#cta#action"]') as Element;
      action.textContent = button;
      return document;
    };
    expect(readStorePage(withOffers("Abonnieren", 0), address)).toBeNull();
    expect(readStorePage(withOffers("In den Einkaufswagen", 1), address)).toMatchObject({
      storeId: "playstation",
      buyPrice: { currencySymbol: "€", minorUnits: 1999 },
    });
  });

  it("reads Xbox's button in other languages, with the price straight after the word", () => {
    const address = "https://www.xbox.com/de-DE/games/store/example-racer/9NEXAMPLE";
    for (const words of ["BUY$38.99+$59.99", "KAUFEN59,99 €38,99 €+", "購入¥9,240¥6,006+"]) {
      const document = page("xbox-game.html");
      const [buy, gift] = document.querySelectorAll("button");
      (buy as Element).textContent = words;
      (gift as Element).textContent = "EDITION AUSWÄHLEN";
      expect(readStorePage(document, address)?.storeId, words).toBe("xbox");
    }
  });

  it("reads Amazon in Spanish", () => {
    const document = page("kindle-book-2026.html");
    const byline = document.getElementById("bylineInfo") as Element;
    byline.textContent = "de A. Writer (Autor) Formato: Edición Kindle";
    const film = page("prime-video-film.html");
    const [rent, buy] = film.querySelectorAll("button");
    (rent as Element).textContent = "Alquilar UHD$4.99";
    (buy as Element).textContent = "Comprar UHD$14.99 $7.99Oferta por tiempo limitado";
    expect(readStorePage(document, "https://www.amazon.com/-/es/dp/B0EXAMPLE1")?.storeId).toBe(
      "kindle",
    );
    expect(
      readStorePage(film, "https://www.amazon.com/-/es/gp/video/detail/B0FILM/"),
    ).toMatchObject({ buyPrice: { minorUnits: 799 }, rentPrice: { minorUnits: 499 } });
  });

  it("leaves a free Kindle book alone, but not one that is free only with a subscription", () => {
    const address = "https://www.amazon.com/dp/B0EXAMPLE1";
    const document = page("kindle-book.html");
    const price = document.getElementById("kindle-price") as Element;
    price.textContent = "$0.00";
    expect(readStorePage(document, address)).toBeNull();
    price.textContent = "$0.00 or $4.99 to buy";
    expect(readStorePage(document, address)).not.toBeNull();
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
