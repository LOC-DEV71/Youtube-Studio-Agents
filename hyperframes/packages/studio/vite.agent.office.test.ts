// @vitest-environment node
import { expect, it, vi } from "vitest";
import type { Job } from "./vite.agent.job";
import type { SavedMessage } from "./vite.agent.library";
import { howItEnded, office } from "./vite.agent.office";

vi.mock("./vite.agent.films", async (original) => ({
  ...(await original<object>()),
  listFilms: async () => [{ name: "phim", changed: 1 }],
  filmFolder: (name: string) => `/films/${name}`,
}));

const said = (...from: SavedMessage["from"][]) =>
  from.map((one, id) => ({ id, from: one, text: "x" }));

it("tells unfinished work from finished work", () => {
  expect(howItEnded(said("you", "tool", "agent"))).not.toContain("UNFINISHED");
  for (const last of ["you", "tool", "error"] as const)
    expect(howItEnded(said("you", "agent", last))).toContain("UNFINISHED");
  expect(howItEnded(said("you", "error", "note"))).toContain("UNFINISHED");
  expect(howItEnded([])).toBe("nothing was asked yet");
});

it("passes no order on for a film that does not exist", async () => {
  const told: unknown[] = [];
  const order = { what: "order", film: "../khong-co", request: "làm tiếp" };
  await expect(office(order, undefined, (event) => told.push(event) > 0)).rejects.toThrow(
    "no film",
  );
  expect(told).toEqual([]);
});

it("hands out a film's folder for Drive only while nobody works on it", async () => {
  const wish = { what: "folder", film: "phim" };
  const on = (film: string) =>
    ({ running: () => true, info: { mode: "film", film } }) as unknown as Job;
  await expect(office(wish, on("phim"), () => true)).rejects.toThrow("working on this film");
  expect(await office(wish, on("phim khác"), () => true)).toEqual({ project: "/films/phim" });
  await expect(office({ ...wish, film: "../x" }, undefined, () => true)).rejects.toThrow("no film");
});
