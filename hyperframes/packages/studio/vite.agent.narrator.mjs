/** The film's narrator, changed in words: "read it with v4", "a bit slower". */
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { actsTags, elevenLabsStatus } from "./vite.agent.elevenlabs.mjs";
import { validVoice } from "./vite.agent.voice.mjs";

export const VOICE_FILE = "giong-doc.json";

export async function keepVoice(folder, given) {
  if (!validVoice(given)) throw new Error("Unknown voice or speed.");
  const { engine, voice, speed, elevenVoice, elevenModel, language } = given;
  const kept = { language, engine, voice, elevenVoice, elevenModel, speed };
  await writeFile(join(folder, VOICE_FILE), `${JSON.stringify(kept, null, 2)}\n`);
  return kept;
}

const bare = (text) => text.toLowerCase().replace(/[\s_.·-]+/g, " ");

/** The one meant by an id or by (part of) a name. A guess between several would cost credits. */
export function pick(list, wanted) {
  const words = bare(String(wanted));
  const exact = list.filter(({ value, label }) => value === wanted || bare(label) === words);
  const found = exact.length ? exact : list.filter(({ label }) => bare(label).includes(words));
  if (found.length === 1) return found[0].value;
  const names = (found.length ? found : list).map(({ label }) => label).join(", ");
  throw new Error(
    `"${wanted}" is ${found.length ? "not clear" : "not there"}. Choose from: ${names}`,
  );
}

export async function changeNarrator(
  { model, voice, speed },
  settings,
  account = elevenLabsStatus,
) {
  const { voices, models } = await account();
  const { language = "en" } = settings.voice ?? {};
  const mine = (settings.myVoices ?? []).map(({ id, name }) => ({ value: id, label: name }));
  const readers = models.filter((one) => !one.languages.length || one.languages.includes(language));
  if (model || voice || speed) {
    const next = { ...settings.voice };
    if (model || voice) next.engine = "elevenlabs";
    if (model) next.elevenModel = pick(readers, model);
    if (voice) next.elevenVoice = pick([...mine, ...voices], voice);
    if (speed) next.speed = Number(speed);
    // The rest of this run reads with it too.
    settings.voice = await keepVoice(settings.project, next);
  }
  const acts = actsTags(settings.voice);
  return {
    now: settings.voice,
    tags: acts
      ? "It acts out audio tags in make_narration: English, in square brackets, before the words, such as [whispering], [sigh], [pause], [slowly]. Few of them, and never in captions."
      : "It cannot act out tags: write plain sentences.",
    models: readers.map(({ label }) => label),
    voices: [...mine, ...voices].map(({ label }) => label),
  };
}

export const NARRATOR_TOOL = {
  name: "change_narrator",
  description:
    "Change who reads this film: the ElevenLabs model, the voice or the speed, by name, only when the person asks for it. Without arguments it tells the present one and what there is to choose. It counts for narration made from now on; what is recorded stays until make_narration makes it again.",
  inputSchema: {
    type: "object",
    properties: {
      model: { type: "string" },
      voice: { type: "string" },
      speed: { type: "number", description: "1 is normal; the v4 models ignore it" },
    },
  },
};
