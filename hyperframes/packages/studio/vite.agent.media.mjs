/**
 * The assistant's way to fetch pictures and clips and to record narration: a small MCP server (JSON-RPC over stdio)
 * that searches the places switched on in the chat's settings and saves into the film's assets.
 * It takes an id, never a URL, so the assistant cannot make it download from anywhere else.
 */
import { createWriteStream } from "node:fs";
import { appendFile, copyFile, mkdir, readdir, readFile, rename, rm, stat } from "node:fs/promises";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { basename, extname, join, resolve, sep } from "node:path";
import { createInterface } from "node:readline";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { pathToFileURL } from "node:url";
import { openChrome } from "./vite.agent.chrome.mjs";
import { speak } from "./vite.agent.voice.mjs";
import { changeNarrator, NARRATOR_TOOL } from "./vite.agent.narrator.mjs";
import { SHELF_TOOLS, shelfFind, shelfKeep, shelfTake, use3dKit } from "./vite.agent.shelf.mjs";
import { openFreesound, saveSound, SOUND_TOOLS } from "./vite.agent.sound.mjs";
import { CUT_OUT, cutOut } from "./vite.agent.cutout.mjs";
import { DRIVE_TOOLS, driveBack, driveClean, driveSave } from "./vite.agent.drive.mjs";
import { hasYoutube, YOUTUBE_TOOL, youtubeNumbers } from "./vite.agent.youtube.mjs";
import { checkFilm, FILM_TOOLS, filmMap, lookAtFilm } from "./vite.agent.film.mjs";

const IMAGE = /\.(jpe?g|png|webp|gif|svg)$/i;
const VIDEO = /\.(mp4|webm|mov|m4v)$/i;
const MAX_BYTES = 500 * 1024 * 1024;
const LIMIT = 8;
const FRESH_MS = 60 * 60 * 1000;
const MADE_IN_FLOW = "made for this film with Google Flow (AI)";
const HEADERS = { "User-Agent": "local-video-studio/1.0" };
const pattern = (kind) => (kind === "video" ? VIDEO : IMAGE);
const plain = (html) =>
  String(html ?? "")
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);

/** Wikimedia's search often answers "too busy" for a moment, so a busy archive gets two more tries. */
async function getJson(url, tries = 3) {
  const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(25_000) });
  const body = response.ok
    ? await response.json()
    : { error: { info: `status ${response.status}` } };
  if (!body.error) return body;
  if (tries > 1 && (response.ok || response.status >= 500 || response.status === 429)) {
    const asked = Number(response.headers.get("retry-after")) * 1000;
    await new Promise((done) => setTimeout(done, Math.min(asked || 2500, 20_000)));
    return getJson(url, tries - 1);
  }
  throw new Error(body.error.info ?? "The archive is busy, try again later.");
}

const COMMONS = "https://commons.wikimedia.org/w/api.php?";
async function commonsInfo(params) {
  const body = await getJson(
    COMMONS +
      new URLSearchParams({
        action: "query",
        format: "json",
        prop: "imageinfo",
        iiprop: "url|size|mime|extmetadata",
        iiextmetadatafilter: "LicenseShortName|Artist",
        iiurlwidth: "1920",
        ...params,
      }),
  );
  return Object.values(body.query?.pages ?? {}).flatMap((page) => {
    const info = page.imageinfo?.[0];
    if (!info) return [];
    return {
      id: `commons:${page.title}`,
      title: page.title.replace(/^File:/, ""),
      by: plain(info.extmetadata?.Artist?.value),
      licence: plain(info.extmetadata?.LicenseShortName?.value) || "see page",
      size: `${info.width}x${info.height}`,
      page: info.descriptionurl,
      // Originals can be huge scans; the 1920 px copy is enough for a 1080p film.
      url: info.mime?.startsWith("image/") && info.width > 1920 ? info.thumburl : info.url,
    };
  });
}

const nasaItem = (item) => {
  const data = item.data[0];
  return {
    id: `nasa:${data.nasa_id}`,
    title: data.title,
    by: data.photographer || data.secondary_creator || `NASA ${data.center ?? ""}`.trim(),
    licence: "NASA media, usually free to use; check the page for a third-party credit",
    page: `https://images.nasa.gov/details/${encodeURIComponent(data.nasa_id)}`,
    about: plain(data.description),
  };
};

