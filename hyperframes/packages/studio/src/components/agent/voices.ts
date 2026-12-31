import { create } from "zustand";
import type { VoiceSettings } from "../../../vite.agent";
import { agentJson } from "./agentStore";
import { chatFilm } from "./chatFilm";

/** A voice the person added by its id. */
export interface MyVoice {
  id: string;
  name: string;
  language: string;
}

export interface Option {
  value: string;
  label: string;
}

export interface Model extends Option {
  /** The languages it reads; empty when ElevenLabs does not say. */
  languages: string[];
}

export interface ElevenLabsAccount {
  hasKey: boolean;
  voices: Option[];
  models: Model[];
  /** Why the account's own list of models could not be read. */
  modelsError?: string;
}

const V2 = ["en", "de", "fr", "es", "pt", "it", "ja"];
const NO_VIETNAMESE = /^eleven_(multilingual_v[12]|monolingual_v1|turbo_v2|flash_v2)$/;
/** From ElevenLabs' documentation, for a key that may not read the list itself. */
const KNOWN_MODELS: Model[] = [
  { value: "eleven_v3", label: "Eleven v3 (diễn cảm nhất)", languages: [...V2, "vi"] },
  { value: "eleven_flash_v2_5", label: "Flash v2.5 (nhanh, rẻ)", languages: [...V2, "vi"] },
  { value: "eleven_turbo_v2_5", label: "Turbo v2.5", languages: [...V2, "vi"] },
  { value: "eleven_multilingual_v2", label: "Multilingual v2 (ổn định)", languages: V2 },
];

/** Only the models that can read this language. */
export const modelOptions = (language: string, models: Model[]): Model[] =>
  (models.length ? models : KNOWN_MODELS).filter(
    ({ languages }) => !languages.length || languages.includes(language),
  );

export const LANGUAGES: Option[] = [
  { value: "en", label: "Tiếng Anh" },
  { value: "vi", label: "Tiếng Việt" },
  { value: "de", label: "Tiếng Đức" },
  { value: "fr", label: "Tiếng Pháp" },
  { value: "es", label: "Tiếng Tây Ban Nha" },
  { value: "pt", label: "Tiếng Bồ Đào Nha" },
  { value: "it", label: "Tiếng Ý" },
  { value: "ja", label: "Tiếng Nhật" },
];

export const languageName = (code = "en") =>
  LANGUAGES.find(({ value }) => value === code)?.label ?? code;

/** The voices on this computer. They read English only. */
export const LOCAL_VOICES: Option[] = [
  { value: "bm_george", label: "George (British man)" },
  { value: "am_michael", label: "Michael (American man)" },
  { value: "am_adam", label: "Adam (American man)" },
  { value: "bf_emma", label: "Emma (British woman)" },
  { value: "bf_isabella", label: "Isabella (British woman)" },
  { value: "af_heart", label: "Heart (American woman)" },
  { value: "af_nova", label: "Nova (American woman)" },
  { value: "af_sky", label: "Sky (American woman)" },
];

const VOICE_ID = /^[A-Za-z0-9]{10,40}$/;

/** An id alone, or the address of a voice's page with the id in it. */
export function voiceIdIn(typed: string): string | null {
  const text = typed.trim();
  const id = /[?&]voiceId=([A-Za-z0-9]+)/.exec(text)?.[1] ?? text;
  return VOICE_ID.test(id) ? id : null;
}

/** The person's own voices of that language first, then those in the ElevenLabs account. */
export function elevenOptions(language: string, mine: MyVoice[], account: Option[]): Option[] {
  const own = mine
    .filter((voice) => voice.language === language)
    .map(({ id, name }) => ({ value: id, label: `★ ${name}` }));
  const taken = new Set(mine.map(({ id }) => id));
  return [...own, ...account.filter(({ value }) => !taken.has(value))];
}

/** What stays possible when the language changes: the computer's voices read only English. */
export function inLanguage(voice: VoiceSettings, language: string, mine: MyVoice[]): VoiceSettings {
  const engine = language === "en" ? voice.engine : "elevenlabs";
  const kept = mine.find(({ id }) => id === voice.elevenVoice);
  const own = mine.find((one) => one.language === language);
  const elevenVoice =
    own && kept?.language !== language
      ? own.id
      : kept && kept.language !== language
        ? ""
        : voice.elevenVoice;
  const reads = language !== "vi" || (voice.elevenModel && !NO_VIETNAMESE.test(voice.elevenModel));
  const elevenModel = reads ? voice.elevenModel : "eleven_v4";
  return { ...voice, language, engine, elevenVoice, elevenModel };
}

/** The voices of the account, asked for once. */
export const useAccountVoices = create<{
  voices: Option[];
  models: Model[];
  load: () => Promise<void>;
}>((set) => ({
  voices: [],
  models: [],
  load: async () => {
    const { voices, models } = await agentJson<ElevenLabsAccount>("elevenlabs");
    set({ voices, models });
  },
}));

const place = (film: string) => `film-voice?${new URLSearchParams({ film })}`;

export const saveFilmVoice = (film: string, voice: VoiceSettings) =>
  agentJson<VoiceSettings>(place(film), { method: "POST", body: JSON.stringify(voice) });

/** The language and narrator of the chat's film; null while it follows the settings. */
export const useFilmVoice = create<{
  voice: VoiceSettings | null;
  load: () => Promise<void>;
  save: (voice: VoiceSettings) => Promise<void>;
}>((set) => ({
  voice: null,
  load: async () => {
    const film = chatFilm();
    if (film) set({ voice: await agentJson<VoiceSettings | null>(place(film)) });
  },
  save: async (voice) => {
    const film = chatFilm();
    if (film) set({ voice: await saveFilmVoice(film, voice) });
  },
}));
