/** Turns text into a WAV: with ElevenLabs, or with the free Kokoro voice on this machine through this repo's own CLI. */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { actsTags, speakElevenLabs } from "./vite.agent.elevenlabs.mjs";

const REPO = resolve(import.meta.dirname, "../..");
const CLI = [
  join(REPO, "node_modules/tsx/dist/cli.mjs"),
  join(REPO, "packages/cli/src/cli.ts"),
  "tts",
];
/** Under Bun, "node" leads to Bun itself, which cannot run this CLI: look past the folder it adds. */
const NODE =
  (process.env.PATH ?? process.env.Path ?? "")
    .split(delimiter)
    .filter((folder) => folder && !/bun-node/i.test(folder))
    .map((folder) => join(folder, process.platform === "win32" ? "node.exe" : "node"))
    .find((path) => existsSync(path)) ?? "node";
const MAX_TEXT = 10_000;

export function validVoice(settings) {
  const { engine, voice, speed, elevenVoice, elevenModel, language } = settings ?? {};
  if (language !== undefined && !/^[a-z]{2}$/.test(language)) return false;
  if (!Number.isFinite(speed) || speed < 0.5 || speed > 2) return false;
  if (engine === "elevenlabs")
    return /^[A-Za-z0-9]{0,40}$/.test(elevenVoice) && /^[a-z0-9_]{0,60}$/.test(elevenModel);
  return engine === "kokoro" && /^[a-z]{2}_[a-z]{2,20}$/.test(voice);
}

/** Takes out the acting tags, for a voice that would read them aloud. */
export const withoutTags = (text) =>
  text
    .replace(/\[[^\]\n]{1,80}\]/g, " ")
    .replace(/[ \t]{2,}/g, " ")
    .trim();

/** Writes `output` and resolves to its length in seconds. */
export async function speak(script, settings, output) {
  if (!validVoice(settings)) throw new Error("Unknown voice or speed.");
  if (typeof script !== "string" || !withoutTags(script) || script.length > MAX_TEXT)
    throw new Error("The text to read is empty or too long.");
  const text = actsTags(settings) ? script : withoutTags(script);
  if (settings.engine === "elevenlabs") {
    if (!settings.elevenVoice) throw new Error("Choose an ElevenLabs voice in the settings first.");
    return speakElevenLabs(text, settings, output);
  }
  const { voice, speed, language = "en" } = settings;
  if (language !== "en")
    throw new Error("The voice on this computer reads English only. Choose ElevenLabs.");
  const folder = await mkdtemp(join(tmpdir(), "studio-voice-"));
  try {
    // Through a file, so the words can never be read as a command-line option.
    const input = join(folder, "text.txt");
    await writeFile(input, text);
    const args = [...CLI, input, "--output", output, "--voice", voice, "--speed", String(speed)];
    const printed = await new Promise((done, fail) => {
      const child = spawn(NODE, [...args, "--json"], { windowsHide: true });
      let out = "";
      let errors = "";
      child.stdout.on("data", (chunk) => (out += chunk));
      child.stderr.on("data", (chunk) => (errors = (errors + chunk).slice(-1000)));
      child.on("error", fail);
      child.on("close", () => done(out.trim() || errors));
    });
    const line = printed.split("\n").findLast((candidate) => candidate.startsWith("{"));
    const result = line ? JSON.parse(line) : {};
    if (!result.ok) throw new Error(result.error?.message ?? result.message ?? printed.slice(-400));
    return result.durationSeconds;
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
