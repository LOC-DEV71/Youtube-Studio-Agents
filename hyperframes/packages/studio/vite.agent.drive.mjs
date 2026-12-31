/**
 * Keeps finished films in the person's own Google Drive and clears them off this computer.
 * Nothing is ever deleted here that Drive has not confirmed, by checksum, to hold.
 */
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { mkdir, open, readdir, rename, rm, stat, statfs } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import {
  askToken,
  DRIVE_SECRET as SECRET,
  openBrowser,
  readJson,
  SIGN,
  signInDoor,
  TOKEN,
  writeJson,
} from "./vite.agent.google.mjs";
import { checkZip, unpack, writeZip } from "./vite.agent.zip.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const RENDERS = resolve(HERE, "data/renders");
const HALF_DONE = join(tmpdir(), "youtube-create-drive");
const ROOT = "Youtube Create";
/** Only the files this app put there: nothing else in the person's Drive can be seen or touched. */
const SCOPE = "https://www.googleapis.com/auth/drive.file";
const FOLDER = "application/vnd.google-apps.folder";
const GOOGLE = {
  sign: SIGN,
  token: TOKEN,
  api: "https://www.googleapis.com",
};
const ENDED = "Google ended this sign-in. Sign in again under Cài đặt, tab Google Drive.";
const door = signInDoor(ENDED);
const NOT_READY =
  "Google Drive is not connected yet: the person pastes the two codes and signs in under Cài đặt, tab Google Drive.";

/** Made anew when a film opens. */
const CACHE = /^\.(waveform-cache|transcode-cache|thumbnails)(\/|$)/;
/** In use while Studio has the film open. */
const BUSY = /^\.hyperframes\/(video-state|drive-luu)/;
const MEDIA =
  /\.(png|jpe?g|webp|gif|avif|mp4|webm|mov|m4v|mp3|wav|ogg|m4a|flac|glb|gltf|blend|pdf|psd)$/i;
/** Text this small stays, so the film, its chat and its words can still be read here. */
const SMALL = 200_000;
/** Shown on Drive as files of their own, to open on a phone or upload from there. */
const LOOSE = /^(thumbnail[^/]*|[^/]+\.(md|srt))$/i;
const RECORD = ".hyperframes/drive-luu.json";
/** Read by the assistant and by the Home page. */
export const MARK = "tren-drive.json";

const PIECE = 32 * 1024 * 1024; // A multiple of 256 KiB, as Google asks.
/** Short of what the assistants' programs allow one tool; the next call goes on where this one stopped. */
const PATIENCE_MS = 15 * 60_000;

export async function md5(file) {
  const hash = createHash("md5");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}

// ---- signing in ----

/** The two codes, or the whole file Google offers for download, pasted into the first box. */
export function readCodes(id, secret) {
  let codes = { id: String(id ?? "").trim(), secret: String(secret ?? "").trim() };
  if (codes.id.startsWith("{")) {
    let file;
    try {
      file = JSON.parse(codes.id);
    } catch {
      throw new Error("This file is not complete. Copy all of it.");
    }
    if (file.web) throw new Error("This is a web client. Make one of the type Desktop app.");
    codes = { id: file.installed?.client_id ?? "", secret: file.installed?.client_secret ?? "" };
  }
  if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(codes.id))
    throw new Error(
      "The Client ID ends with .apps.googleusercontent.com. An API key does not work here.",
    );
  if (!/^[\w-]{10,100}$/.test(codes.secret)) throw new Error("The Client secret is missing.");
  return codes;
}

const passes = new Map();
async function pass({ secret = SECRET, google = GOOGLE }) {
  const kept = passes.get(secret);
  const saved = await readJson(secret);
  if (!saved?.refresh) throw new Error(NOT_READY);
  if (kept?.of === saved.refresh && kept.until > Date.now()) return kept.token;
  const { access_token: token, expires_in: seconds } = await askToken(
    {
      grant_type: "refresh_token",
      refresh_token: saved.refresh,
      client_id: saved.id,
      client_secret: saved.secret,
    },
    google,
    ENDED,
  );
  passes.set(secret, { of: saved.refresh, token, until: Date.now() + (seconds - 120) * 1000 });
  return token;
}

