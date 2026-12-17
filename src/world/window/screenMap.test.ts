import { describe, expect, it } from "vitest";
import { MAP_H, MAP_W, mapScale, toMap } from "./screenMap";

describe("mapScale", () => {
  it("fits a 16:9 monitor into the map by its width", () => {
    expect(MAP_W).toBe(220);
    expect(MAP_H).toBe(124);
    expect(mapScale({ w: 1920, h: 1080 })).toBe(220 / 1920);
  });
  it("fits a portrait monitor by its height", () => {
    expect(mapScale({ w: 1080, h: 1920 })).toBe(124 / 1920);
  });
  it("fits any box given", () => {
    expect(mapScale({ w: 1000, h: 500 }, { w: 100, h: 100 })).toBe(0.1);
  });
  it("is 0 for a monitor of no size, so nothing is drawn", () => {
    expect(mapScale({ w: 0, h: 1080 })).toBe(0);
    expect(mapScale({ w: 1920, h: 0 })).toBe(0);
  });
});

describe("toMap", () => {
  it("scales a rectangle", () => {
    expect(toMap(0.5, { x: 10, y: 20, w: 100, h: 50 })).toEqual({ x: 5, y: 10, w: 50, h: 25 });
  });
});
