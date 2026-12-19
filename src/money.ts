/**
 * Prices as the stores write them on their buttons ("Buy HD $14.99", "Rent £3.49"), and how many
 * rentals a purchase costs.
 */

/** A price in a currency's smallest unit. */
export interface Money {
  readonly currencySymbol: "$" | "£" | "€";
  readonly minorUnits: number;
}

/** A price in words: a currency symbol, then digits with an optional two-digit part. */
const PRICE_PATTERN = /([$£€])\s?(\d{1,4}(?:,\d{3})*)(?:[.,](\d{2}))?(?!\d)/;

/**
 * Read the first price in some words.
 *
 * @param words - Words that may hold a price, such as a button's.
 * @returns The price, or null when there is none or it is zero.
 */
export function moneyIn(words: string): Money | null {
  const match = PRICE_PATTERN.exec(words);
  if (match === null) {
    return null;
  }
  const [, symbol, whole = "0", fraction = "00"] = match;
  const minorUnits = Number(whole.replaceAll(",", "")) * 100 + Number(fraction);
  if (minorUnits === 0) {
    return null;
  }
  return { currencySymbol: symbol as Money["currencySymbol"], minorUnits };
}

/** Below this many rentals, the count says nothing worth a line. */
const FEWEST_RENTALS_WORTH_SAYING = 2;

/**
 * How many rentals the purchase costs, rounded, or null when the prices can't be compared or the
 * answer is under two.
 *
 * @param buyPrice - The purchase price.
 * @param rentPrice - The rental price.
 * @returns The count, or null.
 */
export function rentalsPerPurchase(buyPrice: Money | null, rentPrice: Money | null): number | null {
  if (buyPrice === null || rentPrice === null) {
    return null;
  }
  if (buyPrice.currencySymbol !== rentPrice.currencySymbol) {
    return null;
  }
  const rentals = Math.round(buyPrice.minorUnits / rentPrice.minorUnits);
  return rentals >= FEWEST_RENTALS_WORTH_SAYING ? rentals : null;
}
