/**
 * DeepSeek as a third assistant. It has no program of its own here: Claude's program runs with
 * DeepSeek's Anthropic-style address, paid from the person's DeepSeek account through their key.
 * https://api-docs.deepseek.com/quick_start/agent_integrations/claude_code
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

const API = "https://api.deepseek.com";
/** Outside the films and the settings file, so sharing either never gives the key away. */
const KEY_FOLDER = join(homedir(), ".studio-lam-phim");
const KEY_FILE = join(KEY_FOLDER, "deepseek.key");

export const deepSeekKey = () => readFile(KEY_FILE, "utf8").catch(() => "");

/** @param {any} answer */
export function modelsFrom(answer) {
  return (answer?.data ?? [])
    .filter(({ id }) => /^[a-z0-9][a-z0-9.-]{0,50}$/i.test(id))
    .map(({ id, name, context_window: context }) => ({
      // The program works with a smaller memory unless the name says the model holds a million.
      value: context >= 1_000_000 ? `${id}[1m]` : id,
      label: name ?? id,
    }));
}

async function call(path, key) {
  const response = await fetch(`${API}${path}`, {
    headers: { Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(20_000),
  });
  if (response.status === 401) throw new Error("DeepSeek refused the key.");
  if (!response.ok) throw new Error(`DeepSeek: status ${response.status}`);
  return response.json();
}

/** The models this key can use, straight from DeepSeek. Asking costs nothing. */
const models = async (key) => modelsFrom(await call("/models", key));

export async function deepSeekUsage() {
  const key = await deepSeekKey();
  if (!key) return [];
  const { balance_infos: balances = [] } = await call("/user/balance", key);
  return balances.map(({ currency, total_balance: total }) => ({
    label: "Balance",
    amount: `${total} ${currency}`,
  }));
}

/** A key that stopped working, or no network, must not hide the other assistants. */
export async function deepSeekStatus() {
  const key = await deepSeekKey();
  const list = key ? await models(key).catch(() => []) : [];
  return { installed: true, signedIn: list.length > 0, models: list };
}

/** Saves a key only once DeepSeek has accepted it; an empty one forgets the saved key. */
export async function saveDeepSeekKey(key) {
  const typed = String(key ?? "").trim();
  if (!typed) await rm(KEY_FILE, { force: true });
  else {
    if (!/^[\x21-\x7e]{10,200}$/.test(typed)) throw new Error("This does not look like a key.");
    await models(typed);
    await mkdir(KEY_FOLDER, { recursive: true });
    await writeFile(KEY_FILE, typed, { mode: 0o600 });
  }
  return { ok: true };
}

/** Every model name the program may reach for has to be one DeepSeek knows. */
export function deepSeekEnv(key, model) {
  const small = model.replace("[1m]", "");
  return {
    ANTHROPIC_BASE_URL: `${API}/anthropic`,
    ANTHROPIC_AUTH_TOKEN: key,
    ANTHROPIC_MODEL: model,
    ANTHROPIC_DEFAULT_OPUS_MODEL: model,
    ANTHROPIC_DEFAULT_SONNET_MODEL: model,
    ANTHROPIC_DEFAULT_HAIKU_MODEL: small,
    CLAUDE_CODE_SUBAGENT_MODEL: small,
  };
}
