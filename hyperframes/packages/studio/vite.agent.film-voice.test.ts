// @vitest-environment node
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { actsTags, modelFor } from "./vite.agent.elevenlabs.mjs";
import { languageLine, readFilmVoice, saveFilmVoice, tagLine } from "./vite.agent.film-voice";
import { changeNarrator } from "./vite.agent.narrator.mjs";
import { speak, withoutTags } from "./vite.agent.voice.mjs";

const VOICE = {
  language: "vi",
  engine: "elevenlabs" as const,
  voice: "bm_george",
  elevenVoice: "abcDEF1234567890",
  elevenModel: "eleven_multilingual_v2",
  speed: 1,
};
let folder = "";
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "film-voice-"));
});
afterEach(() => rm(folder, { recursive: true, force: true }));

it("keeps a film's language and narrator with the film", async () => {
  expect(await readFilmVoice(folder)).toBeNull();
  await saveFilmVoice(folder, JSON.stringify({ ...VOICE, key: "secret" }));
  expect(await readFilmVoice(folder)).toEqual(VOICE);
  await expect(
    saveFilmVoice(folder, JSON.stringify({ ...VOICE, language: "--x" })),
  ).rejects.toThrow();
  await writeFile(join(folder, "giong-doc.json"), "damaged");
  expect(await readFilmVoice(folder)).toBeNull();
});

it("never gives Vietnamese to a model or a voice that cannot read it", async () => {
  expect(modelFor("vi", "eleven_multilingual_v2")).toBe("eleven_v4");
  expect(modelFor("vi", "eleven_v3")).toBe("eleven_v3");
  expect(modelFor("vi", "eleven_v4_turbo")).toBe("eleven_v4_turbo");
  expect(modelFor("vi", "eleven_flash_v2")).toBe("eleven_v4");
  expect(modelFor("en", "eleven_multilingual_v2")).toBe("eleven_multilingual_v2");
  const local = { ...VOICE, engine: "kokoro" };
  await expect(speak("Xin chào", local, join(folder, "a.wav"))).rejects.toThrow("English only");
  expect(languageLine("vi")).toContain("Vietnamese");
  expect(languageLine()).toContain("English");
});

it("offers acting tags only to a model that acts them, and never lets another read them", async () => {
  const v4 = { ...VOICE, elevenModel: "eleven_v4" };
  expect(actsTags(v4)).toBe(true);
  expect(actsTags({ ...v4, elevenModel: "eleven_v3" })).toBe(true);
  const flash = { ...VOICE, elevenModel: "eleven_flash_v2_5" };
  expect(actsTags(flash)).toBe(false);
  expect(actsTags({ ...v4, engine: "kokoro" })).toBe(false);
  expect(tagLine(v4)).toContain("[whispering]");
  expect(tagLine(flash)).toContain("cannot act");
  expect(tagLine()).toContain("cannot act");
  expect(withoutTags("[sigh] Oh, you [dry amusement] again…")).toBe("Oh, you again…");
  await expect(speak("[sigh]", v4, join(folder, "a.wav"))).rejects.toThrow("empty");
});

it("changes the narrator by name, for this run and the next", async () => {
  const account = async () => ({
    voices: [{ value: "acc1", label: "George · male" }],
    models: [
      { value: "eleven_v4", label: "Eleven v4", languages: ["vi", "en"] },
      { value: "eleven_v4_turbo", label: "Eleven v4 Turbo", languages: ["vi", "en"] },
      { value: "eleven_flash_v2", label: "Eleven Flash v2", languages: ["en"] },
    ],
  });
  const settings = {
    project: folder,
    voice: { ...VOICE, elevenModel: "eleven_flash_v2_5" },
    myVoices: [{ id: "ghost1", name: "Truyện ma" }],
  };
  const change = (wish: object) => changeNarrator(wish, settings, account);
  expect((await change({})).models).toEqual(["Eleven v4", "Eleven v4 Turbo"]);
  expect(await readFilmVoice(folder)).toBeNull();
  await change({ model: "eleven v4", voice: "truyện ma" });
  expect(settings.voice).toMatchObject({ elevenModel: "eleven_v4", elevenVoice: "ghost1" });
  expect(await readFilmVoice(folder)).toEqual(settings.voice);
  await expect(change({ model: "v4" })).rejects.toThrow("not clear");
  await expect(change({ model: "flash" })).rejects.toThrow("not there");
  await expect(change({ speed: 9 })).rejects.toThrow("speed");
});
