// @vitest-environment node
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createLock } from "./vite.agent.lock.mjs";

let folder = "";
let mail: string[] = [];
const make = () =>
  createLock(folder, async (_to: unknown, _subject: string, text: string) => void mail.push(text));
const face = (value: number) => Array.from({ length: 128 }, () => value);

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "agent-lock-"));
  mail = [];
});
afterEach(() => rm(folder, { recursive: true, force: true }));

it("opens with the password only, and never keeps the password itself", async () => {
  const lock = make();
  expect(await lock.isOpen(undefined)).toBe(true);
  const { cookie } = await lock.act("password", { password: "bien-sau" }, "");
  expect(await lock.isOpen(cookie)).toBe(true);
  expect(await lock.isOpen("")).toBe(false);
  expect(await lock.isOpen(`studio-lock=${"0".repeat(64)}`)).toBe(false);
  await expect(lock.act("open", { password: "sai" }, "")).rejects.toThrow();
  const again = await lock.act("open", { password: "bien-sau" }, "");
  expect(await lock.isOpen(again.cookie)).toBe(true);
  expect(await readFile(join(folder, "lock.json"), "utf8")).not.toContain("bien-sau");
  await lock.act("close", {}, again.cookie);
  expect(await lock.isOpen(again.cookie)).toBe(false);
});

it("lets nobody change the lock from outside, and slows down guessing", async () => {
  const lock = make();
  await lock.act("password", { password: "dung" }, "");
  for (const action of ["password", "face", "recovery", "close"])
    await expect(lock.act(action, { password: "" }, "")).rejects.toThrow("locked");
  for (let i = 0; i < 5; i++)
    await expect(lock.act("open", { password: "sai" }, "")).rejects.toThrow("not right");
  await expect(lock.act("open", { password: "dung" }, "")).rejects.toThrow("Wait");
});

it("stays shut when its file is damaged", async () => {
  await writeFile(join(folder, "lock.json"), "{");
  await expect(make().isOpen("")).rejects.toThrow();
});

it("knows the saved face and no other", async () => {
  const lock = make();
  const { cookie } = await lock.act("password", { password: "dung" }, "");
  await lock.act("face", { faces: [face(0.1)] }, cookie);
  expect((await lock.act("open", { face: face(0.12) }, "")).ok).toBe(true);
  expect(await lock.act("open", { face: face(0.2) }, "")).toEqual({ ok: false });
  await expect(lock.act("open", { face: [0.1] }, "")).rejects.toThrow();
});

it("sets a new password with the mailed code, once", async () => {
  const lock = make();
  const { cookie } = await lock.act("password", { password: "quen" }, "");
  await expect(lock.act("forgot", {}, "")).rejects.toThrow();
  const recovery = { email: "a@example.com", appPassword: "abcd efgh ijkl mnop" };
  await lock.act("recovery", recovery, cookie);
  await lock.act("forgot", {}, "");
  const code = /\d{6}/.exec(mail[1])?.[0];
  await expect(lock.act("reset", { code: "x", password: "moi1" }, "")).rejects.toThrow();
  expect((await lock.act("reset", { code, password: "moi1" }, "")).ok).toBe(true);
  await expect(lock.act("reset", { code, password: "moi2" }, "")).rejects.toThrow();
  expect((await lock.act("open", { password: "moi1" }, "")).ok).toBe(true);
  expect(await lock.isOpen(cookie)).toBe(false);
  expect((await lock.act("state", {}, "")).recovery).not.toContain("abcd");
});
