// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createRemote, parsePhoneWish, type Remote, type RemoteStatus } from "./vite.agent.remote";
import { quickArgs } from "./vite.agent.quick";
import { tunnelArgs } from "./vite.agent.tunnel";

const HOME = "phone.example";
const PORT = 5297;
const bridge = { address: HOME, host: "10.0.0.1", user: "bridge", key: "cau-noi" };
let folder: string;
let remote: Remote;
let studio: Server | undefined;
const tunnel = vi.fn(() => ({ stop: vi.fn() }));

interface Said {
  code: number;
  body: string;
  cookie?: string;
}
function call(path: string, body?: object, headers: Record<string, string> = {}): Promise<Said> {
  return new Promise((done, fail) => {
    const all = { host: HOME, ...(body ? { origin: `https://${HOME}` } : {}), ...headers };
    const options = { port: PORT, path, method: body ? "POST" : "GET", headers: all };
    const req = request(options, (res) => {
      let text = "";
      res.on("data", (part) => (text += part));
      res.on("end", () => {
        const cookie = res.headers["set-cookie"]?.[0].split(";")[0];
        done({ code: res.statusCode ?? 0, body: text, cookie });
      });
    });
    req.on("error", fail);
    req.end(body && JSON.stringify(body));
  });
}

async function pairPhone(): Promise<string> {
  const { link } = (await remote.act("pair", {})) as { link: string };
  const { cookie } = await call("/pair", { code: link.split("#")[1] });
  return cookie as string;
}

/** Stands in for the open window; gives what it is told, line by line. */
async function openWindow(): Promise<{ lines: { [key: string]: unknown }[]; close: () => void }> {
  studio = createServer((req, res) => remote.listen(req, res));
  await new Promise<void>((ready) => studio?.listen(0, "127.0.0.1", ready));
  const lines: { [key: string]: unknown }[] = [];
  const { port } = studio.address() as AddressInfo;
  const req = request({ port }, (res) => {
    res.on("data", (part) => {
      for (const line of String(part).split("\n").filter(Boolean)) lines.push(JSON.parse(line));
    });
    res.on("error", () => {});
  });
  req.on("error", () => {});
  req.end();
  await vi.waitFor(() => expect(lines).toHaveLength(1));
  return { lines, close: () => req.destroy() };
}

beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), "remote-"));
  writeFileSync(join(folder, "cau-noi.json"), JSON.stringify(bridge));
  tunnel.mockClear();
  remote = createRemote({ folder, port: PORT, tunnel });
});
afterEach(() => {
  remote.close();
  studio?.closeAllConnections();
  studio?.close();
  studio = undefined;
  rmSync(folder, { recursive: true, force: true });
});
const turnOn = async () => {
  await remote.act("switch", { on: true });
  await vi.waitFor(() => expect(tunnel).toHaveBeenCalledOnce());
};

it("lets nobody in until it is switched on, and closes again", async () => {
  await expect(call("/")).rejects.toThrow();
  await expect(remote.act("pair", {})).rejects.toThrow();
  await turnOn();
  expect((await call("/")).code).toBe(200);
  await remote.act("switch", { on: false });
  await expect(call("/")).rejects.toThrow();
});

it("pairs one phone with one code, and keeps no key that could be stolen from the file", async () => {
  await turnOn();
  const { link } = (await remote.act("pair", {})) as { link: string };
  const code = link.split("#")[1];
  expect((await call("/pair", { code: "wrong" })).code).toBe(403);
  const first = await call("/pair", { code });
  expect(first.code).toBe(200);
  expect((await call("/pair", { code })).code).toBe(403);
  expect((await call("/me", undefined, { cookie: first.cookie as string })).code).toBe(200);
  const token = first.cookie?.split("=")[1] as string;
  expect(readFileSync(join(folder, "dieu-khien.json"), "utf8")).not.toContain(token);
});

it("refuses strangers, other addresses and other websites", async () => {
  await turnOn();
  const cookie = await pairPhone();
  for (const path of ["/me", "/lists", "/frame?film=a&t=1", "/video/a.mp4"])
    expect((await call(path)).code).toBe(401);
  expect((await call("/do", { act: "stop" })).code).toBe(401);
  expect((await call("/me", undefined, { cookie, host: "127.0.0.1:5297" })).code).toBe(403);
  const elsewhere = { cookie, origin: "https://elsewhere.example" };
  expect((await call("/do", { act: "stop" }, elsewhere)).code).toBe(403);
  expect((await call("/live", {})).code).toBe(401);
  expect((await call("/live", {}, elsewhere)).code).toBe(403);
});

it("forgets a phone at once", async () => {
  await turnOn();
  const cookie = await pairPhone();
  const { devices } = (await remote.act("state", {})) as RemoteStatus;
  await remote.act("forget", { id: devices[0].id });
  expect((await call("/me", undefined, { cookie })).code).toBe(401);
});

