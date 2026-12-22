/**
 * Prices on buttons and the rental count (`src/money.ts`).
 */
import { describe, expect, it } from "vitest";

import { lastMoneyIn, moneyIn, rentalsPerPurchase, saysFree } from "../src/money.ts";

describe("prices", () => {
  it("reads prices as stores write them", () => {
    expect(moneyIn("Buy HD $14.99")).toEqual({ currencySymbol: "$", minorUnits: 1499 });
    expect(moneyIn("Rent £3.49")).toEqual({ currencySymbol: "£", minorUnits: 349 });
    expect(moneyIn("€ 20")).toEqual({ currencySymbol: "€", minorUnits: 2000 });
    expect(moneyIn("$1,299.00")).toEqual({ currencySymbol: "$", minorUnits: 129900 });
  });

  it("finds no price in words without one, or a zero price", () => {
    expect(moneyIn("Add to Cart")).toBeNull();
    expect(moneyIn("Try for $0.00")).toBeNull();
    expect(moneyIn("Free To Play")).toBeNull();
  });

  it("reads prices outside the United States", () => {
    const readings: Array<[string, string, number]> = [
      ["24,99€", "€", 2499],
      ["Buy HD 14,99 €", "€", 1499],
      ["59,99zł", "zł", 5999],
      ["R$ 59,99", "R$", 5999],
      ["CDN$ 25.99", "CDN$", 2599],
      ["₹ 1,499", "₹", 149900],
      ["¥ 2,800", "¥", 280000],
      ["1.299,00 €", "€", 129900],
      ["2 599 ₸", "₸", 259900],
    ];
    for (const [words, currencySymbol, minorUnits] of readings) {
      expect(moneyIn(words), words).toEqual({ currencySymbol, minorUnits });
    }
    expect(moneyIn("Buy 4K")).toBeNull();
    // Prime Video writes the quality and the price in elements of their own, with no space between.
    expect(moneyIn("Rent UHD$4.99")).toEqual({ currencySymbol: "$", minorUnits: 499 });
    expect(moneyIn("Rent HDR$4.99")).toEqual({ currencySymbol: "$", minorUnits: 499 });
  });

  it("reads the new price on a sale, and knows free from free with a subscription", () => {
    expect(lastMoneyIn("$13.99 $2.99 Ebook")?.minorUnits).toBe(299);
    expect(moneyIn("-80% $9.99")?.minorUnits).toBe(999);
    expect(saysFree("$0.00")).toBe(true);
    expect(saysFree("Free")).toBe(true);
    expect(saysFree("$0.00 or $4.99 to buy")).toBe(false);
    expect(saysFree("Included")).toBe(false);
  });

  it("counts rentals per purchase, rounded, from two up", () => {
    const dollars = (minorUnits: number) => ({ currencySymbol: "$" as const, minorUnits });
    expect(rentalsPerPurchase(dollars(1499), dollars(399))).toBe(4);
    expect(rentalsPerPurchase(dollars(1999), dollars(599))).toBe(3);
    expect(rentalsPerPurchase(dollars(599), dollars(499))).toBeNull();
    expect(rentalsPerPurchase(dollars(1499), null)).toBeNull();
    expect(rentalsPerPurchase(dollars(1499), { currencySymbol: "£", minorUnits: 399 })).toBeNull();
  });
});
