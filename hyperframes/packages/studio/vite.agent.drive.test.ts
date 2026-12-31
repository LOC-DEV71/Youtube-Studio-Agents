// @vitest-environment node
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import {
  driveBack,
  driveClean,
  driveSave,
  driveSignIn,
  driveStatus,
  driveVideos,
  readCodes,
  saveDriveCodes,
  showOnDrive,
} from "./vite.agent.drive.mjs";

interface Kept {
  name: string;
  parents: string[];
  folder: boolean;
  bytes: Buffer;
  trashed: boolean;
}
const ID = "123-abc.apps.googleusercontent.com";
const CODES = { id: ID, secret: "GOCSPX-0123456789" };

let root = "";
let drive: Server;
let kept: Map<string, Kept>;
/** What goes wrong next: "cut" loses half a piece, "damage" changes a byte. */
let trouble: string[] = [];
let settings: Record<string, unknown> & { project: string; renders: string };

function googleDrive() {
  const half = new Map<string, Kept & { size: number }>();
  let next = 1;
  return createServer((req, res) => {
    const pieces: Buffer[] = [];
    req.on("data", (piece) => pieces.push(piece));
    req.on("end", () => {
      const body = Buffer.concat(pieces);
      const url = new URL(req.url ?? "", "http://x");
      const say = (value: unknown, code = 200, headers = {}) =>
        res.writeHead(code, headers).end(JSON.stringify(value));
      const about = (id: string) => {
        const file = kept.get(id);
        const md5Checksum = file && createHash("md5").update(file.bytes).digest("hex");
        return {
          id,
          md5Checksum,
          trashed: file?.trashed,
          webViewLink: `https://drive.google.com/${id}`,
        };
      };
      if (url.pathname === "/token") {
        const scope = "openid https://www.googleapis.com/auth/drive.file";
        return say({ access_token: "a", refresh_token: "r", expires_in: 3600, scope });
      }
      if (req.headers.authorization !== "Bearer a") return say({}, 401);
      if (url.pathname === "/drive/v3/about")
        return say({
          user: { emailAddress: "a@b.c" },
          storageQuota: { limit: "100", usage: "40" },
        });
      if (url.pathname === "/up") {
        const id = url.searchParams.get("id") ?? "";
        const file = half.get(id);
        if (!file) return say({}, 404);
        const from = /bytes (\d+)-/.exec(String(req.headers["content-range"]))?.[1];
        const wrong = from && trouble.shift();
        if (from) {
          const part = wrong === "cut" ? body.subarray(0, body.length >> 1) : body;
          file.bytes = Buffer.concat([file.bytes.subarray(0, Number(from)), part]);
        }
        if (wrong === "cut") return req.socket.destroy();
        if (wrong === "damage") file.bytes[0] ^= 1;
        if (file.bytes.length < file.size)
          return say(
            {},
            308,
            file.bytes.length ? { range: `bytes=0-${file.bytes.length - 1}` } : {},
          );
        kept.set(id, file);
        return say(about(id));
      }
      if (url.pathname.startsWith("/upload/")) {
        const id = `f${next++}`;
        const size = Number(req.headers["x-upload-content-length"]);
        const empty = { folder: false, bytes: Buffer.alloc(0), trashed: false, size };
        half.set(id, { ...JSON.parse(String(body)), ...empty });
        return say({}, 200, { location: `http://${req.headers.host}/up?id=${id}` });
      }
      const id = url.pathname.split("/")[4];
      if (id && req.method === "PATCH") {
        (kept.get(id) as Kept).trashed = true;
        return say({});
      }
      if (id && url.searchParams.get("alt")) return void res.end(kept.get(id)?.bytes);
      if (id) return kept.has(id) ? say(about(id)) : say({}, 404);
      if (req.method === "POST") {
        const made = `d${next++}`;
        const { name, parents } = JSON.parse(String(body));
        kept.set(made, { name, parents, folder: true, bytes: Buffer.alloc(0), trashed: false });
        return say(about(made));
      }
      const q = url.searchParams.get("q") ?? "";
      const files = [...kept].filter(
        ([, one]) => one.folder && q.includes(`'${one.name}'`) && q.includes(`'${one.parents[0]}'`),
      );
      return say({ files: files.map(([found]) => about(found)) });
    });
  });
}

const EXPORT = "phim-ma_2026-12-31_06-35-59-aa.mp4";
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "drive-"));
  kept = new Map();
  trouble = [];
  drive = googleDrive();
  await new Promise<void>((ready) => drive.listen(0, "127.0.0.1", ready));
  const address = `http://127.0.0.1:${(drive.address() as AddressInfo).port}`;
  const secret = join(root, "bi-mat.json");
  await writeFile(secret, JSON.stringify({ ...CODES, refresh: "r" }));
  settings = {
    project: join(root, "phim-ma"),
    renders: join(root, "renders"),
    halfDone: join(root, "dang-do"),
    secret,
    pause: 1,
    google: { api: address, token: `${address}/token`, sign: `${address}/sign` },
  };
  const put = async (path: string, text: string | Buffer) => {
    await mkdir(join(root, path, ".."), { recursive: true });
    await writeFile(join(root, path), text);
  };
  await put("phim-ma/index.html", "<p>phim</p>");
  await put("phim-ma/mo-ta-youtube.md", "mô tả");
  await put("phim-ma/assets/bà ôm Thắm.png", "tranh");
  await put("phim-ma/assets/n01.wav", Buffer.alloc(300_000, 7));
  await put("phim-ma/.hyperframes/backup/lon", Buffer.alloc(250_000, 3));
  await put("phim-ma/.waveform-cache/x.json", "{}");
  await put(`renders/${EXPORT}`, "video");
  await put("renders/phim-ma-2_2026-12-31_06-35-59-bb.mp4", "phim khac");
});
afterEach(async () => {
  drive.closeAllConnections();
  drive.close();
  await rm(root, { recursive: true, force: true });
});
const here = (path: string) => existsSync(join(settings.project, path));

