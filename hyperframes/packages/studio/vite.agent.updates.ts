/**
 * Keeps a downloaded copy of the app up to date with its public repository, straight from GitHub.
 * It only looks by itself. When the person says so, the changed files are fetched into a folder of
 * their own, and the Windows app puts them in place before it starts next time (cap-nhat.ps1), so
 * work under way is never interrupted.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

const REPO = "LOC-DEV71/Youtube-Studio-Agents";
const FIRST_LOOK = 30_000;
const LOOK_EVERY = 6 * 60 * 60_000;
/** GitHub lists no more than this in one answer. */
const MOST_FILES = 300;
const AT_ONCE = 6;
/** Not part of the running app. */
const SKIPPED = /^(docs|images)\//;
const VERSION_FILE = "hyperframes/packages/studio/src/components/agent/version.ts";
const WINDOWS_TEXT = /\.(bat|ps1)$/i;
const SHA = /^[0-9a-f]{40}$/;

export interface UpdateState {
  /** The commit this copy was made from; null where the app is being developed. */
  current: string | null;
  date?: string;
  /** When GitHub was last asked. */
  checked?: number;
  latest?: string;
  /** The number people see, when the new version has another one. */
  version?: string;
  changes: string[];
  /** Everything is here and goes in at the next start. */
  ready: boolean;
  /** Too much has changed to fetch it file by file. */
  large: boolean;
  busy: boolean;
  error?: string;
}

interface Changed {
  filename: string;
  sha: string;
  status: string;
  previous_filename?: string;
}

