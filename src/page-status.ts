/**
 * What the popup asks the open tab, and what the content script answers: which store's item the
 * page sells, and whether its Buy button carries the line. It stays inside the extension.
 */
import { STORE_IDS, type StoreId } from "./store-ids.ts";

/** The popup's question. */
export const PAGE_STATUS_QUESTION = "not-yours-page-status";

/** The content script's answer. */
export interface PageStatus {
  /** The store whose item the page sells, or null when no Buy button was found. */
  readonly storeId: StoreId | null;
  /** Whether the line is on the page now. */
  readonly isLabeled: boolean;
}

/**
 * Read an answer, which is missing on a page the content script doesn't run on.
 *
 * @param answer - What came back.
 * @returns The status, or null.
 */
export function pageStatusFrom(answer: unknown): PageStatus | null {
  if (typeof answer !== "object" || answer === null) {
    return null;
  }
  const { storeId, isLabeled } = answer as Record<string, unknown>;
  return {
    storeId: STORE_IDS.find((id) => id === storeId) ?? null,
    isLabeled: isLabeled === true,
  };
}
