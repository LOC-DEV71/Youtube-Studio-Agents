// @vitest-environment node
import { expect, it } from "vitest";
import { clearBackground } from "./vite.agent.cutout.mjs";

const SIZE = 40;
const picture = (colourAt: (x: number, y: number) => number[]) =>
  Buffer.from(
    Array.from({ length: SIZE * SIZE }, (_, i) => [
      ...colourAt(i % SIZE, Math.floor(i / SIZE)),
      255,
    ]).flat(),
  );
const MAGENTA = [255, 0, 255];
const GREEN = [30, 120, 40];

it("keeps the thing, clears the flat colour and trims to what is left", () => {
  const pixels = picture((x, y) => (x >= 10 && x < 20 && y >= 12 && y < 30 ? GREEN : MAGENTA));
  expect(clearBackground(pixels, SIZE, SIZE)).toEqual({ x: 6, y: 8, width: 18, height: 26 });
  expect(pixels[3]).toBe(0);
  expect([...pixels.subarray((15 * SIZE + 15) * 4, (15 * SIZE + 15) * 4 + 4)]).toEqual([
    ...GREEN,
    255,
  ]);
});

it("refuses a background that is a scene, and a picture with nothing on it", () => {
  const scene = picture((_, y) => (y < 20 ? [120, 180, 255] : GREEN));
  expect(() => clearBackground(scene, SIZE, SIZE)).toThrow("not one flat colour");
  expect(() =>
    clearBackground(
      picture(() => MAGENTA),
      SIZE,
      SIZE,
    ),
  ).toThrow("Nothing was left");
});

it("leaves none of the flat colour on the edge", () => {
  const mixed = GREEN.map((value, c) => Math.round((value + MAGENTA[c]) / 2));
  const pixels = picture((x) => (x < 20 ? MAGENTA : x === 20 ? mixed : x < 35 ? GREEN : MAGENTA));
  clearBackground(pixels, SIZE, SIZE);
  const edge = pixels.subarray((5 * SIZE + 20) * 4, (5 * SIZE + 20) * 4 + 4);
  expect([...edge.subarray(0, 3)]).toEqual(GREEN);
  expect(edge[3]).toBeGreaterThan(110);
  expect(edge[3]).toBeLessThan(145);
});
