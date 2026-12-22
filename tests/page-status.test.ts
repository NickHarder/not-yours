/**
 * The popup's question to the open tab (`src/page-status.ts`): good answers kept, the rest dropped.
 */
import { describe, expect, it } from "vitest";

import { pageStatusFrom } from "../src/page-status.ts";

describe("what a page says about itself", () => {
  it("reads a store page's answer", () => {
    const status = { storeId: "steam", isLabeled: true };
    expect(pageStatusFrom(status)).toEqual(status);
  });

  it("is null without an answer, and drops what it doesn't know", () => {
    expect(pageStatusFrom(undefined)).toBeNull();
    expect(pageStatusFrom({ storeId: "elsewhere", isLabeled: "yes" })).toEqual({
      storeId: null,
      isLabeled: false,
    });
  });
});
