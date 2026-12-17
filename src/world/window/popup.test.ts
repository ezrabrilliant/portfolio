import { describe, expect, it } from "vitest";
import { POPUP_PREFIX, isWindowPopup, placeSecond, popupFeatures, popupUrl, readPlace } from "./popup";

const mon = { x: 0, y: 0, w: 1920, h: 1080 };
const place = (left: number, top: number, width: number, height: number) => ({ left, top, width, height });

describe("isWindowPopup", () => {
  it("knows a window the button opened by its name", () => {
    expect(POPUP_PREFIX).toBe("ezra-window-");
    expect(isWindowPopup("ezra-window-k2")).toBe(true);
  });
  it("a tab without that name is not one", () => {
    expect(isWindowPopup("")).toBe(false);
    expect(isWindowPopup("some-other-window")).toBe(false);
  });
});

describe("placeSecond", () => {
  it("goes to the right of the window when there is room", () => {
    expect(placeSecond(place(100, 50, 800, 700), mon)).toEqual({ ...place(900, 50, 800, 700), squeezed: false });
  });
  it("goes to the left when the right has no room", () => {
    expect(placeSecond(place(1000, 50, 800, 700), mon)).toEqual({ ...place(200, 50, 800, 700), squeezed: false });
  });
  it("takes the right half of the screen when neither side has room", () => {
    expect(placeSecond(place(200, 50, 1600, 900), mon)).toEqual({ ...place(960, 0, 960, 900), squeezed: true });
  });
  it("keeps the top within the monitor", () => {
    expect(placeSecond(place(100, 600, 800, 700), mon)).toMatchObject({ left: 900, top: 380, squeezed: false });
    expect(placeSecond(place(100, -40, 800, 700), mon)).toMatchObject({ top: 0 });
  });
  it("works on a monitor left of the primary (negative coordinates)", () => {
    const left = { x: -1920, y: 0, w: 1920, h: 1080 };
    expect(placeSecond(place(-1800, 0, 800, 600), left)).toMatchObject({ left: -1000, top: 0, squeezed: false });
  });
  it("never makes the squeezed window taller than the monitor", () => {
    expect(placeSecond(place(0, 0, 1920, 1400), mon)).toEqual({ ...place(960, 0, 960, 1080), squeezed: true });
  });
});

describe("popupUrl", () => {
  it("is this page with only the Window view switch and the place, whatever the query and hash were", () => {
    expect(popupUrl("https://ezra.dev/?stop=3#x", place(900, 50, 800, 700))).toBe("https://ezra.dev/?window&place=900,50,800,700");
  });
  it("keeps the path, and rounds to whole pixels", () => {
    expect(popupUrl("http://localhost:4173/world/?window&at=1,2,3,4", place(-1000.4, 50.6, 800, 700))).toBe(
      "http://localhost:4173/world/?window&place=-1000,51,800,700",
    );
  });
});

describe("readPlace", () => {
  it("reads back what popupUrl wrote", () => {
    const url = new URL(popupUrl("https://ezra.dev/?stop=3#x", place(900, 50, 800, 700)));
    expect(readPlace(url.search)).toEqual(place(900, 50, 800, 700));
    expect(readPlace("?window&place=-1000,0,800,600")).toEqual(place(-1000, 0, 800, 600));
  });
  it("is null for a missing or malformed place", () => {
    expect(readPlace("?window")).toBeNull();
    expect(readPlace("?place=1,2")).toBeNull();
    expect(readPlace("?place=a,b,c,d")).toBeNull();
    expect(readPlace("?place=1,2,,4")).toBeNull();
    expect(readPlace("?place=1,2,0,4")).toBeNull();
  });
});

describe("popupFeatures", () => {
  it("asks for a popup at the place, its inner size the outer size less this window's frame", () => {
    expect(popupFeatures(place(900, 50, 800, 700), { dw: 16, dh: 79 })).toBe("popup=yes,left=900,top=50,width=784,height=621");
  });
  it("rounds to whole pixels", () => {
    expect(popupFeatures(place(960.5, 0, 683.5, 900), { dw: 0, dh: 0 })).toBe("popup=yes,left=961,top=0,width=684,height=900");
  });
});
