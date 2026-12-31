// @vitest-environment node
import { mkdir, mkdtemp, readFile, readdir, rm, utimes, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { profileFor } from "./vite.agent.chrome.mjs";
import { wav } from "./vite.agent.elevenlabs.mjs";
import { validVoice } from "./vite.agent.voice.mjs";
import { answer, findMedia, saveMedia, makePictures } from "./vite.agent.media.mjs";

let root = "";
const settings = () => ({
  sources: ["folder"],
  folder: join(root, "clips"),
  project: join(root, "film"),
});

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "agent-media-"));
  await mkdir(join(root, "clips", "sea"), { recursive: true });
  await mkdir(join(root, "film"));
  await writeFile(join(root, "clips", "sea", "wreck.mp4"), "clip");
  await writeFile(join(root, "clips", "notes.txt"), "private");
  await writeFile(join(root, "secret.png"), "outside");
});
afterEach(() => rm(root, { recursive: true, force: true }));

describe("the assistant's media tools", () => {
  it("find a clip in the chosen folder and save it with its credit, without overwriting", async () => {
    const { found } = await findMedia({ query: "wreck", kind: "video" }, settings());
    expect(found).toHaveLength(1);
    const { id } = found[0];
    expect((await saveMedia({ id, name: "../../ship" }, settings())).saved).toBe("assets/ship.mp4");
    expect((await saveMedia({ id, name: "ship" }, settings())).saved).toBe("assets/ship-2.mp4");
    const credits = await readFile(join(root, "film", "assets", "NGUON.txt"), "utf8");
    expect(credits).toContain("ship.mp4 | ");
    expect(await readdir(join(root, "film"))).toEqual(["assets"]);
  });
  it("refuse files outside the folder, other file types and places switched off", async () => {
    for (const id of [
      "folder:../secret.png",
      `folder:${join(root, "secret.png")}`,
      "folder:notes.txt",
      "nasa:PIA00001",
      "https://evil.example/a.png",
    ]) {
      await expect(saveMedia({ id }, settings())).rejects.toThrow();
    }
  });
  it("see only what the browser saved in the last hour, not the rest of Downloads", async () => {
    const downloads = join(root, "clips");
    await writeFile(join(downloads, "new.mp4"), "flow");
    await writeFile(join(downloads, "old.mp4"), "family");
    await utimes(join(downloads, "old.mp4"), new Date(0), new Date(0));
    const flow = { ...settings(), sources: ["downloads"], downloads };
    const { found } = await findMedia({ query: "", kind: "video" }, flow);
    expect(found.map(({ title }) => title)).toEqual(["new.mp4"]);
    await expect(saveMedia({ id: "downloads:old.mp4" }, flow)).rejects.toThrow();
    expect((await saveMedia({ id: "downloads:new.mp4" }, flow)).saved).toBe("assets/new.mp4");
  });
  it("report a failure to the assistant instead of crashing", async () => {
    const params = { name: "save_media", arguments: { id: "nasa:x" } };
    expect(await answer({ method: "tools/call", params }, settings())).toMatchObject({
      isError: true,
    });
  });
});

it("picks the Chrome profile by its account, and none for an account it does not know", () => {
  const state = { profile: { info_cache: { "Profile 4": { user_name: "Film@example.com" } } } };
  expect(profileFor("film@example.com ", state)).toBe("Profile 4");
  expect(profileFor("other@example.com", state)).toBeUndefined();
  expect(
    profileFor("", { profile: { info_cache: { Default: { user_name: "" } } } }),
  ).toBeUndefined();
});

it("checks the voice settings and wraps ElevenLabs sound as a WAV", () => {
  const eleven = { engine: "elevenlabs", speed: 1, elevenVoice: "a1", elevenModel: "m_1" };
  expect(validVoice(eleven)).toBe(true);
  expect(validVoice({ ...eleven, elevenVoice: "../x" })).toBe(false);
  expect(validVoice({ engine: "kokoro", voice: "bm_george", speed: 1 })).toBe(true);
  const file = wav(Buffer.alloc(48_000));
  expect(file.toString("latin1", 0, 4)).toBe("RIFF");
  expect(file.readUInt32LE(4)).toBe(file.length - 8);
  expect(file.readUInt32LE(28)).toBe(48_000); // so 48 000 bytes last one second
});

it("makes pictures three at a time, and one that fails does not cost the others", async () => {
  let now = 0;
  let most = 0;
  const ask = async ({ name }: { name: string }) => {
    most = Math.max(most, ++now);
    await new Promise((done) => setTimeout(done, 5));
    now--;
    if (name === "b") throw new Error("no quota");
    return { answer: `assets/${name}.png` };
  };
  const pictures = ["a", "b", "c", "d", "e"].map((name) => ({ name, prompt: name }));
  const made = await makePictures({ pictures }, {}, ask);
  expect(most).toBe(3);
  expect(made.pictures.map(({ name }: { name: string }) => name)).toEqual([
    "a",
    "b",
    "c",
    "d",
    "e",
  ]);
  expect(made.pictures[1]).toEqual({ name: "b", error: "no quota" });
});

it("paints again when two painters hand in the same picture", async () => {
  const project = join(root, "twins");
  await mkdir(join(project, "assets"), { recursive: true });
  const asked: string[] = [];
  const ask = async ({ name }: { name: string }) => {
    asked.push(name);
    const again = asked.filter((one) => one === name).length > 1;
    await writeFile(join(project, "assets", `${name}.png`), again ? name : "same");
    return { answer: `assets/${name}.png` };
  };
  const pictures = ["hill", "plain"].map((name) => ({ name, prompt: name }));
  const made = await makePictures({ pictures }, { project }, ask);
  expect(asked).toHaveLength(3);
  expect(made.pictures.every(({ error }: { error?: string }) => !error)).toBe(true);
});

it("leaves saving to Drive and clearing to the secretary", async () => {
  const asked: unknown[] = [];
  const app = createServer(async (req, res) => {
    let body = "";
    for await (const part of req) body += part;
    asked.push(JSON.parse(body));
    res.end(JSON.stringify({ project: join(root, "film") }));
  });
  await new Promise<void>((ready) => app.listen(0, "127.0.0.1", ready));
  try {
    const url = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
    const helper = { ...settings(), project: root, findOnly: true, office: { url, token: "x" } };
    const driveTools = async (whose: object) => {
      const { tools } = await answer({ method: "tools/list", params: {} }, whose);
      return tools
        .map(({ name }: { name: string }) => name)
        .filter((n: string) => /^drive/.test(n));
    };
    expect(await driveTools(settings())).toEqual(["drive_back"]);
    expect(await driveTools({ ...settings(), findOnly: true })).toEqual([]);
    expect(await driveTools(helper)).toEqual(["drive_save", "drive_clean", "drive_back"]);

    const clean = {
      method: "tools/call",
      params: { name: "drive_clean", arguments: { film: "p" } },
    };
    expect((await answer(clean, settings())).content[0].text).toBe("Unknown tool");
    // Nothing was saved from that folder, so nothing may go.
    expect((await answer(clean, helper)).content[0].text).toContain("Not on Google Drive yet");
    expect(asked).toEqual([{ what: "folder", film: "p" }]);
  } finally {
    app.close();
  }
});