it("hands a wish to the open window and brings its answer back", async () => {
  await turnOn();
  const cookie = await pairPhone();
  expect((await call("/lists", undefined, { cookie })).code).toBe(409);
  expect((await call("/do", { act: "stop" }, { cookie })).code).toBe(409);
  const { lines } = await openWindow();
  const asked = call("/do", { act: "say", text: " xong chưa " }, { cookie });
  await vi.waitFor(() => expect(lines).toHaveLength(2));
  expect(lines[1].wish).toEqual({ act: "say", text: "xong chưa" });
  await remote.act("done", { id: lines[1].id });
  expect((await asked).code).toBe(200);
  expect((await call("/lists", undefined, { cookie })).code).toBe(200);
});

it("shows only the newest window, and nothing once that is closed", async () => {
  await turnOn();
  const cookie = await pairPhone();
  const { lines, close } = await openWindow();
  let heard = "";
  const headers = { host: HOME, cookie, origin: `https://${HOME}` };
  const live = request({ port: PORT, method: "POST", path: "/live", headers }, (res) => {
    res.on("data", (part) => (heard += part));
    res.on("error", () => {});
  });
  live.on("error", () => {});
  live.end();
  await vi.waitFor(() => expect(heard).toContain('"app":true'));
  await remote.act("news", { window: "older", news: { film: "old-film" } });
  await remote.act("news", { window: lines[0].window, news: { film: "new-film" } });
  await vi.waitFor(() => expect(heard).toContain("new-film"));
  expect(heard).not.toContain("old-film");
  close();
  await vi.waitFor(() => expect(heard).toContain('"app":false'));
});

it("knows only its own few wishes", () => {
  expect(parsePhoneWish('{"act":"film","name":"dung-thua","extra":1}')).toEqual({
    act: "film",
    name: "dung-thua",
  });
  for (const bad of [
    '{"act":"delete"}',
    '{"act":"say","text":" "}',
    '{"act":"chat","id":"../x"}',
    "x",
  ])
    expect(parsePhoneWish(bad)).toBeNull();
});

it("forwards one port of this computer and nothing else", () => {
  const args = tunnelArgs(bridge, 5196, folder);
  expect(args).toContain("-N");
  expect(args.at(-2)).toBe("127.0.0.1:5196:127.0.0.1:5196");
  expect(args).toContain("StrictHostKeyChecking=yes");
});

it("goes over Cloudflare when there is no server, and forgets phones when the address changes", async () => {
  remote.close();
  rmSync(join(folder, "cau-noi.json"));
  let tell: (address: string | null) => void = () => {};
  const quick = vi.fn((_program, _port, _folder, say: typeof tell) => {
    tell = say;
    return { stop: vi.fn() };
  });
  let program: string | null = null;
  remote = createRemote({ folder, port: PORT, tunnel, quick, find: () => program });
  const state = async () => (await remote.act("state", {})) as RemoteStatus;
  await remote.act("switch", { on: true });
  expect(await state()).toMatchObject({ on: true, ready: false, linked: false });
  expect(quick).not.toHaveBeenCalled();

  // Installed while the app is open.
  program = "cloudflared";
  expect(await state()).toMatchObject({ ready: true, changing: true });
  await vi.waitFor(() => expect(quick).toHaveBeenCalledOnce());
  expect(tunnel).not.toHaveBeenCalled();
  await expect(remote.act("pair", {})).rejects.toThrow();
  expect((await call("/")).code).toBe(403);

  tell(HOME);
  const cookie = await pairPhone();
  expect((await call("/me", undefined, { cookie })).code).toBe(200);
  tell(null);
  expect((await call("/me", undefined, { cookie })).code).toBe(403);
  tell("other.example");
  expect((await call("/me", undefined, { cookie, host: "other.example" })).code).toBe(401);
  expect((await state()).devices).toEqual([]);
});

it("opens only the phone's door through Cloudflare", () => {
  expect(quickArgs(5196, "x.yml").slice(-2)).toEqual(["--url", "http://127.0.0.1:5196"]);
});

it("moves to a paid address when the money has come, and leaves it when its time is over", async () => {
  remote.close();
  rmSync(join(folder, "cau-noi.json"));
  const bought = { ...bridge, address: "mine.example", port: 20_001, until: Date.now() + 60_000 };
  const order = { qr: "QR", amount: 26_000, days: 30, until: Date.now() + 60_000 };
  let come = false;
  const signup = {
    shown: () => order,
    order: async () => order,
    paid: async () => (come ? bought : null),
  };
  remote = createRemote({ folder, port: PORT, tunnel, find: () => null, signup });
  const state = async () => (await remote.act("state", {})) as RemoteStatus;
  expect(await remote.act("order", {})).toEqual({ order });
  expect(await remote.act("paid", {})).toEqual({ paid: false });
  expect((await state()).ready).toBe(false);
  come = true;
  expect(await remote.act("paid", {})).toEqual({ paid: true });
  await vi.waitFor(() => expect(tunnel).toHaveBeenCalledWith(bought, PORT, folder));
  expect(await state()).toMatchObject({ on: true, ready: true, changing: false });
  expect((await call("/ping", undefined, { host: "mine.example" })).code).toBe(200);
  expect(tunnelArgs(bought, 5196, folder)).toContain("127.0.0.1:20001:127.0.0.1:5196");
  bought.until = Date.now() - 1;
  expect(await state()).toMatchObject({ ready: false, linked: false });
  await expect(call("/ping", undefined, { host: "mine.example" })).rejects.toThrow();
});