// Unescaped slashes start a regular expression there, and the search fails.
const ARCHIVE_FREE = String.raw`licenseurl:(*publicdomain* OR *licenses\/by\/* OR *licenses\/by-sa\/*)`;
const archiveItem = (doc) => ({
  id: `archive:${doc.identifier}`,
  title: plain(doc.title),
  by: plain(doc.creator),
  licence: `${doc.licenseurl} (stated by the uploader)`,
  page: `https://archive.org/details/${doc.identifier}`,
});

async function folderFiles(root) {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(resolve(root).length + 1));
}

const first = (urls, endings) =>
  endings.map((end) => urls.find((u) => u.endsWith(end))).find(Boolean);

/** Each place: `find` lists candidates, `get` turns one id back into something to save. */
export const SOURCES = {
  commons: {
    find: (query, kind) =>
      commonsInfo({
        generator: "search",
        gsrnamespace: "6",
        gsrlimit: String(LIMIT),
        gsrsearch: `${query} filetype:${kind === "video" ? "video" : "bitmap"}`,
      }),
    get: async (title) => (await commonsInfo({ titles: title }))[0],
  },
  nasa: {
    find: async (query, kind) => {
      const params = new URLSearchParams({ q: query, media_type: kind, page_size: String(LIMIT) });
      const body = await getJson(`https://images-api.nasa.gov/search?${params}`);
      return body.collection.items.map(nasaItem);
    },
    get: async (id) => {
      const [found, files] = await Promise.all([
        getJson(`https://images-api.nasa.gov/search?${new URLSearchParams({ nasa_id: id })}`),
        getJson(`https://images-api.nasa.gov/asset/${encodeURIComponent(id)}`),
      ]);
      if (!found.collection.items[0]) return undefined;
      const urls = files.collection.items.map((item) => item.href);
      const url = first(urls, [
        ...["~large.mp4", "~medium.mp4", "~orig.mp4", "~mobile.mp4"],
        ...["~large.jpg", "~orig.jpg", "~orig.png", "~medium.jpg"],
      ]);
      return (
        url && {
          ...nasaItem(found.collection.items[0]),
          url: encodeURI(decodeURI(url)).replace(/^http:/, "https:"),
        }
      );
    },
  },
  archive: {
    find: async (query, kind) => {
      const words = query.replace(/[^\p{L}\p{N} ]/gu, " ");
      const params = new URLSearchParams({
        q: `(${words}) AND mediatype:${kind === "video" ? "movies" : "image"} AND ${ARCHIVE_FREE}`,
        rows: String(LIMIT),
        output: "json",
      });
      for (const field of ["identifier", "title", "creator", "licenseurl"])
        params.append("fl[]", field);
      return (await getJson(`https://archive.org/advancedsearch.php?${params}`)).response.docs.map(
        archiveItem,
      );
    },
    get: async (id) => {
      const { metadata, files } = await getJson(
        `https://archive.org/metadata/${encodeURIComponent(id)}`,
      );
      if (!/publicdomain|licenses\/by(-sa)?\//.test(metadata?.licenseurl ?? "")) return undefined;
      const usable = files.filter((file) => VIDEO.test(file.name) || IMAGE.test(file.name));
      const clips = usable.filter((file) => /\.mp4$/i.test(file.name));
      const pictures = usable.filter((file) => IMAGE.test(file.name) && !/thumb/i.test(file.name));
      const wanted = metadata.mediatype === "movies" ? clips : pictures;
      const file = wanted
        .filter((candidate) => Number(candidate.size) <= MAX_BYTES)
        .sort((a, b) => Number(b.size) - Number(a.size))[0];
      return (
        file && {
          ...archiveItem(metadata),
          url: `https://archive.org/download/${encodeURIComponent(id)}/${file.name.split("/").map(encodeURIComponent).join("/")}`,
        }
      );
    },
  },
  folder: {
    find: async (query, kind, { folder }) => {
      const words = query.toLowerCase().split(/\s+/).filter(Boolean);
      const files = (await folderFiles(folder)).filter((file) => pattern(kind).test(file));
      const score = (file) => words.filter((word) => file.toLowerCase().includes(word)).length;
      // Clip names from generators say little, so unmatched files are still offered, last.
      return files
        .sort((a, b) => score(b) - score(a))
        .slice(0, 30)
        .map((file) => ({ id: `folder:${file}`, title: file, licence: "the person's own file" }));
    },
    get: async (file, { folder }) => {
      const path = resolve(folder, file);
      if (!path.startsWith(resolve(folder) + sep) || !(VIDEO.test(path) || IMAGE.test(path)))
        return undefined;
      return { id: `folder:${file}`, title: file, licence: "the person's own file", path };
    },
  },
};

/** What the browser has just saved, newest first; nothing older, the rest of that folder is private. */
SOURCES.downloads = {
  find: async (_query, kind, { downloads = join(homedir(), "Downloads") }) => {
    const names = (await readdir(downloads)).filter((name) => pattern(kind).test(name));
    const files = await Promise.all(
      names.map(async (name) => ({ name, at: (await stat(join(downloads, name))).mtimeMs })),
    );
    return files
      .filter(({ at }) => Date.now() - at < FRESH_MS)
      .sort((a, b) => b.at - a.at)
      .map(({ name }) => ({ id: `downloads:${name}`, title: name, licence: MADE_IN_FLOW }));
  },
  get: async (name, settings) => {
    const { downloads = join(homedir(), "Downloads") } = settings;
    const kind = VIDEO.test(name) ? "video" : "image";
    const fresh = await SOURCES.downloads.find("", kind, settings);
    if (!fresh.some(({ title }) => title === name)) return undefined;
    return {
      id: `downloads:${name}`,
      title: name,
      licence: MADE_IN_FLOW,
      path: join(downloads, name),
    };
  },
};

export async function findMedia({ query, kind }, settings) {
  const names = settings.sources.filter((name) => name in SOURCES);
  const results = await Promise.allSettled(
    names.map((name) =>
      SOURCES[name].find(String(query), kind === "video" ? "video" : "image", settings),
    ),
  );
  return {
    found: results.flatMap((result) =>
      result.status === "fulfilled" ? result.value.map(({ url: _url, ...item }) => item) : [],
    ),
    failed: results.flatMap((result, i) =>
      result.status === "rejected" ? [`${names[i]}: ${result.reason.message}`] : [],
    ),
  };
}

async function download(url, target) {
  const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(300_000) });
  if (!response.ok) throw new Error(`Download failed: ${response.status}`);
  let bytes = 0;
  const cap = new Transform({
    transform(chunk, _encoding, done) {
      bytes += chunk.length;
      done(bytes > MAX_BYTES ? new Error("The file is larger than 500 MB.") : null, chunk);
    },
  });
  const part = `${target}.part`;
  try {
    await pipeline(response.body, cap, createWriteStream(part));
    await rename(part, target);
  } catch (error) {
    await rm(part, { force: true });
    throw error;
  }
}

