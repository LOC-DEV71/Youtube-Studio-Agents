// @vitest-environment node
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { changeNote, listNotes } from "./vite.agent.notes";

let root = "";
let file = "";
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "ghi-"));
  file = join(root, "tro-ly", "ghi-chu.json");
});
afterEach(() => rm(root, { recursive: true, force: true }));
const save = (text: string, more = {}) => changeNote({ act: "save", text, ...more }, file);

it("writes, adds to, pins and takes out a note", async () => {
  expect(await listNotes(file)).toEqual([]);
  const { id } = await save("Ý tưởng\nhải đăng");
  await changeNote({ act: "add", id, text: "tàu ma" }, file);
  const { id: second } = await save("Mua đồ");
  await changeNote({ act: "pin", id }, file);
  const notes = await listNotes(file);
  expect(notes.map((one) => one.id)).toEqual([id, second]);
  expect(notes[0]).toMatchObject({ text: "Ý tưởng\nhải đăng\ntàu ma", pinned: true });
  expect((await changeNote({ act: "remove", id }, file)).notes).toHaveLength(1);
  await expect(changeNote({ act: "add", id, text: "x" }, file)).rejects.toThrow("no longer");
});

it("keeps both texts when a note was changed elsewhere meanwhile", async () => {
  const { id, notes } = await save("a");
  await changeNote({ act: "add", id, text: "Kaori" }, file);
  const mine = await save("a của mình", { id, seen: notes[0].changed });
  expect(mine.id).not.toBe(id);
  expect(mine.notes.map(({ text }) => text).sort()).toEqual(["a\nKaori", "a của mình"]);
});

it("keeps two written at the same time and never writes over a file it cannot read", async () => {
  await Promise.all([save("a"), save("b")]);
  expect(await listNotes(file)).toHaveLength(2);
  await expect(save("x".repeat(100_001))).rejects.toThrow("too long");
  await writeFile(file, "{hỏng");
  await expect(save("c")).rejects.toThrow();
});