async function call(path, settings, init = {}) {
  const { google = GOOGLE } = settings;
  for (let tries = 0; ; tries++) {
    let problem;
    try {
      const response = await fetch(path.startsWith("http") ? path : `${google.api}${path}`, {
        signal: AbortSignal.timeout(120_000),
        ...init,
        headers: { ...init.headers, Authorization: `Bearer ${await pass(settings)}` },
      });
      if (response.ok || response.status === 308) return response;
      const { error } = await response.json().catch(() => ({}));
      problem = Object.assign(new Error(`Google Drive: ${error?.message ?? response.status}`), {
        status: response.status,
      });
      if (error?.errors?.[0]?.reason === "storageQuotaExceeded")
        throw Object.assign(new Error("Google Drive is full."), { status: 403 });
      if (response.status < 500 && response.status !== 429) throw problem;
    } catch (error) {
      if (error.status && error.status < 500 && error.status !== 429) throw error;
      problem = error;
    }
    if (tries >= 4 || init.once) throw problem;
    await new Promise((next) => setTimeout(next, (settings.pause ?? 1000) * 2 ** tries));
  }
}

/** For the settings page. The codes themselves are never sent back. */
export async function driveStatus(settings = {}) {
  const saved = await readJson(settings.secret ?? SECRET);
  const { waiting, problem } = door;
  const known = { hasKey: Boolean(saved?.id), signedIn: false, waiting, problem };
  if (!saved?.refresh) return known;
  try {
    const about = await call("/drive/v3/about?fields=user(emailAddress),storageQuota", settings);
    const { user, storageQuota } = await about.json();
    const limit = Number(storageQuota?.limit ?? 0);
    return {
      ...known,
      signedIn: true,
      account: user?.emailAddress,
      used: Number(storageQuota?.usage ?? 0),
      limit: limit || undefined,
    };
  } catch (error) {
    return { ...known, problem: error.message };
  }
}

export async function saveDriveCodes({ id, secret } = {}, settings = {}) {
  const file = settings.secret ?? SECRET;
  door.close();
  door.problem = undefined;
  if (!id) await rm(file, { force: true });
  else await writeJson(file, readCodes(id, secret));
  return driveStatus(settings);
}

export async function driveSignIn(settings = {}) {
  const { secret = SECRET, google = GOOGLE, show } = settings;
  const saved = await readJson(secret);
  if (!saved?.id) throw new Error("Paste the two codes first.");
  return door.open({
    client: saved,
    scope: SCOPE,
    google,
    show,
    name: "Google Drive",
    keep: (given) => writeJson(secret, { ...saved, refresh: given.refresh_token }),
  });
}

// ---- files on Drive ----

const quoted = (text) => `'${text.replace(/[\\']/g, "\\$&")}'`;

async function folderOf(name, parent, settings) {
  const q = `name = ${quoted(name)} and mimeType = '${FOLDER}' and trashed = false and ${quoted(parent)} in parents`;
  const found = await call(
    `/drive/v3/files?${new URLSearchParams({ q, fields: "files(id,webViewLink)" })}`,
    settings,
  );
  const { files } = await found.json();
  if (files[0]) return files[0];
  const made = await call("/drive/v3/files?fields=id,webViewLink", settings, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, mimeType: FOLDER, parents: [parent] }),
  });
  return made.json();
}

/** Whether Drive still holds exactly this file. */
async function holds({ id, md5: sum }, settings) {
  try {
    const answer = await call(`/drive/v3/files/${id}?fields=md5Checksum,trashed`, settings);
    const { md5Checksum, trashed } = await answer.json();
    return md5Checksum === sum && trashed !== true;
  } catch (error) {
    if (error.status === 404) return false;
    throw error;
  }
}

