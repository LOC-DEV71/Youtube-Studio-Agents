// @vitest-environment node
import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { createFilm, filmFolder, filmOfVideo, listFilms } from "./vite.agent.films";
import {
  byteRange,
  carryIdea,
  keepPicture,
  library,
  listChats,
  parseChat,
  readNote,
  replaceFile,
  saveChat,
} from "./vite.agent.library";

const ID = "01a2c7d0-c927-4711-8e49-28030f2ad6e5";
const chat = { id: ID, about: "idea", title: "Biển sâu", updated: 0, sessions: {}, messages: [] };

it("keeps a chat and lists it under its own page, past a damaged file", async () => {
  const folder = await mkdtemp(join(tmpdir(), "agent-chats-"));
  try {
    await saveChat({ ...chat, film: "bien-sau" }, folder);
    await writeFile(join(folder, "broken.json"), "{");
    expect(await listChats("idea", folder)).toMatchObject([
      { id: ID, title: "Biển sâu", film: "bien-sau" },
    ]);
    expect(await listChats("mau-thu", folder)).toEqual([]);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

it("refuses an id or a file name that could leave its folder", async () => {
  expect(parseChat(JSON.stringify({ ...chat, id: "../../x" }))).toBeNull();
  const call = (method: string, path: string) =>
    library(method, new URL(path, "http://x"), "C:/phim/a", async () => "");
  expect(await call("DELETE", "/api/agent/chats/..%2F..%2Fx")).toBeUndefined();
  expect(await call("POST", "/api/agent/reveal/..%2Fsecret.mp4")).toBeUndefined();
});

it("reads notes of its own folder only", async () => {
  const folder = await mkdtemp(join(tmpdir(), "agent-notes-"));
  try {
    await writeFile(join(folder, "nguon.md"), "# Nguồn");
    await writeFile(join(folder, "key.json"), "{}");
    expect(await readNote("nguon.md", folder)).toEqual({ text: "# Nguồn" });
    await expect(readNote("key.json", folder)).rejects.toThrow("not found");
    await mkdir(join(folder, "a"));
    await expect(readNote("../nguon.md", join(folder, "a"))).rejects.toThrow("not found");
    await expect(readNote(join(folder, "nguon.md"), join(folder, "a"))).rejects.toThrow();
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

it("carries an idea into a film with its notes, and keeps notes already there", async () => {
  const root = await mkdtemp(join(tmpdir(), "agent-carry-"));
  try {
    const [ideas, film] = [join(root, "y-tuong"), join(root, "mh370")];
    await mkdir(ideas);
    await mkdir(film);
    await writeFile(join(ideas, "kich-ban.md"), "script");
    await writeFile(join(ideas, "nguon.md"), "new");
    await writeFile(join(ideas, "khac.md"), "another idea");
    await writeFile(join(film, "nguon.md"), "edited");
    const text = "Kịch bản nằm ở `kich-ban.md`, nguồn ở nguon.md.";
    const messages = [{ id: 1, from: "agent" as const, text }];
    await saveChat({ ...chat, sessions: { claude: "x" }, messages }, join(ideas, "chat"));
    const { id } = await carryIdea(ID, film, ideas);
    const carried = JSON.parse(await readFile(join(ideas, "chat", `${id}.json`), "utf8"));
    expect(carried).toMatchObject({ about: "mh370", sessions: {} });
    expect(carried.messages).toHaveLength(2);
    expect(await readFile(join(film, "kich-ban.md"), "utf8")).toBe("script");
    expect(await readFile(join(film, "nguon.md"), "utf8")).toBe("edited");
    await expect(readFile(join(film, "khac.md"))).rejects.toThrow();
    expect((await listChats("idea", join(ideas, "chat")))[0].film).toBe("mh370");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it("knows which film a finished video came from, while that film exists", () => {
  const films = [{ name: "bien_sau", changed: 0 }];
  expect(filmOfVideo("bien_sau_2026-12-31_00-17-05-a1b2c3.mp4", films)).toBe("bien_sau");
  expect(filmOfVideo("da-xoa_2026-12-31_00-17-05-a1b2c3.mp4", films)).toBeUndefined();
  expect(filmOfVideo("la.mp4", films)).toBeUndefined();
});

it("reads the ranges a player asks for", () => {
  expect(byteRange("bytes=0-99", 1000)).toEqual([0, 99]);
  expect(byteRange("bytes=900-", 1000)).toEqual([900, 999]);
  expect(byteRange("bytes=-100", 1000)).toEqual([900, 999]);
  expect(byteRange("bytes=2000-", 1000)).toBeNull();
  expect(byteRange(undefined, 1000)).toBeNull();
});

it("makes a film that needs no network, never over another, and finds only films", async () => {
  const films = await mkdtemp(join(tmpdir(), "agent-films-"));
  try {
    expect(await createFilm("Bí ẩn Đáy Biển!", films)).toBe("bi-an-day-bien");
    expect(await createFilm("Bí ẩn đáy biển", films)).toBe("bi-an-day-bien-2");
    expect(await listFilms(films)).toHaveLength(2);
    const page = await readFile(join(films, "bi-an-day-bien", "index.html"), "utf8");
    expect(page).toContain('src="assets/gsap.min.js"');
    expect(page).not.toContain("https://");
    expect(filmFolder("bi-an-day-bien", "C:/x/a", films)).toBe(join(films, "bi-an-day-bien"));
    expect(filmFolder("..", "C:/x/a", films)).toBeNull();
    expect(filmFolder("khong-co", "C:/x/a", films)).toBeNull();
    expect(filmFolder("a", "C:/x/a", films)).toBe("C:/x/a");
    await expect(createFilm("???", films)).rejects.toThrow();
  } finally {
    await rm(films, { recursive: true, force: true });
  }
});

it("saves past a file held for a moment, and leaves nothing behind when it stays held", async () => {
  const folder = await mkdtemp(join(tmpdir(), "agent-held-"));
  const file = join(folder, "chat.json");
  const held = () => Promise.reject(Object.assign(new Error("held"), { code: "EPERM" }));
  try {
    let tries = 0;
    await replaceFile(file, "new", (from, to) => (++tries < 3 ? held() : rename(from, to)));
    expect(await readFile(file, "utf8")).toBe("new");
    await expect(replaceFile(file, "newer", held)).rejects.toThrow("held");
    expect(await readdir(folder)).toEqual(["chat.json"]);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

it("keeps a circled picture out of the film's own files, and nothing but a picture", async () => {
  const dir = await mkdtemp(join(tmpdir(), "khoanh-"));
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  const { path } = await keepPicture(dir, jpeg.toString("base64"));
  expect(path).toMatch(/^\.hyperframes\/khoanh\/khoanh-\d+\.jpg$/);
  expect(await readFile(join(dir, path))).toEqual(jpeg);
  await expect(keepPicture(dir, Buffer.from("<script>").toString("base64"))).rejects.toThrow();
  await rm(dir, { recursive: true, force: true });
});
