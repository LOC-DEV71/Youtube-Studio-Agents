/** ElevenLabs narration, paid from the person's own account through the key they typed in. */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

const API = "https://api.elevenlabs.io";
/** Outside the films and the settings file, so sharing either never gives the key away. */
const KEY_FOLDER = join(homedir(), ".studio-lam-phim");
const KEY_FILE = join(KEY_FOLDER, "elevenlabs.key");
const RATE = 24_000; // The best uncompressed quality every plan may ask for.

const readKey = () => readFile(KEY_FILE, "utf8").catch(() => "");

async function call(path, key, init = {}) {
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: { "xi-api-key": key, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(120_000),
  });
  if (response.ok) return response;
  const { detail } = await response.json().catch(() => ({}));
  // A key is made with a tick for each thing it may do.
  const missing = /missing the permission (\w+)/.exec(detail?.message ?? "")?.[1];
  if (missing) throw new Error(`This ElevenLabs key lacks the permission ${missing}.`);
  if (response.status === 401 && detail?.status !== "quota_exceeded")
    throw new Error(`ElevenLabs refused the key: ${detail?.message ?? "wrong key"}`);
  throw new Error(`ElevenLabs: ${detail?.message ?? `status ${response.status}`}`);
}

/** What this account can use. The key itself is never sent back to the page. */
export async function elevenLabsStatus(key) {
  const used = key ?? (await readKey());
  if (!used) return { hasKey: false, voices: [], models: [] };
  let modelsError;
  const [voices, models] = await Promise.all([
    call("/v2/voices?page_size=100", used).then((response) => response.json()),
    // Only fills a menu: without this permission the usual model still reads.
    call("/v1/models", used).then(
      (response) => response.json(),
      (error) => {
        modelsError = error.message;
        return [];
      },
    ),
  ]);
  return {
    hasKey: true,
    voices: voices.voices.map(({ voice_id: value, name, labels }) => ({
      value,
      label: [name, labels?.gender, labels?.accent].filter(Boolean).join(" · "),
    })),
    models: models
      .filter((model) => model.can_do_text_to_speech)
      .map(({ model_id: value, name: label, languages = [] }) => ({
        value,
        label,
        languages: languages.map(({ language_id: id }) => id.slice(0, 2)),
      })),
    modelsError,
  };
}

export async function elevenLabsUsage() {
  const key = await readKey();
  if (!key) return [];
  const plan = await (await call("/v1/user/subscription", key)).json();
  const { character_count: used, character_limit: limit } = plan;
  const left = Math.max(0, limit - used);
  return [
    {
      label: "Credits",
      amount: `${left.toLocaleString("vi-VN")} / ${limit.toLocaleString("vi-VN")}`,
      left: limit ? Math.round((left / limit) * 100) : 0,
      resets: plan.next_character_count_reset_unix ?? undefined,
    },
  ];
}

/** Saves a key only once ElevenLabs has accepted it; an empty one forgets the saved key. */
export async function saveElevenLabsKey(key) {
  const typed = String(key ?? "").trim();
  if (!typed) {
    await rm(KEY_FILE, { force: true });
    return { hasKey: false, voices: [], models: [] };
  }
  if (!/^[\x21-\x7e]{10,200}$/.test(typed)) throw new Error("This does not look like a key.");
  const status = await elevenLabsStatus(typed);
  await mkdir(KEY_FOLDER, { recursive: true });
  await writeFile(KEY_FILE, typed, { mode: 0o600 });
  return status;
}

export function wav(pcm, rate = RATE) {
  const head = Buffer.alloc(44);
  head.write("RIFF", 0);
  head.writeUInt32LE(36 + pcm.length, 4);
  head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20); // PCM
  head.writeUInt16LE(1, 22); // mono
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write("data", 36);
  head.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([head, pcm]);
}

/** These never learned Vietnamese, and refuse to be told the language. Newer ones do both. */
const OLD_MODEL = /^eleven_(multilingual_v[12]|monolingual_v1|turbo_v2|flash_v2)$/;

export const modelFor = (language, model) =>
  language === "vi" && (!model || OLD_MODEL.test(model)) ? "eleven_v4" : model;

/**
 * Only the v3 and v4 families act out tags such as [whispering]; the others read them aloud.
 * @param {{ engine: string, language?: string, elevenModel?: string }} voice
 */
export const actsTags = ({ engine, language, elevenModel }) =>
  engine === "elevenlabs" && /^eleven_v[34]/.test(modelFor(language, elevenModel) ?? "");

export async function speakElevenLabs(text, settings, output) {
  const { elevenVoice, language, speed } = settings;
  const model = modelFor(language, settings.elevenModel);
  const key = await readKey();
  if (!key) throw new Error("Type your ElevenLabs key in the settings first.");
  const response = await call(
    `/v1/text-to-speech/${encodeURIComponent(elevenVoice)}?output_format=pcm_${RATE}`,
    key,
    {
      method: "POST",
      body: JSON.stringify({
        text,
        ...(model ? { model_id: model } : {}),
        ...(language && model && !OLD_MODEL.test(model) ? { language_code: language } : {}),
        // v4 has no speed setting: its pace comes from tags.
        ...(/^eleven_v4/.test(model ?? "")
          ? {}
          : { voice_settings: { speed: Math.min(1.2, Math.max(0.7, speed)) } }),
      }),
    },
  );
  const pcm = Buffer.from(await response.arrayBuffer());
  await writeFile(output, wav(pcm));
  return Math.round((pcm.length / 2 / RATE) * 1000) / 1000;
}
