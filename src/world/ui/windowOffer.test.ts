import { describe, expect, it } from "vitest";
import { canOfferWindowView } from "./windowOffer";

describe("canOfferWindowView", () => {
  it("offers Window view on a screen of at least 1024×700 with a fine pointer that can hover", () => {
    expect(canOfferWindowView(true, 1024, 700)).toBe(true);
    expect(canOfferWindowView(true, 1920, 1080)).toBe(true);
  });

  it("not on a smaller screen", () => {
    expect(canOfferWindowView(true, 1023, 700)).toBe(false);
    expect(canOfferWindowView(true, 1024, 699)).toBe(false);
  });

  it("not without a fine pointer that can hover (phones and tablets), however large the screen", () => {
    expect(canOfferWindowView(false, 1920, 1080)).toBe(false);
  });
});
