/**
 * The person's phone as a second screen of the app. The phone's page is served from this computer
 * through a tunnel: to the person's own server, or else to Cloudflare. Either only passes it on.
 * The open window does what the phone asks, so both always show the same chats and films.
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import {
  createServer,
  request as ask,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { listFilms } from "./vite.agent.films";
import { CHAT_ID, VIDEO, listChats, listVideos, sendVideo } from "./vite.agent.library";
import type { JobInfo } from "./vite.agent.job";
import { findCloudflared, startQuick } from "./vite.agent.quick";
import { createSignup } from "./vite.agent.signup";
import { startTunnel, type Bridge } from "./vite.agent.tunnel";

const PORT = 5196;
const CODE_LASTS = 5 * 60_000;
const PATIENCE_MS = 15_000;
const COOKIE = "__Host-youtube-create";
const COOKIE_DAYS = 90;
const MOST_BYTES = 64 * 1024;
const PAGE_DIR = resolve(__dirname, "dien-thoai");
const PAGE_FILES: Record<string, [string, string]> = {
  "/": ["page.html", "text/html; charset=utf-8"],
  "/page.js": ["page.js", "text/javascript; charset=utf-8"],
  "/page.css": ["page.css", "text/css; charset=utf-8"],
};

interface Device {
  id: string;
  name: string;
  hash: string;
  added: number;
}

/** An export under way, or one that just ended. */
export interface RemoteExport {
  id: string;
  film: string;
  progress: number;
  status: string;
}

/** What a phone may ask of the open window. */
export type PhoneWish =
  | { act: "say"; text: string }
  | { act: "stop" | "now" | "newChat" | "newIdea" }
  | { act: "film"; name: string }
  | { act: "newFilm"; title: string }
  | { act: "chat" | "idea"; id: string };

export interface RemoteStatus {
  on: boolean;
  /** Whether this computer has a way out: a server of the person's own, or cloudflared. */
  ready: boolean;
  /** The address is new at each start, so phones have to be paired again. */
  changing: boolean;
  /** When the paid address ends, if this computer has one. */
  until?: number;
  /** The phone's address answers from outside. */
  linked: boolean;
  error?: string;
  devices: { id: string; name: string; added: number; here: boolean }[];
}

const hashOf = (token: string) => createHash("sha256").update(token).digest("hex");
const cut = (value: unknown, most: number) =>
  String(value ?? "")
    .trim()
    .slice(0, most);

export function parsePhoneWish(body: string): PhoneWish | null {
  try {
    const wish = JSON.parse(body);
    const { act } = wish;
    if (act === "stop" || act === "now" || act === "newChat" || act === "newIdea") return { act };
    if (act === "say") {
      const text = cut(wish.text, 8000);
      return text ? { act, text } : null;
    }
    if (act === "film") return { act, name: cut(wish.name, 60) };
    if (act === "newFilm") {
      const title = cut(wish.title, 60);
      return title ? { act, title } : null;
    }
    if ((act === "chat" || act === "idea") && CHAT_ID.test(wish.id)) return { act, id: wish.id };
    return null;
  } catch {
    return null;
  }
}

const deviceName = (agent = "") =>
  /iPhone|iPad|Android/.exec(agent)?.[0] ?? (/Windows|Macintosh/.test(agent) ? "Máy tính" : "Khác");

async function bodyOf(req: IncomingMessage): Promise<string> {
  const parts: Buffer[] = [];
  let bytes = 0;
  for await (const part of req) {
    bytes += part.length;
    if (bytes > MOST_BYTES) throw new Error("Too long.");
    parts.push(part);
  }
  return Buffer.concat(parts).toString("utf8");
}

function json(res: ServerResponse, code: number, value: unknown): void {
  res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(value));
}

