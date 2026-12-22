// @vitest-environment happy-dom
/**
 * The line's words (`src/label-view.ts`): the license sentence with the store's owner, the rental
 * count and the copy-you-keep link when they apply and are on, and the softer DRM-free line.
 */
import { describe, expect, it } from "vitest";

import { labelView, searchTitle } from "../src/label-view.ts";
import { LINE_LANGUAGES, type LineLanguage, lineLanguageFor } from "../src/line-words.ts";
import { DEFAULT_SETTINGS } from "../src/settings.ts";
import type { PageReading } from "../src/stores.ts";

/** A reading with an anchor nobody looks at. */
function reading(overrides: Partial<PageReading>): PageReading {
  return {
    storeId: "steam",
    kind: "game",
    title: "Example Dungeon",
    button: document.createElement("button"),
    anchor: document.createElement("div"),
    buyPrice: { currencySymbol: "$", minorUnits: 2499 },
    rentPrice: null,
    isDrmFree: false,
    ...overrides,
  };
}

describe("the line", () => {
  it("says a game is a license and links to a GOG search", () => {
    const view = labelView(reading({}), DEFAULT_SETTINGS);
    expect(view.tone).toBe("license");
    expect(`${view.lead} ${view.body}`).toBe(
      "License, not a copy. Steam can take this from your library.",
    );
    expect(view.copyLink).toEqual({
      words: "Look for a DRM-free copy on GOG",
      address: "https://www.gog.com/en/games?query=Example%20Dungeon",
    });
    expect(view.rentals).toBeNull();
    expect(view.why).toContain("a license to play it in Steam's apps");
    expect(view.why).toContain("The Crew");
  });

  it("counts rentals for a film and offers no copy link", () => {
    const view = labelView(
      reading({
        storeId: "prime-video",
        kind: "film",
        title: "Example Heist",
        buyPrice: { currencySymbol: "$", minorUnits: 1499 },
        rentPrice: { currencySymbol: "$", minorUnits: 399 },
      }),
      DEFAULT_SETTINGS,
    );
    expect(view.body).toBe("Amazon can take this from your library.");
    expect(view.rentals).toBe("Buying costs about 4 rentals.");
    expect(view.copyLink).toBeNull();
    expect(view.why).toContain("551 films");
  });

  it("leaves out the count and the link when they're switched off", () => {
    const settings = { ...DEFAULT_SETTINGS, showCopyLinks: false, showRentals: false };
    const film = labelView(
      reading({ kind: "film", rentPrice: { currencySymbol: "$", minorUnits: 399 } }),
      settings,
    );
    expect(film.rentals).toBeNull();
    expect(labelView(reading({}), settings).copyLink).toBeNull();
  });

  it("links books to Bookshop.org and audiobooks to Libro.fm, by a clean title", () => {
    const book = labelView(
      reading({ storeId: "kindle", kind: "ebook", title: "The Example Voyage: A Novel" }),
      DEFAULT_SETTINGS,
    );
    expect(book.copyLink?.address).toBe(
      "https://bookshop.org/search?keywords=The%20Example%20Voyage&format=ebook",
    );
    const audiobook = labelView(
      reading({ storeId: "audible", kind: "audiobook", title: "The Example Voyage" }),
      DEFAULT_SETTINGS,
    );
    expect(audiobook.copyLink?.address).toBe("https://libro.fm/search?q=The%20Example%20Voyage");
  });

  it("says the GOG copy is for a PC on a console's store", () => {
    const view = labelView(reading({ storeId: "xbox" }), DEFAULT_SETTINGS);
    expect(view.copyLink?.words).toBe("Look for a DRM-free PC copy on GOG");
  });

  it("has no link when the page has no title", () => {
    expect(labelView(reading({ title: null }), DEFAULT_SETTINGS).copyLink).toBeNull();
  });

  it("is softer for an ebook sold without DRM", () => {
    const view = labelView(
      reading({ storeId: "kindle", kind: "ebook", isDrmFree: true }),
      DEFAULT_SETTINGS,
    );
    expect(view.tone).toBe("drm-free");
    expect(view.lead).toBe("Sold without DRM.");
    expect(view.body).toContain("Amazon may let you download a copy to keep.");
    expect(view.copyLink).toBeNull();
  });

  it("still draws, quickly, from a title that is broken or endless", () => {
    const broken = labelView(reading({ title: "Example \ud83d Dungeon" }), DEFAULT_SETTINGS);
    expect(broken.copyLink?.address).toBe("https://www.gog.com/en/games?query=Example%20Dungeon");
    const startedAt = performance.now();
    for (const piece of ["(", "(book ", " ", "PS4 & ", "\u{1f600}"]) {
      const view = labelView(reading({ title: `x${piece.repeat(200_000)}` }), DEFAULT_SETTINGS);
      expect(view.copyLink?.address.length).toBeLessThan(2000);
    }
    expect(performance.now() - startedAt).toBeLessThan(200);
  });

  it("never shouts", () => {
    const view = labelView(reading({}), DEFAULT_SETTINGS);
    expect(JSON.stringify(view)).not.toMatch(/!/);
  });

  it("shortens store titles to what another store would know", () => {
    expect(searchTitle("Example Dungeon™ - Digital Deluxe Edition")).toBe("Example Dungeon");
    expect(searchTitle("The Example Voyage (Kindle Edition)")).toBe("The Example Voyage");
    expect(searchTitle("Example Atlas: Maps of Nowhere")).toBe("Example Atlas");
    expect(searchTitle("Example Racer (Xbox One & Xbox Series X|S)")).toBe("Example Racer");
    expect(searchTitle("Example Racer")).toBe("Example Racer");
    expect(searchTitle("Example Tide (The Example Saga Book 2)")).toBe("Example Tide");
    expect(searchTitle("EXAMPLE RACER PS4 & PS5")).toBe("EXAMPLE RACER");
    expect(searchTitle("Example (Almost) Everything")).toBe("Example (Almost) Everything");
    expect(searchTitle("(2049)")).toBe("(2049)");
  });
});

