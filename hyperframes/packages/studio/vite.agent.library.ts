/** What the app keeps between visits: saved chats, and the films already exported. */
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { constants, createReadStream } from "node:fs";
import {
  copyFile,
  mkdir,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { basename, isAbsolute, join, relative, resolve } from "node:path";
import { pipeline } from "node:stream";
import { openChrome } from "./vite.agent.chrome.mjs";
import { readFilmVoice, saveFilmVoice } from "./vite.agent.film-voice";
import { saveDeepSeekKey } from "./vite.agent.deepseek.mjs";
import { elevenLabsStatus, saveElevenLabsKey } from "./vite.agent.elevenlabs.mjs";
import {
  driveSignIn,
  driveStatus,
  driveVideos,
  saveDriveCodes,
  showOnDrive,
} from "./vite.agent.drive.mjs";
import { changeNote, listNotes } from "./vite.agent.notes";
import { changeReminder, listReminders } from "./vite.agent.reminders";
import { updates } from "./vite.agent.updates";
import {
  youtubePage,
  youtubePicture,
  youtubeRemove,
  youtubeSignIn,
  youtubeStatus,
} from "./vite.agent.youtube.mjs";
import { createFilm, filmFolder, filmOfVideo, listFilms, openFilm } from "./vite.agent.films";
import type { AgentProvider } from "./vite.agent.events";

/** The assistant's working folder on the Ideas page; the chats of every page are kept inside it. */
export const IDEAS_DIR = resolve(__dirname, "../../../y-tuong");
/** The working folder of the person's own assistant. */
export const HELPER_DIR = resolve(__dirname, "../../../tro-ly");
/** Its chats are kept under a name no film can have. */
const HELPER = ":tro-ly";
const SETTINGS_FILE = resolve(__dirname, "../../../cai-dat.json");
const CHATS_DIR = join(IDEAS_DIR, "chat");
/** Where Studio's Export button writes, whichever film is open. */
const RENDERS_DIR = resolve(__dirname, "data/renders");
export const CHAT_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const VIDEO = /^[^\\/:*?"<>|]+\.(mp4|webm|mov)$/i;
const TYPES: Record<string, string> = {
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
};

export interface SavedMessage {
  id: number;
  from: "you" | "agent" | "tool" | "error" | "note";
  text: string;
  detail?: string;
  /** The helper that did this step. */
  by?: string;
}

export interface SavedChat {
  id: string;
  /** "idea", the assistant's own mark, or the name of the film the chat was about. */
  about: string;
  /** The film an idea became: opening the chat opens that film. */
  film?: string;
  title: string;
  updated: number;
  sessions: Partial<Record<AgentProvider, string>>;
  /** The last message each program has seen; what came after was said to another one. */
  heard?: Partial<Record<AgentProvider, number>>;
  messages: SavedMessage[];
}

export type ChatSummary = Omit<SavedChat, "messages" | "sessions" | "heard">;

export interface FinishedVideo {
  file: string;
  bytes: number;
  made: number;
  /** The film it was exported from, while that film is still here. */
  film?: string;
  /** Its page on Google Drive, once it was put there. */
  drive?: string;
  /** Cleaned off this computer: only Drive has it. */
  away?: boolean;
}

export interface DriveStatus {
  hasKey: boolean;
  signedIn: boolean;
  /** The browser has Google's page open. */
  waiting: boolean;
  account?: string;
  used?: number;
  limit?: number;
  problem?: string;
}

export interface YoutubeCard {
  id: string;
  title: string;
  subscribers?: number;
  videos?: number;
  /** Of the last 28 days that YouTube has counted, and of the 28 before. */
  views?: number;
  viewsBefore?: number;
  hours?: number;
  problem?: string;
}
export interface YoutubeStatus {
  hasKey: boolean;
  project?: string;
  waiting: boolean;
  problem?: string;
  channels: YoutubeCard[];
}

/** What YouTube counted in a period, or since a video came out. */
export interface PeriodNumbers {
  views: number;
  hoursWatched: number;
  averageSecondsWatched: number;
  averagePercentWatched: number;
  subscribers: number;
  likes: number;
  comments: number;
  shares: number;
}
interface VideoAbout {
  id: string;
  title: string;
  published: string;
  seconds: number;
  visibility?: string;
  viewsNow: number;
  likesNow: number;
}
interface ThumbnailNumbers {
  timesShown: number;
  clickedPercent: number;
}
export interface VideoRow extends VideoAbout {
  inPeriod?: PeriodNumbers;
  thumbnail?: ThumbnailNumbers;
}
/** Words instead of numbers say why there are none. */
export interface ChannelNumbers {
  channel: string;
  subscribers: number;
  videos: number;
  period: string;
  total: PeriodNumbers | string;
  periodBefore: PeriodNumbers | string;
  videosNow: VideoRow[];
  daily?: { day: string; views: number }[];
  problem?: string;
}
export interface VideoNumbers extends VideoAbout {
  channel: string;
  sincePublished: PeriodNumbers | string;
  stillWatching: { second: number; percent: number }[] | string;
  biggestLosses?: { fromSecond: number; toSecond: number; lostPercent: number }[];
  cameFrom: { from: string; views: number }[];
  countries: { country: string; views: number }[];
  thumbnail: ThumbnailNumbers | string;
}

export function parseChat(body: string): SavedChat | null {
  try {
    const chat = JSON.parse(body) as SavedChat;
    const good =
      CHAT_ID.test(chat.id) &&
      typeof chat.about === "string" &&
      typeof chat.title === "string" &&
      (chat.film === undefined || typeof chat.film === "string") &&
      Array.isArray(chat.messages) &&
      typeof chat.sessions === "object" &&
      chat.sessions !== null;
    if (!good) return null;
    const { id, about, film, sessions, heard, messages } = chat;
    const title = chat.title.slice(0, 120);
    return { id, about, film, title, updated: Date.now(), sessions, heard, messages };
  } catch {
    return null;
  }
}

let settingsSaved: Promise<void> = Promise.resolve();

const HELD = ["EPERM", "EACCES", "EBUSY"];

/** Windows refuses to replace a file while a list, a virus scanner or a backup has it open for a moment. */
export async function replaceFile(file: string, text: string, move = rename): Promise<void> {
  const part = `${file}.${randomUUID()}.tmp`;
  await writeFile(part, text);
  for (let wait = 20; ; wait *= 2) {
    try {
      return await move(part, file);
    } catch (error) {
      if (wait > 1500 || !HELD.includes((error as NodeJS.ErrnoException).code ?? "")) {
        await rm(part, { force: true });
        throw error;
      }
      await new Promise((next) => setTimeout(next, wait));
    }
  }
}

export async function saveChat(chat: SavedChat, folder = CHATS_DIR): Promise<void> {
  await mkdir(folder, { recursive: true });
  await replaceFile(join(folder, `${chat.id}.json`), JSON.stringify(chat));
}

export const readChat = async (id: string, folder = CHATS_DIR): Promise<SavedChat> =>
  JSON.parse(await readFile(join(folder, `${id}.json`), "utf8"));

export async function listChats(about: string, folder = CHATS_DIR): Promise<ChatSummary[]> {
  const files = await readdir(folder).catch(() => []);
  const chats = await Promise.all(
    files
      .filter((file) => file.endsWith(".json"))
      .map(async (file) => {
        try {
          return JSON.parse(await readFile(join(folder, file), "utf8")) as SavedChat;
        } catch {
          return null; // One damaged file must not hide the others.
        }
      }),
  );
  return chats
    .filter((chat) => chat?.about === about)
    .map((chat) => chat as SavedChat)
    .sort((a, b) => b.updated - a.updated)
    .map(({ id, film, title, updated }) => ({ id, about, film, title, updated }));
}

export async function listVideos(): Promise<FinishedVideo[]> {
  const files = (await readdir(RENDERS_DIR).catch(() => [])).filter((file) => VIDEO.test(file));
  const films = await listFilms();
  const videos: FinishedVideo[] = await Promise.all(
    files.map(async (file) => {
      const { size, mtimeMs } = await stat(join(RENDERS_DIR, file));
      const video: FinishedVideo = { file, bytes: size, made: mtimeMs };
      return { ...video, film: filmOfVideo(file, films) };
    }),
  );
  for (const { name: film } of films) {
    const folder = filmFolder(film, "");
    for (const { name, size, link, saved } of folder ? await driveVideos(folder) : []) {
      const here = videos.find(({ file }) => file === name);
      if (here) here.drive = link;
      else videos.push({ file: name, bytes: size, made: saved, film, drive: link, away: true });
    }
  }
  return videos.sort((a, b) => b.made - a.made);
}

/** The byte range a player asks for when it seeks; null when it asks for the whole file. */
export function byteRange(header: string | undefined, size: number): [number, number] | null {
  const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(header ?? "") ?? [];
  if (from === undefined || (!from && !to)) return null;
  const start = from ? Number(from) : Math.max(0, size - Number(to));
  const end = from && to ? Math.min(Number(to), size - 1) : size - 1;
  return start <= end ? [start, end] : null;
}

export async function sendVideo(
  file: string,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const path = join(RENDERS_DIR, file);
  const { size } = await stat(path);
  const range = byteRange(req.headers.range, size);
  const [start, end] = range ?? [0, size - 1];
  res.writeHead(range ? 206 : 200, {
    "Content-Type": TYPES[file.split(".").pop()?.toLowerCase() ?? ""],
    "Content-Length": end - start + 1,
    "Accept-Ranges": "bytes",
    ...(range ? { "Content-Range": `bytes ${start}-${end}/${size}` } : {}),
  });
  pipeline(createReadStream(path, { start, end }), res, () => {});
}

function reveal(file: string): void {
  if (process.platform === "win32") {
    // Explorer parses its own command line, so the quotes have to sit inside the argument.
    const args = [`/select,"${join(RENDERS_DIR, file)}"`];
    spawn("explorer.exe", args, { windowsVerbatimArguments: true }).on("error", () => {});
  } else spawn(process.platform === "darwin" ? "open" : "xdg-open", [RENDERS_DIR]);
}

/** A <video> tag cannot send the page's own header, so films are only ever sent to the same site. */
export async function serveFinishedVideo(req: IncomingMessage, res: ServerResponse) {
  const file = decodeURIComponent((req.url ?? "").slice("/api/agent/video/".length));
  if (req.headers["sec-fetch-site"] !== "same-origin" || !VIDEO.test(file)) {
    res.writeHead(403).end();
    return;
  }
  await sendVideo(file, req, res).catch(() => res.headersSent || res.writeHead(404).end());
}

/** The desktop picture, for the glass behind the pages. Windows keeps this copy of it, always as JPEG or PNG. */
const WALLPAPER = join(process.env.APPDATA ?? "", "Microsoft/Windows/Themes/TranscodedWallpaper");

export async function serveWallpaper(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.headers["sec-fetch-site"] !== "same-origin") return void res.writeHead(403).end();
  const bytes = await readFile(WALLPAPER).catch(() => null);
  if (!bytes) return void res.writeHead(404).end();
  const type = bytes[0] === 0x89 ? "image/png" : "image/jpeg";
  res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-cache" }).end(bytes);
}

const FACE_FILES = resolve(__dirname, "../../../khuon-mat");
const FACE_FILE = /^[\w-]+(\.esm\.js|\.bin|\.json)$/;

/** The face library and its models. The lock screen needs them, so they are served while locked. */
export async function serveFaceFile(req: IncomingMessage, res: ServerResponse): Promise<void> {
  // The dev server adds "?import" to the address of a script a page loads.
  const file = (req.url ?? "").slice("/api/agent/face/".length).split("?")[0];
  if (req.headers["sec-fetch-site"] !== "same-origin" || !FACE_FILE.test(file)) {
    res.writeHead(403).end();
    return;
  }
  const bytes = await readFile(join(FACE_FILES, file)).catch(() => null);
  if (!bytes) return void res.writeHead(404).end();
  const type = file.endsWith(".js") ? "text/javascript" : "application/octet-stream";
  res.writeHead(200, { "Content-Type": type, "Cache-Control": "max-age=86400" }).end(bytes);
}

const NOTE = /\.(md|txt)$/i;
const NOTE_BYTES = 1_000_000;

/** A text the assistant wrote. Links are followed first, so nothing outside its folder can be read. */
export async function readNote(file: string, folder: string): Promise<{ text: string }> {
  const lost = new Error("This note was not found.");
  const root = await realpath(folder).catch(() => Promise.reject(lost));
  const path = await realpath(resolve(root, file)).catch(() => Promise.reject(lost));
  const inside = relative(root, path);
  if (!NOTE.test(path) || inside.startsWith("..") || isAbsolute(inside)) throw lost;
  const info = await stat(path);
  if (!info.isFile()) throw lost;
  if (info.size > NOTE_BYTES) throw new Error("This note is too long to show.");
  return { text: await readFile(path, "utf8") };
}

/** Goes on with an idea inside a film: its whole chat, and copies of the notes it names. */
export async function carryIdea(
  id: string,
  filmDir: string,
  ideas = IDEAS_DIR,
): Promise<{ id: string }> {
  const chats = join(ideas, "chat");
  const idea = JSON.parse(await readFile(join(chats, `${id}.json`), "utf8")) as SavedChat;
  const said = idea.messages.filter(({ from }) => from === "you" || from === "agent");
  for (const file of await readdir(ideas)) {
    if (!NOTE.test(file) || !said.some(({ text }) => text.includes(file))) continue;
    // A copy already in the film may have been worked on since: it stays.
    await copyFile(join(ideas, file), join(filmDir, file), constants.COPYFILE_EXCL).catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code !== "EEXIST") throw error;
      },
    );
  }
  const film = basename(filmDir);
  const last = idea.messages.at(-1)?.id ?? 0;
  const note = {
    id: last + 1,
    from: "note" as const,
    text: "Nối tiếp từ trang Ý tưởng",
    detail: "idea",
  };
  // The programs' own memories belong to the other folder, so each is told the chat again.
  const chat: SavedChat = {
    id: randomUUID(),
    about: film,
    title: idea.title,
    updated: Date.now(),
    sessions: {},
    messages: [...idea.messages, note],
  };
  await saveChat(chat, chats);
  if (!idea.film) await saveChat({ ...idea, film }, chats);
  return { id: chat.id };
}