/** A name from outside must stay inside the app's folder. */
export const safePath = (path: string): boolean =>
  !/[\\:*?"<>|]/.test(path) &&
  path.split("/").every((part) => part !== "" && part !== "." && part !== "..") &&
  !path.startsWith("cap-nhat/");

/** What git calls a file with this content. */
export const blobSha = (bytes: Buffer): string =>
  createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");

export function createUpdates(root: string, get: typeof fetch = fetch) {
  const folder = join(root, "cap-nhat");
  const plan = join(folder, "ke-hoach.json");
  const read = (file: string) => {
    try {
      return JSON.parse(readFileSync(file, "utf8"));
    } catch {
      return null;
    }
  };
  // GitHub writes the commit into this file when it packs the ZIP; the installer keeps it.
  const [sha = "", date] = existsSync(join(root, "phien-ban.txt"))
    ? readFileSync(join(root, "phien-ban.txt"), "utf8").trim().split(/\s+/)
    : [];
  const waiting = read(plan);
  const failed = read(join(folder, "loi.json"));
  const state: UpdateState = {
    current: SHA.test(sha) ? sha : null,
    date,
    latest: waiting?.to,
    version: waiting?.version,
    changes: waiting?.changes ?? [],
    ready: Boolean(waiting),
    large: false,
    busy: false,
    error: failed?.message,
  };
  let files: Changed[] = [];
  let latestDate = "";

  async function look(): Promise<void> {
    const answer = await get(
      `https://api.github.com/repos/${REPO}/compare/${state.current}...main`,
      {
        headers: { Accept: "application/vnd.github+json", "User-Agent": "youtube-create" },
        signal: AbortSignal.timeout(20_000),
      },
    ).catch(() => null);
    if (!answer) throw new Error("Không nối được tới GitHub.");
    if (answer.status === 403 || answer.status === 429)
      throw new Error("GitHub đang giới hạn lượt hỏi, thử lại sau một giờ.");
    state.checked = Date.now();
    if (answer.status === 404) {
      state.large = true;
      return;
    }
    if (!answer.ok) throw new Error("GitHub đang trục trặc, thử lại sau.");
    const said = await answer.json();
    if (said.status === "identical") {
      Object.assign(state, { latest: state.current, changes: [], ready: false, large: false });
      await rm(plan, { force: true });
      return;
    }
    const commits: { sha: string; commit: { message: string; committer: { date: string } } }[] =
      said.commits;
    files = said.files;
    state.large =
      said.status !== "ahead" ||
      commits.length !== said.ahead_by ||
      files.length >= MOST_FILES ||
      !files.every((one) => safePath(one.filename) && safePath(one.previous_filename ?? "x"));
    const last = commits.at(-1);
    if (!last) return;
    if (last.sha !== state.latest) state.ready = false;
    state.latest = last.sha;
    latestDate = last.commit.committer.date;
    state.changes = commits
      .map(({ commit }) => commit.message.split("\n")[0])
      .reverse()
      .slice(0, 8);
    state.version = undefined;
    if (!files.some(({ filename }) => filename === VERSION_FILE)) return;
    const text = await get(
      `https://raw.githubusercontent.com/${REPO}/${last.sha}/${VERSION_FILE}`,
      {
        signal: AbortSignal.timeout(20_000),
      },
    )
      .then((file) => (file.ok ? file.text() : ""))
      .catch(() => ""); // Only the number would be missing.
    state.version = /APP_VERSION = "([\d.]{1,12})"/.exec(text)?.[1];
  }

  async function bring(): Promise<void> {
    if (state.ready || state.large || !state.latest || state.latest === state.current) return;
    const to = state.latest;
    const place = join(folder, "moi");
    // Without a plan the Windows app does not touch what is half here.
    await rm(plan, { force: true });
    await rm(place, { recursive: true, force: true });
    const wanted = files.filter(
      ({ status, filename }) => status !== "removed" && !SKIPPED.test(filename),
    );
    const left = [...wanted];
    const work = async () => {
      for (let one = left.pop(); one; one = left.pop()) {
        const path = one.filename.split("/").map(encodeURIComponent).join("/");
        const answer = await get(`https://raw.githubusercontent.com/${REPO}/${to}/${path}`, {
          signal: AbortSignal.timeout(120_000),
        });
        if (!answer.ok) throw new Error("Chưa tải được bản mới, thử lại sau.");
        const bytes = Buffer.from(await answer.arrayBuffer());
        if (blobSha(bytes) !== one.sha) throw new Error("File tải về bị sai, thử lại sau.");
        const file = join(place, one.filename);
        await mkdir(dirname(file), { recursive: true });
        // The repository keeps these with plain line ends, and Windows wants its own.
        await writeFile(
          file,
          WINDOWS_TEXT.test(file) ? bytes.toString("utf8").replace(/\r?\n/g, "\r\n") : bytes,
        );
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, work));
    const names = wanted.map(({ filename }) => filename);
    const gone = files.flatMap(({ status, filename, previous_filename }) =>
      status === "removed" ? [filename] : (previous_filename ?? []),
    );
    const touches = (what: RegExp) => [...names, ...gone].some((name) => what.test(name));
    const install = touches(/(^|\/)(package\.json|bun\.lock)$/);
    await mkdir(folder, { recursive: true });
    await writeFile(
      plan,
      JSON.stringify({
        from: state.current,
        to,
        date: latestDate,
        version: state.version,
        changes: state.changes,
        files: names,
        remove: gone.filter((name) => !SKIPPED.test(name) && !names.includes(name)),
        install,
        build: install || touches(/^hyperframes\/packages\/(?!studio\/)/),
        app: touches(/^hyperframes\/(app-windows\/|studio-viet\.ico)/),
      }),
    );
    state.ready = true;
  }

  let running: Promise<void> | null = null;
  /** One at a time: a second call waits for the first. */
  const run = (fetchToo: boolean): Promise<void> => {
    if (!state.current) return Promise.resolve();
    running ??= (async () => {
      state.busy = true;
      state.error = undefined;
      try {
        await look();
        if (fetchToo) await bring();
      } catch (error) {
        state.error = error instanceof Error ? error.message : String(error);
      } finally {
        state.busy = false;
        running = null;
      }
    })();
    return running;
  };

  return {
    state: (): UpdateState => ({ ...state }),
    async change(wish: { act?: string }): Promise<UpdateState> {
      if (wish.act === "look") await run(false);
      else if (wish.act === "get") await run(true);
      return { ...state };
    },
    /** Looks by itself soon after the start and then a few times a day. */
    watch(): () => void {
      if (!state.current) return () => {};
      const first = setTimeout(() => void run(false), FIRST_LOOK);
      const timer = setInterval(() => void run(false), LOOK_EVERY);
      return () => {
        clearTimeout(first);
        clearInterval(timer);
      };
    },
  };
}

export type Updates = ReturnType<typeof createUpdates>;
export const updates = createUpdates(resolve(__dirname, "../../.."));
