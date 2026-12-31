/**
 * Sound effects from Freesound. Its search is closed to programs, so the search opens in the person's own Chrome;
 * what is downloaded there is brought in from Downloads, once its page says that it is in the public domain.
 */
import { appendFile, copyFile, mkdir, readdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, extname, join } from "node:path";
import { openChrome } from "./vite.agent.chrome.mjs";
import { shelfKeep } from "./vite.agent.shelf.mjs";

/** Freesound names every download: number, two underscores, who made it, two underscores, title. */
const FROM_FREESOUND = /^(\d+)__(.+?)__(.+)\.(wav|mp3|ogg|flac|m4a)$/i;
const FRESH_MS = 60 * 60 * 1000;
const MAX_BYTES = 20 * 1024 * 1024;
const MAX_SEARCHES = 6;

async function downloaded(folder) {
  const names = (await readdir(folder)).filter((name) => FROM_FREESOUND.test(name));
  const files = await Promise.all(
    names.map(async (file) => ({ file, at: (await stat(join(folder, file))).mtimeMs })),
  );
  return files
    .filter(({ at }) => Date.now() - at < FRESH_MS)
    .sort((a, b) => b.at - a.at)
    .map(({ file }) => file);
}

const pageOf = async (id) => {
  const response = await fetch(`https://freesound.org/s/${id}/`, {
    headers: { "User-Agent": "local-video-studio/1.0" },
    signal: AbortSignal.timeout(25_000),
  });
  if (!response.ok) throw new Error(`Freesound did not answer: ${response.status}.`);
  return response.text();
};

/** Only a page that names CC0 and no other licence counts: a doubtful sound could cost the channel money. */
export const isPublicDomain = (page) =>
  /creativecommons\.org\/publicdomain\/zero\//.test(page) &&
  !/creativecommons\.org\/licenses\//.test(page);

export async function openFreesound({ searches } = {}, { soundAccount }) {
  const wanted = [searches ?? []].flat().map(String).filter(Boolean).slice(0, MAX_SEARCHES);
  if (!wanted.length) throw new Error("Give English search words.");
  for (const words of wanted) await openChrome("freesound", soundAccount, words);
  return { opened: wanted };
}

export async function saveSound({ file, name, about } = {}, settings) {
  const { downloads = join(homedir(), "Downloads"), readPage = pageOf } = settings;
  const fresh = await downloaded(downloads);
  if (!file) return { downloaded: fresh };
  if (!fresh.includes(file)) throw new Error("No such Freesound download in the last hour.");
  const [, id, by, title] = FROM_FREESOUND.exec(file);
  if ((await stat(join(downloads, file))).size > MAX_BYTES) throw new Error("Larger than 20 MB.");
  if (!isPublicDomain(await readPage(id)))
    throw new Error("This one is not CC0, so it may not be used. Take another.");
  const stem = String(name || title)
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
  const to = `${stem || `sound-${id}`}${extname(file).toLowerCase()}`;
  const assets = join(settings.project, "assets");
  await mkdir(assets, { recursive: true });
  if ((await readdir(assets)).includes(to)) throw new Error("That name is taken in assets.");
  await copyFile(join(downloads, file), join(assets, to));
  const source = `CC0 | https://freesound.org/s/${id}/`;
  await appendFile(join(assets, "NGUON.txt"), `${to} | ${title} | ${by} | ${source}\n`);
  const thing = {
    file: `assets/${to}`,
    name: basename(to, extname(to)),
    about: `Sound: ${about || title}. By ${by}, ${source}`,
  };
  // Already there under that name: this film has its sound all the same.
  const kept = await shelfKeep(thing, settings).then(
    () => true,
    () => false,
  );
  return { saved: `assets/${to}`, onShelf: kept };
}

export const SOUND_TOOLS = [
  {
    name: "open_freesound",
    description:
      "Opens Freesound searches, already narrowed to CC0, in the person's own Chrome. One entry for each sound the film still needs, six at most.",
    inputSchema: {
      type: "object",
      properties: {
        searches: {
          type: "array",
          items: { type: "string", description: "Short English words, such as campfire crackle" },
        },
      },
      required: ["searches"],
    },
  },
  {
    name: "save_sound",
    description:
      "Without a file: lists what was downloaded from Freesound in the last hour. With one: checks that it is CC0, puts it into this film's assets with its source, and on the shelf for later films.",
    inputSchema: {
      type: "object",
      properties: {
        file: { type: "string", description: "A name from the list" },
        name: { type: "string", description: "Short English name, such as fire-crackle" },
        about: { type: "string", description: "English: what is heard, and what it suits" },
      },
    },
  },
];
