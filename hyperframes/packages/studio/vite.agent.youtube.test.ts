// @vitest-environment node
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import {
  addReach,
  whoStays,
  youtubeNumbers,
  youtubePage,
  youtubeRemove,
  youtubeSignIn,
  youtubeStatus,
} from "./vite.agent.youtube.mjs";

const VIDEO = "abcdefghij1";
const HEAD = "date,channel_id,video_id,video_thumbnail_impressions,video_thumbnail_impressions_ctr";
let root = "";
let server: Server;
let asked: string[] = [];
let off = false;
let scope = "";
let settings: Record<string, unknown> & { file: string };

const row = (...cells: unknown[]) => cells;
const columns = (text: string) => text.split(",").map((name) => ({ name }));

function youtube() {
  return createServer((req, res) => {
    const url = new URL(req.url ?? "", `http://${req.headers.host}`);
    const fields = url.searchParams;
    asked.push(`${req.method} ${url.pathname} ${fields.get("dimensions") ?? ""}`.trim());
    const say = (value: unknown, code = 200) => res.writeHead(code).end(JSON.stringify(value));
    req.resume();
    if (url.pathname === "/token")
      return say({ access_token: "a", refresh_token: "r", expires_in: 3600, scope });
    if (off)
      return say({ error: { message: "x", errors: [{ reason: "accessNotConfigured" }] } }, 403);
    const item = {
      id: VIDEO,
      snippet: { title: "Dyatlov", channelId: "UC1", publishedAt: "2026-12-01T00:00:00Z" },
      statistics: { viewCount: "900", likeCount: "20" },
      contentDetails: { duration: "PT1M40S" },
      status: { privacyStatus: "public" },
    };
    if (url.pathname === "/data/channels")
      return say({
        items: [
          {
            id: "UC1",
            snippet: { title: "Event Horizon Files" },
            statistics: { subscriberCount: "12", videoCount: "1" },
            contentDetails: { relatedPlaylists: { uploads: "UU1" } },
          },
        ],
      });
    if (url.pathname === "/data/playlistItems")
      return say({ items: [{ contentDetails: { videoId: VIDEO } }] });
    if (url.pathname === "/data/videos") return say({ items: [item] });
    if (url.pathname === "/analytics/reports") {
      const kind = fields.get("dimensions");
      const metrics = String(fields.get("metrics"));
      const totals = row(700, 600, 51, 51.2, 10, 2, 20, 3, 1);
      const names = columns(kind ? `${kind},${metrics}` : metrics);
      if (!kind)
        return say({
          columnHeaders: names,
          rows: String(fields.get("endDate")) < "2026-12-01" ? [] : [totals],
        });
      if (kind === "day") return say({ columnHeaders: names, rows: [row("2026-12-05", 9)] });
      if (kind === "video") return say({ columnHeaders: names, rows: [row(VIDEO, ...totals)] });
      if (kind === "elapsedVideoTimeRatio")
        return say({
          columnHeaders: names,
          rows: Array.from({ length: 100 }, (_, n) => row((n + 1) / 100, n < 30 ? 1 : 0.6, 0.5)),
        });
      if (kind === "country") return say({ columnHeaders: names, rows: [row("US", 500)] });
      return say({ columnHeaders: names, rows: [row("YT_SEARCH", 400, 300)] });
    }
    if (url.pathname === "/reporting/jobs")
      return say(req.method === "POST" ? { id: "j1", reportTypeId: "x" } : {});
    if (url.pathname === "/reporting/jobs/j1/reports") {
      const file = (name: string, createTime: string) => ({
        startTime: "2026-12-10T08:00:00Z",
        createTime,
        downloadUrl: `http://${req.headers.host}/file/${name}`,
      });
      return say({
        reports: [
          file("new", "2026-12-13T00:00:00Z"),
          file("old", "2026-12-12T00:00:00Z"),
          {
            ...file("evil", "2026-12-12T00:00:00Z"),
            startTime: "2026-12-11T08:00:00Z",
            downloadUrl: "http://localhost:1/steal",
          },
        ],
      });
    }
    if (url.pathname === "/file/new")
      return void res.end(`${HEAD}\n20261210,UC1,${VIDEO},1000,0.05\n`);
    say({}, 404);
  });
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "youtube-"));
  asked = [];
  off = false;
  scope =
    "https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly";
  server = youtube();
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const codes = join(root, "drive.json");
  await writeFile(codes, JSON.stringify({ id: "77-a.apps.googleusercontent.com", secret: "s" }));
  settings = {
    file: join(root, "youtube.json"),
    codes,
    pause: 1,
    now: Date.parse("2026-12-31T12:00:00Z"),
    google: {
      sign: `${at}/sign`,
      token: `${at}/token`,
      data: `${at}/data`,
      analytics: `${at}/analytics`,
      reporting: `${at}/reporting`,
    },
  };
});
afterEach(async () => {
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
  await rm(root, { recursive: true, force: true });
});