/** Not of the film, so in a folder nobody watches; the newest are kept for the chats that name them. */
const PICTURES = ".hyperframes/khoanh";
const PICTURES_KEPT = 40;
export async function keepPicture(dir: string, data: unknown): Promise<{ path: string }> {
  const picture = Buffer.from(typeof data === "string" ? data : "", "base64");
  if (picture.readUInt16BE(0) !== 0xffd8) throw new Error("This picture cannot be kept.");
  const folder = join(dir, PICTURES);
  await mkdir(folder, { recursive: true });
  const name = `khoanh-${Date.now()}.jpg`;
  await writeFile(join(folder, name), picture);
  const ours = (await readdir(folder)).filter((file) => /^khoanh-\d+\.jpg$/.test(file)).sort();
  for (const old of ours.slice(0, -PICTURES_KEPT)) await rm(join(folder, old), { force: true });
  return { path: `${PICTURES}/${name}` };
}

/** Answers with a JSON value, or undefined when the address is not one of these. */
export async function library(
  method: string,
  url: URL,
  projectDir: string,
  body: () => Promise<string>,
): Promise<unknown> {
  const [, , , place, name] = url.pathname.split("/").map(decodeURIComponent);
  const placeOf = (kind: string | null) =>
    kind === "idea" ? "idea" : kind === "helper" ? HELPER : basename(projectDir);
  const about = placeOf(url.searchParams.get("about"));
  const folder = about === "idea" ? IDEAS_DIR : about === HELPER ? HELPER_DIR : projectDir;
  if (place === "chats" && method === "GET" && !name) return listChats(about);
  if (place === "chats" && method === "POST") {
    const chat = parseChat(await body());
    if (!chat) throw new Error("This chat cannot be saved.");
    await saveChat({ ...chat, about: placeOf(chat.about) });
    return { ok: true };
  }
  if (place === "chats" && name && CHAT_ID.test(name)) {
    const file = join(CHATS_DIR, `${name}.json`);
    if (method === "GET") return JSON.parse(await readFile(file, "utf8"));
    if (method === "DELETE") {
      await rm(file, { force: true });
      return { ok: true };
    }
  }
  if (place === "carry" && method === "POST" && name && CHAT_ID.test(name)) {
    return carryIdea(name, projectDir);
  }
  if (place === "notes" && method === "GET" && name) {
    return readNote(name, folder);
  }
  if (place === "pictures" && method === "POST") {
    return keepPicture(folder, JSON.parse(await body()).data);
  }
  if (place === "film-voice" && method === "GET") return readFilmVoice(projectDir);
  if (place === "film-voice" && method === "POST") return saveFilmVoice(projectDir, await body());
  if (place === "settings" && method === "GET") {
    return readFile(SETTINGS_FILE, "utf8").then(JSON.parse, () => null);
  }
  if (place === "settings" && method === "POST") {
    const settings: unknown = JSON.parse(await body());
    // One after the other: two at once would trip over the same temporary file.
    const text = JSON.stringify(settings, null, 2);
    settingsSaved = settingsSaved.catch(() => {}).then(() => replaceFile(SETTINGS_FILE, text));
    await settingsSaved;
    return { ok: true };
  }
  if (place === "elevenlabs" && method === "GET") return elevenLabsStatus();
  if (place === "elevenlabs" && method === "POST") {
    return saveElevenLabsKey(JSON.parse(await body()).key);
  }
  if (place === "deepseek" && method === "POST") {
    return saveDeepSeekKey(JSON.parse(await body()).key);
  }
  if (place === "chrome" && method === "POST" && name) {
    const { account, words } = JSON.parse(await body());
    return openChrome(name, account, words);
  }
  if (place === "notes" && method === "GET") return listNotes();
  if (place === "notes" && method === "POST") return changeNote(JSON.parse(await body()));
  if (place === "reminders" && method === "GET") return listReminders();
  if (place === "reminders" && method === "POST") return changeReminder(JSON.parse(await body()));
  if (place === "updates" && method === "GET") return updates.state();
  if (place === "updates" && method === "POST") return updates.change(JSON.parse(await body()));
  if (place === "drive" && method === "GET" && !name) return driveStatus();
  if (place === "drive" && method === "POST" && !name) {
    return saveDriveCodes(JSON.parse(await body()));
  }
  if (place === "drive" && method === "POST" && name === "signin") return driveSignIn();
  if (place === "drive" && method === "POST" && name === "open") {
    return showOnDrive(projectDir, JSON.parse(await body()).video);
  }
  if (place === "youtube" && method === "GET" && !name) return youtubeStatus();
  if (place === "youtube" && method === "GET" && name === "numbers") {
    return youtubePage(Object.fromEntries(url.searchParams));
  }
  if (place === "youtube" && method === "GET" && name === "picture") {
    return youtubePicture(url.searchParams.get("video"));
  }
  if (place === "youtube" && method === "POST" && !name) {
    return youtubeRemove(JSON.parse(await body()));
  }
  if (place === "youtube" && method === "POST" && name === "signin") return youtubeSignIn();
  if (place === "films" && method === "GET") return listFilms();
  if (place === "films" && method === "POST") {
    if (name) return openFilm(name);
    return { name: await createFilm(String(JSON.parse(await body()).title)) };
  }
  if (place === "videos" && method === "GET") return listVideos();
  if (place === "reveal" && method === "POST" && name && VIDEO.test(name)) {
    reveal(name);
    return { ok: true };
  }
  return undefined;
}