it("saves a film, cleans it here and brings it back whole", async () => {
  trouble = ["cut"]; // The connection breaks in the first piece.
  expect(await driveSave({}, settings)).toMatchObject({
    finished: true,
    videos: [{ name: EXPORT, link: expect.stringContaining("https://drive.google.com/") }],
  });
  expect(here("assets/n01.wav")).toBe(true);
  expect(await driveClean({}, settings)).toMatchObject({ freedMegabytes: 1 });
  expect(["index.html", "mo-ta-youtube.md", "tren-drive.json"].every(here)).toBe(true);
  expect(["assets/n01.wav", "assets/bà ôm Thắm.png", ".waveform-cache"].some(here)).toBe(false);
  expect(await readdir(settings.renders)).toEqual(["phim-ma-2_2026-12-31_06-35-59-bb.mp4"]);
  await expect(driveSave({}, settings)).rejects.toThrow("already cleaned");
  const [video] = await driveVideos(settings.project);
  expect(video).toMatchObject({ name: EXPORT, size: 5 });
  let shown = "";
  await showOnDrive(settings.project, EXPORT, (link: string) => (shown = link));
  expect(shown).toBe(video.link);

  await writeFile(join(settings.project, "index.html"), "sua sau");
  expect(await driveBack({ videos: true }, settings)).toMatchObject({ videos: [EXPORT] });
  expect(await readFile(join(settings.project, "assets/bà ôm Thắm.png"), "utf8")).toBe("tranh");
  expect((await readFile(join(settings.project, "assets/n01.wav"))).length).toBe(300_000);
  expect(await readFile(join(settings.project, "index.html"), "utf8")).toBe("sua sau");
  expect(await readFile(join(settings.renders, EXPORT), "utf8")).toBe("video");
});

it("deletes nothing when the film changed or Drive lost it", async () => {
  await expect(driveClean({}, settings)).rejects.toThrow("Not on Google Drive yet");
  await driveSave({}, settings);
  await writeFile(join(settings.project, "assets/moi.png"), "moi");
  await expect(driveClean({}, settings)).rejects.toThrow("assets/moi.png");
  await driveSave({}, settings);
  const zips = [...kept.values()].filter(({ name }) => name.endsWith(".zip"));
  expect(zips.map(({ trashed }) => trashed)).toEqual([true, false]);
  expect([...kept.values()].filter(({ name }) => name === EXPORT)).toHaveLength(1);
  zips[1].trashed = true;
  await expect(driveClean({}, settings)).rejects.toThrow("no longer on Google Drive");
  expect(here("assets/n01.wav") && here("assets/moi.png")).toBe(true);
});

it("does not take a damaged copy for a saved one", async () => {
  trouble = ["damage"];
  await expect(driveSave({}, settings)).rejects.toThrow("damaged");
  await expect(driveClean({}, settings)).rejects.toThrow("Not on Google Drive yet");
});

it("goes on in the next call when time is up", async () => {
  expect(await driveSave({}, { ...settings, patience: -1 })).toMatchObject({ finished: false });
  expect(await driveSave({}, settings)).toMatchObject({ finished: true });
  expect([...kept.values()].filter(({ name }) => name.endsWith(".zip"))).toHaveLength(1);
});

it("waits for an export under way", async () => {
  await mkdir(join(settings.renders, ".x.transaction-1"));
  await expect(driveSave({}, settings)).rejects.toThrow("being exported");
});

it("signs in through the browser and tells the page no secret", async () => {
  await saveDriveCodes({}, settings);
  await expect(driveSave({}, settings)).rejects.toThrow("not connected");
  expect(await saveDriveCodes(CODES, settings)).toMatchObject({ hasKey: true, signedIn: false });
  let page = "";
  await driveSignIn({ ...settings, show: (url: string) => (page = url) });
  const asked = new URL(page).searchParams;
  expect(asked.get("scope")).toBe("https://www.googleapis.com/auth/drive.file");
  const back = asked.get("redirect_uri");
  expect((await fetch(`${back}/?state=la&code=c`)).status).toBe(404);
  await (await fetch(`${back}/?state=${asked.get("state")}&code=c`)).text();
  const status = await driveStatus(settings);
  expect(status).toMatchObject({ signedIn: true, account: "a@b.c", used: 40, limit: 100 });
  expect(JSON.stringify(status)).not.toContain("GOCSPX");
});

it("reads the codes, or Google's own file", () => {
  const file = { installed: { client_id: ID, client_secret: CODES.secret } };
  expect(readCodes(JSON.stringify(file), "")).toEqual(CODES);
  expect(() => readCodes("AIzaSyExample", "")).toThrow("API key");
  expect(() => readCodes(JSON.stringify({ web: file.installed }), "")).toThrow("Desktop app");
});