const toTrash = (id, settings) =>
  call(`/drive/v3/files/${id}`, settings, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: '{"trashed":true}',
  }).catch(() => {});

class NotYet extends Error {}

/** Sends one file in pieces. `job` remembers how far it came, over calls and lost connections. */
async function send(job, parent, settings, keep, until) {
  const { path, name, size, sum } = job;
  if (job.id && (await holds({ id: job.id, md5: sum }, settings))) return;
  delete job.id;
  if (!job.address) {
    const begun = await call(
      "/upload/drive/v3/files?uploadType=resumable&fields=id,md5Checksum,webViewLink",
      settings,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Upload-Content-Length": String(size) },
        body: JSON.stringify({ name, parents: [parent] }),
      },
    );
    job.address = begun.headers.get("location");
    job.sent = 0;
    await keep();
  }
  const file = await open(path);
  try {
    for (let failures = 0; ; ) {
      if (Date.now() > until) throw new NotYet();
      const body = Buffer.alloc(Math.min(PIECE, size - job.sent));
      await file.read(body, 0, body.length, job.sent);
      const range = body.length ? `${job.sent}-${job.sent + body.length - 1}` : "*";
      let answer;
      try {
        answer = await call(job.address, settings, {
          method: "PUT",
          headers: { "Content-Range": `bytes ${range}/${size}` },
          body,
          once: true,
          signal: AbortSignal.timeout(10 * 60_000),
        });
        failures = 0;
      } catch (error) {
        if (error.status === 404 || error.status === 410) {
          // Google keeps a half-sent file for a week.
          delete job.address;
          return await send(job, parent, settings, keep, until);
        }
        if ((error.status && error.status < 500 && error.status !== 429) || ++failures > 5)
          throw error;
        await new Promise((next) => setTimeout(next, (settings.pause ?? 1000) * 2 ** failures));
        answer = await call(job.address, settings, {
          method: "PUT",
          headers: { "Content-Range": `bytes */${size}` },
        });
      }
      if (answer.status !== 308) {
        const { id, md5Checksum, webViewLink } = await answer.json();
        delete job.address;
        if (md5Checksum !== sum) {
          await toTrash(id, settings);
          throw new Error(
            `"${name}" arrived damaged on Google Drive. Nothing was deleted; try again.`,
          );
        }
        job.id = id;
        job.link = webViewLink;
        await keep();
        return;
      }
      const got = /bytes=0-(\d+)/.exec(answer.headers.get("range") ?? "")?.[1];
      job.sent = got === undefined ? 0 : Number(got) + 1;
      await keep();
    }
  } finally {
    await file.close();
  }
}

// ---- the film on this computer ----

/** Every file of the film with its size and time, without what Studio makes anew. */
async function filesOf(project) {
  const found = {};
  const walk = async (folder) => {
    for (const entry of await readdir(join(project, folder), { withFileTypes: true })) {
      const path = folder ? `${folder}/${entry.name}` : entry.name;
      if (CACHE.test(path) || BUSY.test(path) || path === MARK) continue;
      if (entry.isDirectory()) await walk(path);
      else if (entry.isFile()) {
        const { size, mtimeMs } = await stat(join(project, path));
        found[path] = [size, Math.round(mtimeMs)];
      }
    }
  };
  await walk("");
  return found;
}

const same = (a, b) => a !== undefined && b !== undefined && a[0] === b[0] && a[1] === b[1];
const own = (path) => !path.startsWith(".hyperframes/");
/** What was changed, added or removed since, leaving Studio's own notes out. */
const changes = (before, now) =>
  [...new Set([...Object.keys(before), ...Object.keys(now)])].filter(
    (path) => own(path) && !same(before[path], now[path]),
  );