describe("the line in the page's language", () => {
  it("follows the language the page declares, and falls back to English", () => {
    expect(lineLanguageFor("de-DE")).toBe("de");
    expect(lineLanguageFor("es-us")).toBe("es");
    expect(lineLanguageFor("pt_BR")).toBe("pt");
    expect(lineLanguageFor("JA")).toBe("ja");
    for (const other of ["", "ar", "xx", "constructor", "__proto__", "english"]) {
      expect(lineLanguageFor(other)).toBe("en");
    }
  });

  it("says every part in every language, with the owner, the count and the shop", () => {
    const seen = new Set<string>();
    for (const language of LINE_LANGUAGES) {
      for (const kind of ["game", "film", "ebook", "audiobook"] as const) {
        const view = labelView(
          reading({ kind, rentPrice: { currencySymbol: "$", minorUnits: 500 } }),
          DEFAULT_SETTINGS,
          language,
        );
        expect(view.language).toBe(language);
        expect(view.body).toContain("Steam");
        expect(view.rentals).toContain("5");
        expect(view.why).toContain("Steam");
        expect(view.why).toMatch(kind === "audiobook" ? /./ : /202[456]/);
        expect(JSON.stringify(view)).not.toMatch(/[!！]|undefined/);
        seen.add(view.why);
      }
      const game = labelView(reading({ storeId: "xbox" }), DEFAULT_SETTINGS, language);
      expect(game.copyLink?.words).toMatch(/PC.*GOG|GOG.*PC/);
      const free = labelView(reading({ isDrmFree: true }), DEFAULT_SETTINGS, language);
      expect(free.lead).toContain("DRM");
      expect(free.body).toContain("Steam");
    }
    expect(seen.size).toBe(LINE_LANGUAGES.length * 4);
  });

  it("opens GOG in the page's language only where GOG has that shop", () => {
    const addressIn = (language: LineLanguage) =>
      labelView(reading({}), DEFAULT_SETTINGS, language).copyLink?.address;
    expect(addressIn("de")).toBe("https://www.gog.com/de/games?query=Example%20Dungeon");
    expect(addressIn("ja")).toBe("https://www.gog.com/en/games?query=Example%20Dungeon");
  });
});