async function freeName(folder, wanted) {
  const extension = extname(wanted).toLowerCase();
  const stem =
    basename(wanted, extname(wanted))
      .normalize("NFKD")
      .replace(/[^\w-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "media";
  const taken = new Set(await readdir(folder));
  for (let n = 1; ; n++) {
    const name = `${stem}${n > 1 ? `-${n}` : ""}${extension}`;
    if (!taken.has(name)) return name;
  }
}

export async function saveMedia({ id, name = "" }, settings) {
  const [, source, key] = /^(\w+):(.+)$/s.exec(String(id)) ?? [];
  if (!settings.sources.includes(source) || !(source in SOURCES))
    throw new Error("That place is switched off in the settings.");
  const item = await SOURCES[source].get(key, settings);
  if (!item) throw new Error("Nothing usable under that id.");
  const from = item.path ?? decodeURIComponent(new URL(item.url).pathname);
  if (!IMAGE.test(from) && !VIDEO.test(from))
    throw new Error("Not a picture or clip a browser can show.");
  const assets = join(settings.project, "assets");
  await mkdir(assets, { recursive: true });
  const file = await freeName(
    assets,
    name ? basename(String(name), extname(String(name))) + extname(from) : from,
  );
  if (item.path) await copyFile(item.path, join(assets, file));
  else await download(item.url, join(assets, file));
  const credit = [item.title, item.by, item.licence, item.page].filter(Boolean).join(" | ");
  await appendFile(join(assets, "NGUON.txt"), `${file} | ${credit}\n`);
  return { saved: `assets/${file}`, bytes: (await stat(join(assets, file))).size, credit };
}

export async function makeNarration({ text, name = "" }, settings) {
  const assets = join(settings.project, "assets");
  await mkdir(assets, { recursive: true });
  const file = await freeName(assets, `${name || "narration"}.wav`);
  const seconds = await speak(text, settings.voice, join(assets, file));
  return { saved: `assets/${file}`, seconds };
}

/** Asks the app, which starts the other assistant and answers when that one is done. */
async function askTeam(help, { team }) {
  if (!team) throw new Error("Unknown tool");
  const response = await fetch(team.url, {
    method: "POST",
    headers: { "x-studio-run": team.token, "Content-Type": "application/json" },
    body: JSON.stringify(help),
  });
  const { error, ...answer } = await response.json();
  if (error) throw new Error(error);
  return answer;
}

/** What a painter's answer points at, told apart by what is in the file. */
async function printOf({ answer }, project) {
  const path = /assets\/[\w.-]+\.(?:png|jpe?g|webp)/i.exec(String(answer ?? ""))?.[0];
  if (!path || !project) return null;
  const data = await readFile(join(project, path)).catch(() => null);
  return data && createHash("sha1").update(data).digest("hex");
}

/** Three painters at a time: more would only wait for each other. */
export async function makePictures({ pictures }, settings, ask = askTeam) {
  if (!Array.isArray(pictures) || !pictures.length) throw new Error("Say which pictures to make.");
  const left = pictures.slice(0, 6).map((picture, place) => ({ ...picture, place }));
  const made = [];
  const seen = new Set();
  const once = async ({ prompt, name }) => {
    const answer = await ask({ kind: "picture", job: prompt, name }, settings);
    const print = await printOf(answer, settings.project);
    const twin = print !== null && seen.has(print);
    if (print) seen.add(print);
    return { twin, answer };
  };
  const paint = async () => {
    for (let next = left.shift(); next; next = left.shift()) {
      const { name, place } = next;
      try {
        // Painters side by side have handed in each other's picture: then it is painted again.
        let done = await once(next);
        if (done.twin) done = await once(next);
        made[place] = done.twin
          ? { name, error: "This came out as the same file as another picture. Ask for it alone." }
          : { name, ...done.answer };
      } catch (error) {
        made[place] = { name, error: error.message };
      }
    }
  };
  await Promise.all([paint(), paint(), paint()]);
  return { pictures: made };
}

const PROMPT_AND_NAME = {
  type: "object",
  properties: {
    prompt: { type: "string", description: "In English: subject, setting, light, camera, mood" },
    name: { type: "string", description: "Short file name, without extension" },
  },
  required: ["prompt", "name"],
};
const TEAM_TOOLS = [
  {
    name: "quota_left",
    description:
      "Percent of its plan each assistant has left, per time window, with the moment it fills up again (seconds since 1970).",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "make_picture",
    description:
      "Have another assistant make still pictures with its own quota and save them in this film's assets, up to six in one call, side by side. Takes one to two minutes each. Returns a path, or what went wrong, for each.",
    inputSchema: {
      type: "object",
      properties: { pictures: { type: "array", items: PROMPT_AND_NAME, minItems: 1, maxItems: 6 } },
      required: ["pictures"],
    },
  },
  {
    name: "make_clip",
    description:
      "Have Claude make a video clip in Google Flow and save it in this film's assets. Takes several minutes. Returns the path.",
    inputSchema: PROMPT_AND_NAME,
  },
  {
    name: "check_script",
    description:
      "A quick check, three minutes at most: an assistant from another maker looks for wrong dates, numbers, names and myths. Once for a finished film, or when the person asks. Send the whole script. Returns the mistakes with corrected lines.",
    inputSchema: {
      type: "object",
      properties: { script: { type: "string" } },
      required: ["script"],
    },
  },
  {
    name: "ask_helper",
    description:
      "Hand one self-contained job to another assistant with more quota: finding and saving archive material, a Blender shot, research, checking facts. It sees this film's folder but not this chat, so tell it everything. Returns its report.",
    inputSchema: {
      type: "object",
      properties: { job: { type: "string" } },
      required: ["job"],
    },
  },
];

/** Asks the app's own server, which knows this run by its token. */
async function askApp(line, wish) {
  if (!line) throw new Error("Unknown tool");
  const response = await fetch(line.url, {
    method: "POST",
    headers: { "x-studio-run": line.token, "Content-Type": "application/json" },
    body: JSON.stringify(wish),
  });
  const { error, ...answer } = await response.json();
  if (error) throw new Error(error);
  return answer;
}

/** Presses and fills in the open window of the app, which answers with what it shows then. */
const useApp = async (wish, { app }) => ({ screen: (await askApp(app, wish)).screen });

const APP_TOOL = {
  name: "use_app",
  description:
    "Use the app the person has open, as they would. 'look' lists what is on the screen with numbers; 'press' and 'fill' take such a number or the words on the thing, and answer with the screen after it. Pages are reached with the buttons of the side bar.",
  inputSchema: {
    type: "object",
    properties: {
      act: { type: "string", enum: ["look", "press", "fill"] },
      target: { type: "string", description: "A number from the last look, or its words" },
      text: { type: "string", description: "For fill: the new content, or the choice in a list" },
    },
    required: ["act"],
  },
};

const FILM = { type: "string", description: "The film's name, from studio_overview" };
/** Saving and clearing away is the secretary's; a film's own assistant only fetches the film back. */
const OFFICE_DRIVE = DRIVE_TOOLS.map((tool) => ({
  ...tool,
  inputSchema: {
    ...tool.inputSchema,
    properties: { film: FILM, ...tool.inputSchema.properties },
    required: ["film"],
  },
}));
const driveWork = { drive_save: driveSave, drive_clean: driveClean, drive_back: driveBack };
const officeDrive =
  (work) =>
  async ({ film, ...wish }, settings) => {
    const { project } = await askApp(settings.office, { what: "folder", film });
    return work(wish, { ...settings, project });
  };
const DRIVE_BACK = DRIVE_TOOLS.find(({ name }) => name === "drive_back");
const OFFICE_TOOLS = [
  {
    name: "studio_overview",
    description:
      "How the whole studio stands: every film with its length, last change, last talk, whether the work broke off, exports and Google Drive; who works on what right now; ideas that are no film yet.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "read_film_chat",
    description: "The last messages between the person and the assistant of one film.",
    inputSchema: { type: "object", properties: { film: FILM }, required: ["film"] },
  },
  {
    name: "order_film_work",
    description:
      "Give the assistant of one film a job, such as going on where it broke off. It works by itself in the film's own chat; with another job under way it waits its turn.",
    inputSchema: {
      type: "object",
      properties: {
        film: FILM,
        request: { type: "string", description: "The whole order, in Vietnamese" },
      },
      required: ["film", "request"],
    },
  },
  {
    name: "reminders",
    description:
      "What the person is to be reminded of, such as subscriptions that renew, with today's date and the days left.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "change_reminder",
    description:
      "Add, change, tick off or take out one reminder. The app then reminds on every page and through Windows, by day, not by the hour. Look at reminders first for today's date and the ids.",
    inputSchema: {
      type: "object",
      properties: {
        act: {
          type: "string",
          enum: ["save", "done", "remove"],
          description: "done moves one that repeats on to its next time",
        },
        id: { type: "string", description: "Leave out to add a new one" },
        title: { type: "string", description: "Short, in Vietnamese" },
        due: { type: "string", description: "The next day it is due: YYYY-MM-DD" },
        repeat: { type: "string", enum: ["none", "week", "month", "year"] },
        before: { type: "integer", description: "Days ahead to begin reminding; 3 by default" },
        note: { type: "string", description: "Price, account and the like; never a password" },
      },
      required: ["act"],
    },
  },
  {
    name: "notes",
    description:
      "The person's own notes from the page Ghi chú: all of them cut short, or one in full by its id.",
    inputSchema: { type: "object", properties: { id: { type: "string" } } },
  },
  {
    name: "change_note",
    description:
      "Write in the person's notes. add puts lines at the end of one; save starts a new one, or with an id replaces its whole text, so read it in full first. remove only when the person asks: it cannot be undone.",
    inputSchema: {
      type: "object",
      properties: {
        act: { type: "string", enum: ["save", "add", "pin", "remove"] },
        id: { type: "string", description: "Leave out to start a new one" },
        text: {
          type: "string",
          description: "Plain text, in Vietnamese; the first line is the title. Never a password",
        },
      },
      required: ["act"],
    },
  },
  {
    name: "stop_film_work",
    description: "Stop the film or idea work that is running now. What was done stays.",
    inputSchema: { type: "object", properties: {} },
  },
];
const OFFICE = {
  studio_overview: "overview",
  read_film_chat: "chat",
  order_film_work: "order",
  stop_film_work: "stop",
  reminders: "reminders",
  change_reminder: "remind",
  notes: "notes",
  change_note: "note",
};

const TOOLS = [
  {
    name: "open_flow",
    description: "Open Google Flow in the person's own Chrome profile, ready to be worked in.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "make_narration",
    description:
      "Read a text aloud with the voice chosen in the settings and save it as a WAV in the film's assets. Make one file per sentence or scene, so pictures can be cut to it. Returns the path and exact length in seconds.",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string" },
        name: { type: "string", description: "Short file name, without extension" },
      },
      required: ["text"],
    },
  },
  {
    name: "find_media",
    description:
      "Search the places the person switched on for pictures or video clips. Archives match short English keywords best. Returns ids for save_media, with author and licence.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string" }, kind: { type: "string", enum: ["image", "video"] } },
      required: ["query", "kind"],
    },
  },
  {
    name: "save_media",
    description:
      "Save one find_media result into this film's assets folder and record its credit in assets/NGUON.txt. Returns the path to use in the composition.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        name: { type: "string", description: "Short file name, without extension" },
      },
      required: ["id"],
    },
  },
];