/** Studio names an export "<film>_<date>_<time>-<random>.mp4". */
async function exportsOf(film, renders) {
  const names = (await readdir(renders).catch(() => [])).filter(
    (name) => /^(.+)_\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d.*\.(mp4|webm|mov)$/i.exec(name)?.[1] === film,
  );
  return Promise.all(
    names.map(async (name) => {
      const { size, mtimeMs } = await stat(join(renders, name));
      return { name, path: join(renders, name), size, time: Math.round(mtimeMs) };
    }),
  );
}

/** An export under way writes in a hidden folder beside the finished ones. */
async function notExporting(renders) {
  const names = await readdir(renders).catch(() => []);
  if (names.some((name) => name.startsWith(".") && name.includes("transaction")))
    throw new Error("A video is being exported now. Wait until it is done.");
}

const mark = (project, { saved, link, cleaned }) =>
  writeJson(join(project, MARK), {
    saved: new Date(saved).toISOString(),
    link,
    cleaned,
    note: cleaned
      ? "The pictures, clips and sounds of this film are only on Google Drive now. Call drive_back before changing, checking or exporting it."
      : "A copy of this film is on Google Drive; everything is still here too.",
  });

// One after another: two at once would send the same film twice.
let turn = Promise.resolve();
const inTurn = (work) => (args, settings) => {
  const mine = turn.then(() => work(args ?? {}, settings));
  turn = mine.catch(() => {});
  return mine;
};

/** The videos of a film that are on Drive, each with its link, whether or not they are still here. */
export async function driveVideos(project) {
  const record = await readJson(join(project, RECORD));
  return (record?.parts ?? [])
    .filter(({ kind, link }) => kind === "video" && link?.startsWith("https://"))
    .map(({ name, size, link }) => ({ name, size, link, saved: record.saved }));
}

/** Opens a saved video, or the film's folder, on Drive. Only addresses Google gave are ever opened. */
export async function showOnDrive(project, video, show = openBrowser) {
  const record = await readJson(join(project, RECORD));
  const link = video ? record?.parts.find(({ name }) => name === video)?.link : record?.link;
  if (!link?.startsWith("https://drive.google.com/"))
    throw new Error("This is not on Google Drive.");
  show(link);
  return { opened: link };
}

