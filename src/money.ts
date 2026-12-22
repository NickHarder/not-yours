/**
 * Prices as the stores write them on their buttons ("Buy HD $14.99", "Rent 3,49 €", "₹ 1,499"),
 * and how many rentals a purchase costs.
 */

/** A price, in hundredths of its currency. */
export interface Money {
  /** The currency as the store wrote it: "$", "€", "zł", "R$". */
  readonly currencySymbol: string;
  readonly minorUnits: number;
}

/**
 * A currency as stores write it, before or after the number. Letters count as part of a dollar sign
 * only when they name a dollar ("CDN$"): Prime Video's button reads "Rent UHD$4.99".
 */
const CURRENCY =
  "(?<![A-Za-z])(?:CDN|CLP|COL|AU|CA|HK|MX|NT|NZ|US|A|C|R|S)\\$|[$£€¥₹₩₺₴₸₫฿₱₪]|zł|Kč|kr\\.?|руб\\.?|CHF|USD|EUR|GBP|Rp|RM|S/\\.?";

/** Digits, in groups of three or not, with an optional two-digit part. */
const AMOUNT =
  "\\d{1,3}(?:[.,'’\\u00a0\\u202f ]\\d{3})+(?:[.,]\\d{2})?(?!\\d)|\\d+(?:[.,]\\d{2})?(?!\\d)";

/** A price in words: a currency then an amount, or an amount then a currency. */
const PRICE_PATTERN = new RegExp(
  `(${CURRENCY})\\s?(${AMOUNT})|(?<![\\d.,])(${AMOUNT})\\s?(${CURRENCY})`,
  "g",
);

/** Every price in some words, in order, zero prices included. */
function pricesIn(words: string): Money[] {
  return [...words.matchAll(PRICE_PATTERN)].map((match) => {
    const amount = match[2] ?? match[3] ?? "0";
    const hasFraction = /[.,]\d{2}$/.test(amount);
    const digits = Number(amount.replace(/\D/g, ""));
    return {
      currencySymbol: match[1] ?? match[4] ?? "",
      minorUnits: hasFraction ? digits : digits * 100,
    };
  });
}

/**
 * Read the first price in some words.
 *
 * @param words - Words that may hold a price, such as a button's.
 * @returns The price, or null when there is none or it is zero.
 */
export function moneyIn(words: string): Money | null {
  const [first] = pricesIn(words);
  return first === undefined || first.minorUnits === 0 ? null : first;
}

/**
 * Read the last price in some words: on a sale, stores write the old price and then the new one.
 *
 * @param words - A button's words.
 * @returns The price, or null when there is none or it is zero.
 */
export function lastMoneyIn(words: string): Money | null {
  const last = pricesIn(words).at(-1);
  return last === undefined || last.minorUnits === 0 ? null : last;
}

/**
 * Whether some words say an item costs nothing: every price in them is zero, or they start with
 * "Free". "$0.00 or $4.99 to buy" is not free.
 *
 * @param words - A price's words.
 * @returns Whether they do.
 */
export function saysFree(words: string): boolean {
  const prices = pricesIn(words);
  return prices.length > 0
    ? prices.every((price) => price.minorUnits === 0)
    : /^free\b/i.test(words);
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