export async function answer({ method, params }, settings) {
  if (method === "initialize") {
    return {
      protocolVersion: params?.protocolVersion ?? "2025-06-18",
      capabilities: { tools: {} },
      serverInfo: { name: "media", version: "1.0.0" },
    };
  }
  if (method === "ping") return {};
  if (method === "tools/list") {
    // On the Ideas page nothing may be written, so only the search is offered.
    const offered = ({ name }) =>
      settings.findOnly ? name === "find_media" : name !== "open_flow" || settings.chromeAccount;
    const team = TEAM_TOOLS.filter(({ name }) =>
      settings.findOnly ? name === "check_script" : name !== "make_clip" || settings.team?.clips,
    );
    const sounds = settings.soundAccount ? SOUND_TOOLS : [];
    const film = settings.findOnly
      ? []
      : [NARRATOR_TOOL, ...FILM_TOOLS, CUT_OUT, ...SHELF_TOOLS, ...sounds, DRIVE_BACK];
    const app = [
      ...(settings.app ? [APP_TOOL] : []),
      ...(settings.office ? [...OFFICE_TOOLS, ...OFFICE_DRIVE] : []),
      ...(hasYoutube() ? [YOUTUBE_TOOL] : []),
    ];
    return { tools: [...app, ...TOOLS.filter(offered), ...film, ...(settings.team ? team : [])] };
  }
  if (method !== "tools/call") return undefined;
  const office = settings.office && Object.hasOwn(OFFICE, params.name) && OFFICE[params.name];
  const drive = settings.office && Object.hasOwn(driveWork, params.name) && driveWork[params.name];
  const tool = {
    ...(drive && { [params.name]: officeDrive(drive) }),
    ...(office && { [params.name]: (wish) => askApp(settings.office, { ...wish, what: office }) }),
    film_map: filmMap,
    check_film: checkFilm,
    look_at_film: lookAtFilm,
    cut_out: cutOut,
    use_3d_kit: use3dKit,
    shelf_find: shelfFind,
    shelf_take: shelfTake,
    shelf_keep: shelfKeep,
    open_freesound: openFreesound,
    save_sound: saveSound,
    youtube_numbers: (wish) => youtubeNumbers(wish),
    ...(!settings.office && { drive_back: driveBack }),
    find_media: findMedia,
    save_media: saveMedia,
    make_narration: makeNarration,
    change_narrator: changeNarrator,
    use_app: useApp,
    open_flow: () => openChrome("flow", settings.chromeAccount),
    quota_left: () => askTeam({ kind: "quota" }, settings),
    make_picture: makePictures,
    make_clip: ({ prompt, name }) => askTeam({ kind: "clip", job: prompt, name }, settings),
    check_script: ({ script }) => askTeam({ kind: "check", job: script }, settings),
    ask_helper: ({ job }) => askTeam({ kind: "job", job }, settings),
  }[params.name];
  try {
    const reads = ["find_media", "check_script", "use_app", "youtube_numbers"].includes(
      params.name,
    );
    if (!tool || (settings.findOnly && !reads && !office && !drive))
      throw new Error("Unknown tool");
    const { image, ...result } = await tool(params.arguments ?? {}, settings);
    const text = { type: "text", text: JSON.stringify(result) };
    return { content: image ? [text, { type: "image", ...image }] : [text] };
  } catch (error) {
    return { content: [{ type: "text", text: String(error?.message ?? error) }], isError: true };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const settings = JSON.parse(process.argv[2]);
  createInterface({ input: process.stdin }).on("line", async (line) => {
    if (!line.trim()) return;
    const request = JSON.parse(line);
    if (request.id === undefined) return;
    const result = await answer(request, settings);
    const reply = result ? { result } : { error: { code: -32601, message: "Method not found" } };
    process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id: request.id, ...reply })}\n`);
  });
}
