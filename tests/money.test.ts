/**
 * Prices on buttons and the rental count (`src/money.ts`).
 */
import { describe, expect, it } from "vitest";

import { moneyIn, rentalsPerPurchase } from "../src/money.ts";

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

  it("counts rentals per purchase, rounded, from two up", () => {
    const dollars = (minorUnits: number) => ({ currencySymbol: "$" as const, minorUnits });
    expect(rentalsPerPurchase(dollars(1499), dollars(399))).toBe(4);
    expect(rentalsPerPurchase(dollars(1999), dollars(599))).toBe(3);
    expect(rentalsPerPurchase(dollars(599), dollars(499))).toBeNull();
    expect(rentalsPerPurchase(dollars(1499), null)).toBeNull();
    expect(rentalsPerPurchase(dollars(1499), { currencySymbol: "£", minorUnits: 399 })).toBeNull();
  });
});