export const driveSave = inTurn(async (_args, settings) => {
  const { project, renders = RENDERS, halfDone = HALF_DONE, patience = PATIENCE_MS } = settings;
  const until = Date.now() + patience;
  const film = basename(project);
  await pass(settings);
  await notExporting(renders);
  const last = await readJson(join(project, RECORD));
  if (last?.cleaned)
    throw new Error(
      "This film was already cleaned here; its files are on Google Drive. Call drive_back first when it has to change.",
    );
  const files = await filesOf(project);
  const videos = await exportsOf(film, renders);
  const place = join(halfDone, film);
  const plan = join(place, "viec.json");
  const zip = join(place, "du-an.zip");

  let job = await readJson(plan);
  const video = ({ name, size, time }) => `${name}|${size}|${time}`;
  const goesOn =
    job &&
    existsSync(zip) &&
    changes(job.files, files).length === 0 &&
    job.videos.map(video).join() === videos.map(video).join();
  if (!goesOn) {
    await rm(place, { recursive: true, force: true });
    await mkdir(place, { recursive: true });
    const bytes = Object.values(files).reduce((sum, [size]) => sum + size, 0);
    const disk = await statfs(place);
    if (disk.bavail * disk.bsize < bytes + 1e9)
      throw new Error(`Packing needs ${Math.ceil(bytes / 1e9) + 1} GB free on this computer.`);
    const entries = await writeZip(project, Object.keys(files), zip);
    await checkZip(zip, entries);
    if (changes(files, await filesOf(project)).length)
      throw new Error("The film changed while it was packed. Try again when nothing works on it.");
    const date = new Date().toISOString().slice(0, 16).replace("T", "_").replace(":", "-");
    const parts = [
      { kind: "film", path: zip, name: `${film}_du-an_${date}.zip` },
      ...Object.keys(files)
        .filter((path) => LOOSE.test(path))
        .map((path) => ({ kind: "loose", path: join(project, path), name: path })),
      ...videos.map(({ path, name }) => ({ kind: "video", path, name })),
    ];
    for (const part of parts) {
      part.size = (await stat(part.path)).size;
      part.sum = await md5(part.path);
      // A video already there is not sent again.
      const there = last?.parts.find(({ name, sum }) => name === part.name && sum === part.sum);
      Object.assign(part, { id: there?.id, link: there?.link });
    }
    job = { files, entries, videos, parts };
    await writeJson(plan, job);
  }

  const keep = () => writeJson(plan, job);
  const root = await folderOf(ROOT, "root", settings);
  const folder = await folderOf(film, root.id, settings);
  const parts = job.parts.filter(({ size }) => size > 0);
  try {
    for (const part of parts) await send(part, folder.id, settings, keep, until);
  } catch (error) {
    if (!(error instanceof NotYet)) throw error;
    const all = parts.reduce((sum, { size }) => sum + size, 0);
    const sent = parts.reduce((sum, part) => sum + (part.id ? part.size : (part.sent ?? 0)), 0);
    return {
      finished: false,
      percent: Math.floor((sent / all) * 100),
      next: "Call drive_save again: it goes on from here.",
    };
  }
  // A video no longer here is still on Drive: it stays in the list.
  const earlier = (last?.parts ?? []).filter(
    ({ kind, name }) => kind === "video" && !parts.some((part) => part.name === name),
  );
  const record = {
    saved: Date.now(),
    link: folder.webViewLink,
    cleaned: false,
    ...job,
    parts: [...parts, ...earlier],
  };
  await writeJson(join(project, RECORD), record);
  await mark(project, record);
  // The copies this one replaces wait in Drive's bin for 30 days.
  const kept = new Set(record.parts.map(({ id }) => id));
  for (const { id, kind } of last?.parts ?? [])
    if (!kept.has(id) && kind !== "video") await toTrash(id, settings);
  await rm(place, { recursive: true, force: true });
  return {
    finished: true,
    link: folder.webViewLink,
    megabytes: Math.round(parts.reduce((sum, { size }) => sum + size, 0) / 1e6),
    videos: record.parts
      .filter(({ kind }) => kind === "video")
      .map(({ name, link }) => ({ name, link })),
    checked: "Drive holds every file, compared by checksum.",
  };
});

export const driveClean = inTurn(async ({ keep_videos: keepVideos }, settings) => {
  const { project, renders = RENDERS } = settings;
  const record = await readJson(join(project, RECORD));
  if (!record) throw new Error("Not on Google Drive yet. Call drive_save first.");
  if (record.cleaned) throw new Error("This film is already cleaned here.");
  await notExporting(renders);
  const now = await filesOf(project);
  const changed = changes(record.files, now);
  if (changed.length)
    throw new Error(
      `Changed since it was saved: ${changed.slice(0, 5).join(", ")}. Call drive_save again first. Nothing was deleted.`,
    );
  for (const part of record.parts) {
    const needed =
      part.kind === "film" || record.videos.some(({ name }) => name === part.name && !keepVideos);
    if (needed && !(await holds({ id: part.id, md5: part.sum }, settings)))
      throw new Error(
        `"${part.name}" is no longer on Google Drive as it was saved. Nothing was deleted. Call drive_save again.`,
      );
  }
  // Told first: were it cut off halfway, the film would still know where its files are.
  record.cleaned = true;
  await writeJson(join(project, RECORD), record);
  await mark(project, record);

  let freed = 0;
  const left = [];
  const drop = async (path, name, size) => {
    try {
      await rm(path);
      freed += size;
    } catch {
      left.push(name); // Open in a player, most likely.
    }
  };
  for (const [path, seen] of Object.entries(record.files)) {
    if (same(seen, now[path]) && (MEDIA.test(path) || seen[0] > SMALL))
      await drop(join(project, path), path, seen[0]);
  }
  for (const cache of [".waveform-cache", ".transcode-cache", ".thumbnails"])
    await rm(join(project, cache), { recursive: true, force: true }).catch(() => left.push(cache));
  if (!keepVideos) {
    for (const { name, path, size, time } of record.videos) {
      const here = await stat(path).catch(() => null);
      if (!here || !same([size, time], [here.size, Math.round(here.mtimeMs)])) continue;
      await drop(path, name, size);
      await rm(path.slice(0, -extname(path).length) + ".meta.json", { force: true });
    }
  }
  return {
    freedMegabytes: Math.round(freed / 1e6),
    link: record.link,
    stillHere: "The chat, scripts, notes and the film's own page.",
    ...(left.length ? { couldNotDelete: left.slice(0, 10) } : {}),
    back: "drive_back brings everything back.",
  };
});

