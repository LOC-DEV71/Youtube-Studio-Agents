// @vitest-environment node
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { shelfFind, shelfKeep, shelfTake } from "./vite.agent.shelf.mjs";

let root = "";
let one: { project: string; shelf: string };
let two: { project: string; shelf: string };
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "shelf-"));
  one = { project: join(root, "one"), shelf: join(root, "shelf") };
  two = { project: join(root, "two"), shelf: join(root, "shelf") };
  for (const folder of ["assets", "lib"])
    await mkdir(join(one.project, folder), { recursive: true });
  await writeFile(join(one.project, "assets/ship-cut.png"), "ship");
  await writeFile(join(one.project, "lib/submarine.js"), "sub");
  await writeFile(join(one.project, "index.html"), "film");
});
afterEach(() => rm(root, { recursive: true, force: true }));

it("hands a thing of one film to the next", async () => {
  await Promise.all([
    shelfKeep({ file: "assets/ship-cut.png", name: "Wooden Ship", about: "sailing ship" }, one),
    shelfKeep({ file: "lib/submarine.js", name: "submarine", about: "makeSubmarine(S)" }, one),
  ]);
  expect((await shelfFind({ words: "old ship" }, two)).items).toEqual([
    { name: "wooden-ship", file: "wooden-ship.png", about: "sailing ship" },
  ]);
  expect((await shelfFind({}, two)).total).toBe(2);
  expect(await shelfTake({ name: "submarine" }, two)).toMatchObject({ saved: "lib/submarine.js" });
  expect(await readFile(join(two.project, "lib/submarine.js"), "utf8")).toBe("sub");
});

it("shares only pictures and parts, and never overwrites", async () => {
  const about = "x";
  await expect(shelfKeep({ file: "index.html", name: "a", about }, one)).rejects.toThrow("Give a");
  await expect(shelfKeep({ file: "../x.png", name: "a", about }, one)).rejects.toThrow("Give a");
  await shelfKeep({ file: "lib/submarine.js", name: "a", about }, one);
  await expect(shelfKeep({ file: "lib/submarine.js", name: "a", about }, one)).rejects.toThrow(
    "taken",
  );
  await shelfTake({ name: "a" }, two);
  await writeFile(join(two.project, "lib/a.js"), "changed");
  expect(await shelfTake({ name: "a" }, two)).toMatchObject({ already: "lib/a.js" });
  expect(await readFile(join(two.project, "lib/a.js"), "utf8")).toBe("changed");
});
