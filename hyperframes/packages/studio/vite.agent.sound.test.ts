// @vitest-environment node
import { mkdir, mkdtemp, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { addressOf } from "./vite.agent.chrome.mjs";
import { shelfFind, shelfTake } from "./vite.agent.shelf.mjs";
import { isPublicDomain, saveSound } from "./vite.agent.sound.mjs";

const CC0 = '<a href="http://creativecommons.org/publicdomain/zero/1.0/">';
const NC = '<a href="http://creativecommons.org/licenses/by-nc/4.0/">';
const FIRE = "660298__ambient-x__campfire.wav";
let root = "";
const settings = (page = CC0) => ({
  project: join(root, "film"),
  downloads: join(root, "downloads"),
  shelf: join(root, "shelf"),
  readPage: async () => page,
});
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "sound-"));
  await mkdir(join(root, "downloads"));
  for (const name of [FIRE, "1__a__old.wav", "my-song.mp3"])
    await writeFile(join(root, "downloads", name), "sound");
  await utimes(join(root, "downloads", "1__a__old.wav"), new Date(0), new Date(0));
});
afterEach(() => rm(root, { recursive: true, force: true }));

it("sees only fresh Freesound files, not the person's own", async () => {
  expect(await saveSound({}, settings())).toEqual({ downloaded: [FIRE] });
  await expect(saveSound({ file: "my-song.mp3" }, settings())).rejects.toThrow("No such");
});

it("brings a CC0 sound into the film with its source, and to the next film by the shelf", async () => {
  const saved = await saveSound(
    { file: FIRE, name: "Fire crackle", about: "small fire" },
    settings(),
  );
  expect(saved).toEqual({ saved: "assets/fire-crackle.wav", onShelf: true });
  const credits = await readFile(join(root, "film/assets/NGUON.txt"), "utf8");
  expect(credits).toContain("ambient-x | CC0 | https://freesound.org/s/660298/");
  expect((await shelfFind({ words: "fire" }, settings())).items).toHaveLength(1);
  const next = { ...settings(), project: join(root, "next") };
  expect(await shelfTake({ name: "fire-crackle" }, next)).toMatchObject({
    saved: "assets/fire-crackle.wav",
  });
});

it("refuses a sound that may not earn money", async () => {
  await expect(saveSound({ file: FIRE }, settings(NC))).rejects.toThrow("not CC0");
  expect(isPublicDomain(CC0 + NC)).toBe(false);
  expect(isPublicDomain("")).toBe(false);
});

it("opens only Freesound, whatever the words are", () => {
  const url = new URL(addressOf("freesound", "fire & x=https://evil.example"));
  expect(url.host).toBe("freesound.org");
  expect(url.searchParams.get("q")).toBe("fire & x=https://evil.example");
  expect(url.searchParams.get("f")).toBe('license:"Creative Commons 0"');
  expect(addressOf("flow", "words")).toBe("https://labs.google/fx/tools/flow");
  expect(() => addressOf("https://evil.example")).toThrow("Unknown page");
});