async function fetchPart(part, to, settings) {
  await mkdir(dirname(to), { recursive: true });
  const half = `${to}.tai`;
  const answer = await call(`/drive/v3/files/${part.id}?alt=media`, settings, {
    signal: AbortSignal.timeout(60 * 60_000),
  });
  await pipeline(Readable.fromWeb(answer.body), createWriteStream(half));
  if ((await md5(half)) !== part.sum) {
    await rm(half);
    throw new Error(`"${part.name}" came back damaged. Try again.`);
  }
  await rename(half, to);
}

export const driveBack = inTurn(async ({ videos: withVideos }, settings) => {
  const { project, renders = RENDERS, halfDone = HALF_DONE } = settings;
  const record = await readJson(join(project, RECORD));
  if (!record) throw new Error("This film was never saved to Google Drive.");
  const zip = join(halfDone, `${basename(project)}-ve.zip`);
  const part = record.parts.find(({ kind }) => kind === "film");
  await mkdir(halfDone, { recursive: true });
  const disk = await statfs(halfDone);
  if (disk.bavail * disk.bsize < part.size * 2 + 1e9)
    throw new Error(`This needs ${Math.ceil((part.size * 2) / 1e9) + 1} GB free on this computer.`);
  await fetchPart(part, zip, settings);
  // Only what is missing comes back: words changed here meanwhile stay as they are now.
  for (const [path, entry] of Object.entries(record.entries))
    await unpack(zip, entry, join(project, path), record.files[path][1]);
  await rm(zip, { force: true });
  const missing = Object.keys(record.files).filter((path) => !existsSync(join(project, path)));
  if (missing.length)
    throw new Error(`Not everything came back: ${missing.slice(0, 5).join(", ")}. Try again.`);
  record.cleaned = false;
  await writeJson(join(project, RECORD), record);
  await mark(project, record);
  const back = [];
  for (const video of withVideos ? record.parts.filter(({ kind }) => kind === "video") : []) {
    const to = join(renders, video.name);
    if (!existsSync(to)) await fetchPart(video, to, settings);
    back.push(video.name);
  }
  return { back: Object.keys(record.files).length, videos: back };
});

export const DRIVE_TOOLS = [
  {
    name: "drive_save",
    description:
      "Puts this whole film in the person's own Google Drive: the project as one zip, its finished videos, thumbnail, description and subtitles. Compares checksums. Deletes nothing here. A big film may need several calls: while finished is false, call it again. Only when the person asks for it.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "drive_clean",
    description:
      "Frees this computer of a film that drive_save has finished: its pictures, clips, sounds and exported videos are deleted here. It looks at Google Drive itself first and refuses when a file is missing there or the film has changed. Only when the person asked to clean up; that request is enough, do not ask again. Never delete a film's files any other way.",
    inputSchema: {
      type: "object",
      properties: {
        keep_videos: { type: "boolean", description: "True leaves the exported videos here" },
      },
    },
  },
  {
    name: "drive_back",
    description:
      "Brings a cleaned film back from Google Drive so it can be changed, checked or exported again. What was edited here meanwhile stays.",
    inputSchema: {
      type: "object",
      properties: {
        videos: { type: "boolean", description: "True also brings the exported videos back" },
      },
    },
  },
];
