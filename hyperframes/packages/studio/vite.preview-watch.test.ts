import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { filmFile, isStudioWorkFile, previewChangeOwner } from "./vite.preview-watch";

it("leaves Studio's short-lived files alone, but not the film's", () => {
  const lock = "C:\\phim\\a\\.hyperframes\\video-state-lock";
  expect(isStudioWorkFile(lock)).toBe(true);
  expect(isStudioWorkFile(`${lock}\\owner.claim-1.released\\owner.pid`)).toBe(true);
  expect(isStudioWorkFile("/phim/a/.hyperframes/backup/index.html")).toBe(true);
  expect(isStudioWorkFile("/phim/a/.hyperframes")).toBe(false);
  expect(isStudioWorkFile("/phim/a/.hyperframes/studio-motion.json")).toBe(false);
  expect(isStudioWorkFile("C:\\phim\\a\\.waveform-cache\\v3_n01.json")).toBe(true);
  expect(isStudioWorkFile("/phim/a/.thumbnails")).toBe(true);
  expect(isStudioWorkFile("/phim/a/assets/l01.wav")).toBe(false);
});

it("names a film's own files, not Studio's or those of another folder", () => {
  const film = join(tmpdir(), "phim");
  expect(filmFile(film, join(film, "assets", "l01.wav"))).toBe("assets/l01.wav");
  expect(filmFile(film, join(film, ".thumbnails", "a.png"))).toBeNull();
  expect(filmFile(film, join(tmpdir(), "khac", "a.png"))).toBeNull();
});

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("Vite preview change ownership", () => {
  it("names the project that owns a path, and none for a path outside every project", () => {
    const root = mkdtempSync(join(tmpdir(), "hf-vite-watch-"));
    dirs.push(root);
    const a = join(root, "external");
    const b = join(root, "external-other");
    for (const path of [a, b]) mkdirSync(path);
    const projects = new Map([
      [a, "symlink-project"],
      [b, "other-project"],
    ]);
    expect(previewChangeOwner(projects, join(a, "index.html"))).toEqual({
      projectDir: a,
      projectId: "symlink-project",
    });
    expect(previewChangeOwner(projects, join(b, "docs", "report.json"))?.projectId).toBe(
      "other-project",
    );
    expect(previewChangeOwner(projects, join(root, "outside.html"))).toBeNull();
  });

  it("uses the nearest project when watched directories are nested", () => {
    const root = mkdtempSync(join(tmpdir(), "hf-vite-watch-"));
    dirs.push(root);
    const nested = join(root, "nested");
    mkdirSync(nested);
    expect(
      previewChangeOwner(
        new Map([
          [root, "root"],
          [nested, "nested"],
        ]),
        join(nested, "index.html"),
      )?.projectId,
    ).toBe("nested");
  });
});
