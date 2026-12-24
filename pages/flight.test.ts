import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { HOME_DIR, homeFiles } from "./home";

const root = process.cwd();
const radio = join(root, HOME_DIR, "radio");
const source = (name: string) => readFileSync(join(radio, name), "utf8");

// Run the same unbundled, DOM-free simulation as the static side page.
const course = "../prototypes/flat/radio/course.js";
const { routes, newTrip, airspace, advance, aligned, legSeconds, ringsPerLeg } = await import(course);

describe("Air Mail on Ezra FM", () => {
  it("offers every project exactly once across the flight routes", () => {
    const ids = [...source("index.html").matchAll(/<section id="([^"]+)"/g)].map((m) => m[1]);
    expect(routes.flat().sort()).toEqual(ids.filter((id) => id !== "intro").sort());
    for (const stops of routes) expect(stops).toHaveLength(3);
  });

  it("ships all flight modules and loads them on demand", () => {
    const served = new Set(homeFiles(root).map((file) => file.path));
    expect(source("radio.js")).toContain("import('./flight.js')");
    for (const file of ["flight.js", "course.js", "sky.js", "biplane.js"]) {
      expect(source("index.html")).not.toContain(file);
      expect(served.has("radio/" + file)).toBe(true);
    }
  });

  it("banks the wings in opposite directions without clipping the model", async () => {
    const model = "../prototypes/flat/radio/biplane.js";
    const { makePlane } = await import(model);
    let pixels = new Uint8ClampedArray(0);
    const context = {
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: (frame: { data: typeof pixels }) => { pixels = frame.data; },
    };
    const canvas = { width: 0, height: 0, getContext: () => context };
    const renderer = new Function("document", source("islands.js") + "\nreturn islandRenderer;")({
      createElement: () => canvas,
    });
    const render = makePlane(renderer);
    function wingHeight(bank: number) {
      render(0, 0.37, 1, bank);
      const rightWing = renderer.cx + 60;
      let top = canvas.height;
      for (let y = 0; y < canvas.height; y++) {
        if (pixels[(y * canvas.width + rightWing) * 4 + 3]) top = Math.min(top, y);
      }
      expect(top).toBeLessThan(canvas.height);
      expect(pixels.slice(-canvas.width * 4).some(Boolean)).toBe(false);
      return top;
    }
    expect(wingHeight(0.52)).toBeGreaterThan(wingHeight(-0.52));
  });

  it.each([[276, 597], [490, 304]])("can fly a perfect route at %i by %i", (width, height) => {
    const field = airspace(width, height);
    for (const [index, stops] of routes.entries()) {
      const trip = newTrip(index);
      let crossings = 0;
      for (const gate of trip.gates) {
        advance(trip, gate, field, gate.time - trip.time + 0.01, () => crossings++);
        expect(gate.hit).toBe(true);
        expect(trip.next).toBe(crossings);
      }
      advance(trip, trip, field, 10, () => crossings++);
      expect(trip.done).toBe(true);
      expect(trip.time).toBe(stops.length * legSeconds);
      expect(trip.leg).toBe(stops.length - 1);
      expect(trip.score).toBe(ringsPerLeg * stops.length);
      expect(trip.streak).toBe(trip.score);
      expect(crossings).toBe(trip.score);
    }
  });

  it("uses the ring radius and resolves crossings once, including misses and pauses", () => {
    const trip = newTrip(0);
    const field = airspace(490, 304);
    expect(aligned(trip, { x: 0, y: field.radius / field.y * 0.99 }, field)).toBe(true);
    expect(aligned(trip, { x: field.radius / field.x * 1.01, y: 0 }, field)).toBe(false);
    let count = 0;
    const step = (seconds: number) => advance(trip, { x: 0, y: 0 }, field, seconds, () => count++);
    step(trip.gates[0].time);
    expect(trip.streak).toBe(1);
    step(0);
    expect(count).toBe(1);
    step(trip.gates[1].time - trip.time);
    expect(count).toBe(2);
    expect(trip.streak).toBe(0);
    expect(trip.score).toBe(1);
    step(100);
    step(2);
    expect(count).toBe(trip.gates.length);
    expect(trip.done).toBe(true);
  });
});