export function createRemote({
  folder = join(homedir(), ".studio-lam-phim"),
  port = PORT,
  tunnel: makeTunnel = startTunnel,
  quick: makeQuick = startQuick,
  find = findCloudflared,
  signup = createSignup(folder),
} = {}) {
  const file = join(folder, "dieu-khien.json");
  const nonce = randomUUID();
  let kept: { on: boolean; devices: Device[] } = { on: false, devices: [] };
  let bridge: Bridge | null = null;
  try {
    kept = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    // Never switched on, or damaged: off is the safe side.
  }
  try {
    bridge = JSON.parse(readFileSync(join(folder, "cau-noi.json"), "utf8"));
  } catch {
    // This computer has no server to go through.
  }

  let code: { hash: string; until: number } | null = null;
  let gate: Server | undefined;
  let tunnel: { stop: () => void } | undefined;
  let error: string | undefined;
  let checked = { at: 0, linked: false };
  /** The name phones open, without https://. A quick tunnel's is known only once it runs. */
  let address: string | null = null;
  /** The server to go through, unless what was paid for has ended. */
  const server = () => (bridge && (bridge.until ?? Infinity) > Date.now() ? bridge : null);
  let studioPort = 0;
  let window: { id: string; page: ServerResponse } | undefined;
  /** The window's last word on each thing it shows. */
  let shown: Record<string, unknown> = {};
  let job: JobInfo | null = null;
  const exports = new Map<string, RemoteExport>();
  const phones = new Map<ServerResponse, string>();
  const waiting = new Map<string, (answer: { error?: string }) => void>();

  const save = () => {
    mkdirSync(folder, { recursive: true });
    writeFileSync(`${file}.tmp`, JSON.stringify(kept), { mode: 0o600 });
    renameSync(`${file}.tmp`, file);
  };
  const tellPhones = (news: object) => {
    for (const page of phones.keys()) page.write(`data: ${JSON.stringify(news)}\n\n`);
  };
  const tellExports = () => tellPhones({ exports: [...exports.values()] });

  /** Follows an export from here: the window forgets it as soon as it opens another film. */
  function follow(id: string, film: string): void {
    if (exports.has(id)) return;
    const mine: RemoteExport = { id, film, progress: 0, status: "rendering" };
    exports.set(id, mine);
    while (exports.size > 5) exports.delete(exports.keys().next().value as string);
    const over = () => {
      if (mine.status === "rendering") mine.status = "unknown";
      tellExports();
    };
    const path = `/api/render/${encodeURIComponent(id)}/progress`;
    ask({ host: "127.0.0.1", port: studioPort, path }, (res) => {
      let buffer = "";
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => {
        const lines = (buffer + chunk).split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          const { progress, status } = JSON.parse(line.slice(5));
          const now = Math.floor(progress ?? 0);
          if (now === mine.progress && status === mine.status) continue;
          mine.progress = now;
          mine.status = String(status);
          tellExports();
        }
      });
      res.on("close", over);
    })
      .on("error", over)
      .end();
    tellExports();
  }

  /** `window` is there only while the app is open and unlocked. */
  async function askWindow(wish: PhoneWish): Promise<{ error?: string }> {
    if (!window) return { error: "App trên máy tính đang đóng hoặc đang khóa." };
    const id = randomUUID();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await new Promise((done) => {
        waiting.set(id, done);
        timer = setTimeout(() => done({ error: "App chưa trả lời, thử lại nhé." }), PATIENCE_MS);
        window?.page.write(`${JSON.stringify({ id, wish })}\n`);
      });
    } finally {
      clearTimeout(timer);
      waiting.delete(id);
    }
  }

  function pair(req: IncomingMessage, res: ServerResponse, given: unknown): void {
    const right = code && Date.now() < code.until && hashOf(String(given)) === code.hash;
    if (!right)
      return json(res, 403, { error: "Mã đã hết hạn. Tạo mã mới trên app rồi quét lại." });
    code = null;
    const token = randomBytes(32).toString("base64url");
    const name = deviceName(req.headers["user-agent"]);
    kept.devices.push({ id: randomUUID(), name, hash: hashOf(token), added: Date.now() });
    save();
    const age = COOKIE_DAYS * 86_400;
    res.setHeader(
      "Set-Cookie",
      `${COOKIE}=${token}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=Strict`,
    );
    json(res, 200, { ok: true });
  }

  function deviceOf(req: IncomingMessage): Device | undefined {
    const token = new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]{43})(?:;|$)`).exec(
      req.headers.cookie ?? "",
    )?.[1];
    if (!token) return undefined;
    const hash = hashOf(token);
    const device = kept.devices.find((one) => one.hash === hash);
    return device && Date.now() - device.added < COOKIE_DAYS * 86_400_000 ? device : undefined;
  }

  function live(res: ServerResponse, device: Device): void {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store" });
    phones.set(res, device.id);
    const all = { ...shown, app: Boolean(window), job, exports: [...exports.values()] };
    res.write(`data: ${JSON.stringify(all)}\n\n`);
    // Phone networks drop a line that stays silent.
    const beat = setInterval(() => res.write(": \n\n"), 20_000);
    res.on("close", () => {
      clearInterval(beat);
      phones.delete(res);
    });
  }

  /** One moment of a film, drawn by the same route that draws Studio's own previews. */
  async function frame(url: URL, res: ServerResponse): Promise<void> {
    const film = url.searchParams.get("film");
    const time = Number(url.searchParams.get("t"));
    if (!(await listFilms()).some(({ name }) => name === film) || !(time >= 0))
      return json(res, 404, { error: "not found" });
    const address = `/api/projects/${encodeURIComponent(film as string)}/thumbnail/index.html`;
    const from = `http://127.0.0.1:${studioPort}${address}?t=${time.toFixed(2)}&output=source`;
    const picture = await fetch(from, { signal: AbortSignal.timeout(60_000) });
    if (!picture.ok) return json(res, 502, { error: "Chưa chụp được khung này." });
    res.writeHead(200, { "Content-Type": "image/jpeg", "Cache-Control": "no-store" });
    res.end(Buffer.from(await picture.arrayBuffer()));
  }

  async function answer(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const home = address;
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Robots-Tag", "noindex");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; media-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    );
    // Another website must not reach this through the browser of this computer.
    if (!home || req.headers.host !== home) return json(res, 403, { error: "forbidden" });
    const url = new URL(req.url ?? "/", `https://${home}`);
    const path = url.pathname;
    if (req.method === "GET" && Object.hasOwn(PAGE_FILES, path)) {
      const [name, type] = PAGE_FILES[path];
      const bytes = await readFile(join(PAGE_DIR, name));
      res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-cache" }).end(bytes);
      return;
    }
    if (req.method === "GET" && path === "/ping") return json(res, 200, { nonce });
    if (req.method === "POST" && req.headers.origin !== `https://${home}`)
      return json(res, 403, { error: "forbidden" });
    if (req.method === "POST" && path === "/pair")
      return pair(req, res, JSON.parse(await bodyOf(req)).code);

    const device = deviceOf(req);
    if (!device) return json(res, 401, { error: "Điện thoại này chưa được ghép." });
    if (req.method === "POST" && path === "/do") {
      const wish = parsePhoneWish(await bodyOf(req));
      if (!wish) return json(res, 400, { error: "Không hiểu yêu cầu này." });
      if (wish.act === "film" && !(await listFilms()).some(({ name }) => name === wish.name))
        return json(res, 404, { error: "Không thấy phim này nữa." });
      const { error: failure } = await askWindow(wish);
      return failure ? json(res, 409, { error: failure }) : json(res, 200, { ok: true });
    }
    // Cloudflare holds back what a GET streams, and passes on at once what a POST does.
    if (req.method === "POST" && path === "/live") return live(res, device);
    if (req.method !== "GET") return json(res, 404, { error: "not found" });
    if (path === "/me") return json(res, 200, { ok: true });
    // A locked app shows its films to nobody, this phone included.
    if (!window) return json(res, 409, { error: "App trên máy tính đang đóng hoặc đang khóa." });
    if (path === "/lists") {
      const film = typeof shown.film === "string" ? shown.film : undefined;
      const [films, ideas, chats, videos] = await Promise.all([
        listFilms(),
        listChats("idea"),
        film ? listChats(film) : [],
        listVideos(),
      ]);
      return json(res, 200, { films, ideas, chats, videos: videos.slice(0, 40) });
    }
    if (path === "/frame") return frame(url, res);
    if (path.startsWith("/video/")) {
      const name = decodeURIComponent(path.slice("/video/".length));
      if (VIDEO.test(name)) return sendVideo(name, req, res);
    }
    json(res, 404, { error: "not found" });
  }

  /** A quick tunnel has a new address, or lost it. What phones held belonged to the old one. */
  function moved(to: string | null): void {
    address = to;
    code = null;
    checked = { at: 0, linked: false };
    for (const page of phones.keys()) page.end();
    if (!to || !kept.devices.length) return;
    kept.devices = [];
    save();
  }

  function open(): void {
    const way = server();
    const program = way ? null : find();
    if (gate || (!way && !program)) return;
    address = way?.address ?? null;
    error = undefined;
    const mine = createServer((req, res) => {
      answer(req, res).catch(() => {
        if (res.headersSent) res.destroy();
        else json(res, 500, { error: "Có trục trặc trên máy tính." });
      });
    });
    gate = mine;
    mine.maxConnections = 100;
    mine.on("error", (failure) => {
      error = failure.message;
      close();
    });
    mine.listen(port, "127.0.0.1", () => {
      if (gate !== mine) return;
      if (way) tunnel = makeTunnel(way, port, folder);
      else if (program) tunnel = makeQuick(program, port, folder, moved);
    });
  }

  function close(): void {
    tunnel?.stop();
    tunnel = undefined;
    for (const page of phones.keys()) page.end();
    gate?.close();
    gate?.closeAllConnections();
    gate = undefined;
    address = null;
    code = null;
    checked = { at: 0, linked: false };
  }

  /** Asks the phone's address from outside whether it is this app that answers. */
  async function check(): Promise<void> {
    if (!gate || !address || Date.now() - checked.at < 4000) return;
    checked.at = Date.now();
    const said = await fetch(`https://${address}/ping`, {
      signal: AbortSignal.timeout(5000),
    })
      .then((res) => res.json())
      .catch(() => null);
    checked.linked = said?.nonce === nonce;
  }

  function status(): RemoteStatus {
    const here = new Set(phones.values());
    const devices = kept.devices.map(({ id, name, added }) => ({
      id,
      name,
      added,
      here: here.has(id),
    }));
    return {
      on: kept.on,
      ready: Boolean(server() ?? find()),
      changing: !server(),
      until: server()?.until,
      linked: checked.linked,
      error,
      devices,
    };
  }

  /** The window's side. `action` follows /api/agent/remote/; undefined when it is not one of these. */
  async function act(action: string, data: Record<string, unknown>): Promise<unknown> {
    if (action === "state") {
      // cloudflared may have been installed after the switch was turned on.
      if (bridge && !server() && address === bridge.address) close();
      if (kept.on && !error) open();
      await check();
      return status();
    }
    if (action === "switch") {
      kept.on = data.on === true;
      save();
      if (kept.on) open();
      else close();
      return status();
    }
    if (action === "order") return { order: await signup.order() };
    if (action === "paid") {
      const bought = await signup.paid();
      if (!bought) return { paid: false };
      // A longer stay at the same address: phones that are in stay in.
      const same = gate && address === bought.address;
      bridge = bought;
      if (!same) {
        close();
        kept = { on: true, devices: [] };
        save();
        error = undefined;
        open();
      }
      return { paid: true };
    }
    if (action === "pair") {
      if (!gate || !address) throw new Error("Turn remote control on first.");
      const value = randomBytes(16).toString("base64url");
      code = { hash: hashOf(value), until: Date.now() + CODE_LASTS };
      // Behind the "#" it never leaves the phone's browser in an address, only in the pairing itself.
      return { link: `https://${address}/#${value}`, until: code.until };
    }
    if (action === "forget") {
      kept.devices = kept.devices.filter(({ id }) => id !== data.id);
      save();
      for (const [page, id] of phones) if (id === data.id) page.end();
      return status();
    }
    if (action === "news") {
      if (data.window !== window?.id) return {};
      const { exporting, ...news } = data.news as Record<string, unknown>;
      if (Array.isArray(exporting))
        for (const { id, film } of exporting) follow(String(id), String(film));
      shown = { ...shown, ...news };
      if (Object.keys(news).length) tellPhones(news);
      return {};
    }
    if (action === "done") {
      waiting.get(String(data.id))?.({ error: data.error ? String(data.error) : undefined });
      return {};
    }
    return undefined;
  }

  /** The window opened last is the one the phones see. */
  function listen(req: IncomingMessage, page: ServerResponse): void {
    studioPort = req.socket.localPort ?? 0;
    const id = randomUUID();
    window?.page.end(`${JSON.stringify({ replaced: true })}\n`);
    window = { id, page };
    shown = {};
    page.writeHead(200, { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" });
    page.write(`${JSON.stringify({ window: id })}\n`);
    tellPhones({ app: true });
    page.on("close", () => {
      if (window?.id !== id) return;
      window = undefined;
      shown = {};
      tellPhones({ app: false });
    });
  }

  if (kept.on) open();
  return {
    act,
    listen,
    close,
    /** What the assistant works on, whichever film the window shows. */
    working(now: JobInfo | null): void {
      job = now;
      tellPhones({ job });
    },
  };
}

export type Remote = ReturnType<typeof createRemote>;