async function signIn() {
  let page = "";
  await youtubeSignIn({ ...settings, show: (url: string) => (page = url) });
  const { searchParams } = new URL(page);
  const back = `${searchParams.get("redirect_uri")}/?code=c&state=${searchParams.get("state")}`;
  return (await fetch(back)).text();
}

it("connects a channel, orders the thumbnail numbers and never tells the page a secret", async () => {
  expect(await youtubeStatus(settings)).toMatchObject({
    hasKey: true,
    project: "77",
    channels: [],
  });
  expect(await signIn()).toContain("Đã kết nối YouTube");
  expect(asked).toContain("POST /reporting/jobs");
  expect(JSON.parse(await readFile(settings.file, "utf8")).channels[0].job).toBe("j1");
  const status = await youtubeStatus(settings);
  expect(status.channels).toEqual([
    {
      id: "UC1",
      title: "Event Horizon Files",
      subscribers: 12,
      videos: 1,
      views: 700,
      viewsBefore: 0,
      hours: 10,
    },
  ]);
  expect(JSON.stringify(status)).not.toMatch(/refresh|secret/);
  await signIn();
  expect((await youtubeStatus(settings)).channels).toHaveLength(1);
  expect((await youtubeRemove({ id: "UC1" }, settings)).channels).toEqual([]);
});

it("says what is missing: a tick, or YouTube in the Google project", async () => {
  scope = "https://www.googleapis.com/auth/youtube.readonly";
  await signIn();
  expect((await youtubeStatus(settings)).problem).toMatch(/not ticked/);
  scope += " https://www.googleapis.com/auth/yt-analytics.readonly";
  off = true;
  await signIn();
  expect((await youtubeStatus(settings)).problem).toMatch(/step 1/);
  await expect(youtubeNumbers({}, settings)).rejects.toThrow(/No YouTube channel/);
});

it("tells how channels do, with the newest count of each day only", async () => {
  await signIn();
  const { channels } = await youtubeNumbers({}, settings);
  expect(channels[0]).toMatchObject({
    period: "2026-12-01 to 2026-12-28",
    total: { views: 700, subscribers: 8, hoursWatched: 10 },
    periodBefore: "nothing was watched",
    videosNow: [
      {
        id: VIDEO,
        seconds: 100,
        viewsNow: 900,
        thumbnail: { timesShown: 1000, clickedPercent: 5 },
      },
    ],
  });
  await expect(youtubeNumbers({ channel: "khác" }, settings)).rejects.toThrow(/Event Horizon/);
});

it("gives the page every day, also the empty ones", async () => {
  await signIn();
  const { daily } = await youtubePage({ channel: "UC1", days: "28" }, settings);
  expect(daily).toHaveLength(28);
  expect(daily[4]).toEqual({ day: "2026-12-05", views: 9 });
  expect(daily[27]).toEqual({ day: "2026-12-28", views: 0 });
  await expect(youtubePage({ channel: "UC2" }, settings)).rejects.toThrow(/connected/);
});

it("tells where people leave one video", async () => {
  await signIn();
  const told = await youtubeNumbers({ video: `https://youtu.be/${VIDEO}?si=x` }, settings);
  expect(told).toMatchObject({
    title: "Dyatlov",
    biggestLosses: [{ lostPercent: 40 }],
    cameFrom: [{ from: "YT_SEARCH", views: 400 }],
    againstOthers: 0.5,
  });
  await expect(youtubeNumbers({ video: "../x" }, settings)).rejects.toThrow(/address/);
});

it("reads a click rate given as a percentage or as a part of one", () => {
  const file = (rate: string) => `${HEAD}\n20261210,UC1,a,200,${rate}\n`;
  expect(addReach([file("0.1"), file("0.05")]).get("a")).toEqual({ shown: 400, clicks: 30 });
  expect(addReach([file("10"), file("0.5")]).get("a")).toEqual({ shown: 400, clicks: 21 });
});

it("names no loss where nobody leaves", () => {
  const rows = Array.from({ length: 100 }, (_, n) => ({
    elapsedVideoTimeRatio: (n + 1) / 100,
    audienceWatchRatio: 1,
  }));
  expect(whoStays(rows, 60).biggestLosses).toEqual([]);
});
