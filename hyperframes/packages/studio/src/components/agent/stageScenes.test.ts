import { expect, it } from "vitest";
import { draftText, fileKind, queueScene, sceneText, type Scene } from "./stageScenes";

const files = (...paths: string[]): Scene => ({
  kind: "files",
  files: paths.map((path) => ({ path, isNew: true })),
});

it("gathers what waits instead of falling behind", () => {
  let waiting: Scene[] = [];
  waiting = queueScene(waiting, files("assets/a.wav"));
  waiting = queueScene(waiting, { kind: "edit" });
  waiting = queueScene(waiting, files("assets/b.wav"));
  waiting = queueScene(waiting, { kind: "edit" });
  waiting = queueScene(waiting, files("assets/c.wav"));
  expect(waiting).toEqual([
    files("assets/a.wav"),
    { kind: "edit" },
    files("assets/b.wav", "assets/c.wav"),
  ]);
});

it("keeps a new file new when it is written again", () => {
  const again: Scene = { kind: "files", files: [{ path: "assets/a.png", isNew: false }] };
  const playing: Scene = { kind: "edit" };
  expect(queueScene([playing, files("assets/a.png")], again)).toEqual([
    playing,
    files("assets/a.png"),
  ]);
});

it("says in plain words what was done", () => {
  expect(sceneText(files("assets/l01.wav"))).toBe("Thêm âm thanh: l01.wav");
  expect(sceneText(files("assets/a.png", "assets/b.png"))).toBe("Thêm 2 ảnh");
  expect(sceneText(files("assets/a.png", "assets/b.mp4"))).toBe("Thêm 2 file");
  expect(sceneText({ kind: "clips", clips: [{ key: "a", label: "Ugg", start: 72.4 }] })).toBe(
    'Đặt "Ugg" vào giây 1:12',
  );
  expect(fileKind("compositions/scene-3.html")).toBe("page");
  expect(sceneText(files("assets/gsap.min.js"))).toBe("Thêm file: gsap.min.js");
});

it("says what is ready before there is a film", () => {
  const ready = ["assets/a.png", "assets/b.png", "assets/n01.wav", "notes.md"];
  expect(draftText(ready.map((path) => ({ path, isNew: true })))).toBe(
    "Bản nháp, chưa dựng cảnh · đã có 2 ảnh, 1 đoạn âm thanh",
  );
});
