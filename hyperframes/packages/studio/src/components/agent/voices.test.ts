// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { elevenOptions, inLanguage, modelOptions, voiceIdIn } from "./voices";

const mine = [
  { id: "viet123456789", name: "Kể chuyện", language: "vi" },
  { id: "eng1234567890", name: "Space", language: "en" },
];
const voice = {
  engine: "kokoro" as const,
  voice: "bm_george",
  speed: 1,
  elevenVoice: "eng1234567890",
  elevenModel: "",
};

describe("the narrator of a film", () => {
  it("takes a voice id, also out of an address, and nothing else", () => {
    expect(voiceIdIn(" viet123456789 ")).toBe("viet123456789");
    expect(voiceIdIn("https://elevenlabs.io/app/voice-library?voiceId=viet123456789")).toBe(
      "viet123456789",
    );
    expect(voiceIdIn("Kể chuyện")).toBeNull();
    expect(voiceIdIn("../../x")).toBeNull();
  });
  it("moves to ElevenLabs and a voice of that language when it is not English", () => {
    expect(inLanguage(voice, "vi", mine)).toMatchObject({
      language: "vi",
      engine: "elevenlabs",
      elevenVoice: "viet123456789",
      elevenModel: "eleven_v4",
    });
    expect(inLanguage({ ...voice, elevenModel: "eleven_v4" }, "vi", mine).elevenModel).toBe(
      "eleven_v4",
    );
    expect(inLanguage(voice, "de", mine).elevenVoice).toBe("");
    expect(inLanguage(voice, "en", mine)).toMatchObject({
      engine: "kokoro",
      elevenVoice: "eng1234567890",
    });
  });
  it("offers only models that read the language, from the account when it gives them", () => {
    const names = (language: string) => modelOptions(language, []).map(({ value }) => value);
    expect(names("en")).toContain("eleven_multilingual_v2");
    expect(names("vi")).not.toContain("eleven_multilingual_v2");
    const real = [
      { value: "new", label: "New", languages: ["vi"] },
      { value: "old", label: "Old", languages: ["en"] },
    ];
    expect(modelOptions("vi", real).map(({ value }) => value)).toEqual(["new"]);
  });
  it("lists the person's own voices of that language first, each once", () => {
    const account = [
      { value: "eng1234567890", label: "Space" },
      { value: "adam", label: "Adam" },
    ];
    expect(elevenOptions("vi", mine, account)).toEqual([
      { value: "viet123456789", label: "★ Kể chuyện" },
      { value: "adam", label: "Adam" },
    ]);
  });
});
