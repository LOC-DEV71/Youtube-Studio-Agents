// @vitest-environment node
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { blobSha, createUpdates, safePath } from "./vite.agent.updates";

const OLD = "a".repeat(40);
const NEW = "b".repeat(40);
const CONTENT: Record<string, string> = {
  "hyperframes/packages/studio/a.ts": "new a",
  "chay.bat": "one\ntwo\n",
  "docs/page.js": "demo",
};
let root: string;
let compare: object;
const get = vi.fn(async (url: string) => {
  if (url.includes("/compare/")) return new Response(JSON.stringify(compare));
  return new Response(CONTENT[url.split(`${NEW}/`)[1]]);
}) as unknown as typeof fetch;
const changed = (filename: string, status = "modified") => ({
  filename,
  status,
  sha: blobSha(Buffer.from(CONTENT[filename] ?? "")),
});
const ahead = (files: object[]) => ({
  status: "ahead",
  ahead_by: 1,
  commits: [
    { sha: NEW, commit: { message: "feat: x\n\nmore", committer: { date: "2027-01-01" } } },
  ],
  files,
});
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "updates-"));
  writeFileSync(join(root, "phien-ban.txt"), `${OLD} 2026-12-31\n`);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));
const planOf = () => JSON.parse(readFileSync(join(root, "cap-nhat/ke-hoach.json"), "utf8"));

it("fetches only what changed and plans it for the next start", async () => {
  compare = ahead([
    ...Object.keys(CONTENT).map((name) => changed(name)),
    changed("hyperframes/packages/core/old.ts", "removed"),
  ]);
  const state = await createUpdates(root, get).change({ act: "look" });
  expect(state).toMatchObject({ ready: true, latest: NEW, changes: ["feat: x"], error: undefined });
  expect(planOf()).toMatchObject({
    to: NEW,
    remove: ["hyperframes/packages/core/old.ts"],
    install: false,
    build: true,
    app: false,
  });
  expect(readFileSync(join(root, "cap-nhat/moi/chay.bat"), "utf8")).toBe("one\r\ntwo\r\n");
  expect(existsSync(join(root, "cap-nhat/moi/docs"))).toBe(false);
  expect(createUpdates(root, get).state().ready).toBe(true);
});

it("plans nothing when a file is not what GitHub says it is", async () => {
  compare = ahead([{ ...changed("chay.bat"), sha: "0".repeat(40) }]);
  const state = await createUpdates(root, get).change({ act: "get" });
  expect(state.ready).toBe(false);
  expect(state.error).toBeTruthy();
  expect(existsSync(join(root, "cap-nhat/ke-hoach.json"))).toBe(false);
});

it("only tells when it is not to update by itself", async () => {
  compare = ahead([changed("chay.bat")]);
  const updates = createUpdates(root, get);
  await updates.change({ act: "auto", on: false });
  expect(await updates.change({ act: "look" })).toMatchObject({ latest: NEW, ready: false });
  expect((await updates.change({ act: "get" })).ready).toBe(true);
});

it("does not try again by itself what could not be put in place", async () => {
  compare = ahead([changed("chay.bat")]);
  await createUpdates(root, get).change({ act: "get" });
  rmSync(join(root, "cap-nhat/ke-hoach.json"));
  writeFileSync(join(root, "cap-nhat/loi.json"), JSON.stringify({ to: NEW, message: "x" }));
  expect((await createUpdates(root, get).change({ act: "look" })).ready).toBe(false);
});

it("stays away from a copy that is being developed, and from odd paths", async () => {
  writeFileSync(join(root, "phien-ban.txt"), "$Format:%H %cI$\n");
  vi.mocked(get).mockClear();
  expect((await createUpdates(root, get).change({ act: "get" })).current).toBeNull();
  expect(get).not.toHaveBeenCalled();
  for (const bad of ["../x", "a/../../x", "C:/x", "a\\b", "/x", "cap-nhat/ke-hoach.json"])
    expect(safePath(bad)).toBe(false);
});
