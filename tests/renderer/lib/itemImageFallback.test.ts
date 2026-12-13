import { describe, expect, it } from "vitest";

import { shouldRetryItemImageFallback } from "../../../src/lib/inventory/cardImage.js";

describe("shouldRetryItemImageFallback", () => {
  it("tries a fallback that arrives after the primary image failed", () => {
    expect(shouldRetryItemImageFallback(true, "primary", "late", null)).toBe(true);
  });

  it("tries a replacement after a previous fallback failed", () => {
    expect(shouldRetryItemImageFallback(true, "primary", "new", "old")).toBe(true);
  });

  it("does not retry the same failed fallback", () => {
    expect(shouldRetryItemImageFallback(true, "primary", "old", "old")).toBe(false);
  });

  it("does not retry the primary URL as a fallback", () => {
    expect(shouldRetryItemImageFallback(true, "primary", "primary", null)).toBe(false);
  });

  it("stays failed when the fallback disappears", () => {
    expect(shouldRetryItemImageFallback(true, "primary", null, "old")).toBe(false);
  });

  it("leaves a working image alone", () => {
    expect(shouldRetryItemImageFallback(false, "primary", "late", null)).toBe(false);
  });
});
