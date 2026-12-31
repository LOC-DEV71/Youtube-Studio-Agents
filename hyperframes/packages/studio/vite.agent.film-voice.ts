/** Each film keeps its own language and narrator, so channels in different languages do not mix. */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { VoiceSettings } from "./vite.agent";
import { actsTags } from "./vite.agent.elevenlabs.mjs";
import { keepVoice, VOICE_FILE } from "./vite.agent.narrator.mjs";
import { validVoice } from "./vite.agent.voice.mjs";

/** Null for a film without one: it follows the settings. */
export async function readFilmVoice(folder: string): Promise<VoiceSettings | null> {
  try {
    const voice = JSON.parse(await readFile(join(folder, VOICE_FILE), "utf8"));
    return validVoice(voice) ? voice : null;
  } catch {
    return null;
  }
}

export async function saveFilmVoice(folder: string, body: string): Promise<VoiceSettings> {
  return keepVoice(folder, JSON.parse(body));
}

/** Said with every request: the rules go only to a new chat, and the language may change later. */
export function languageLine(language = "en"): string {
  const name = new Intl.DisplayNames(["en"], { type: "language" }).of(language);
  return `Language of this film: ${name}. Narration, captions, on-screen text and its YouTube texts are in ${name}, unless this request asks for a translation. What exists already is not translated or recorded again unless asked.`;
}

/** Said with every request too: the person may change the narrator's model halfway. */
export function tagLine(voice?: VoiceSettings): string {
  if (!voice || !actsTags(voice))
    return "The narrator of this film cannot act out tags such as [whispering]: write plain sentences, and shape them with punctuation. When the person wants more feeling in the voice, offer to change to Eleven v4 with change_narrator; when they already asked for v4, just do it.";
  return `The narrator of this film acts out audio tags in make_narration: any short English direction in square brackets that a voice actor could follow, before the words it colours, such as [whispering], [sigh], [long pause] or [trembling, barely audible]. Direct it like an actor: choose, invent and combine what the moment needs, and leave plain what needs nothing. Asked for another mood, rewrite the tags and record those lines again. Tags are for the voice only: no sound effects, no SSML, never in captions or other texts. Unasked, do not record again just for tags: it costs credits.`;
}
