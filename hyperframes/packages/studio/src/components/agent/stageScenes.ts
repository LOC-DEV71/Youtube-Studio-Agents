/** What the assistant does to a film, turned into the little scenes WorkStage plays over Studio. */
export interface FilmFile {
  path: string;
  isNew: boolean;
}

export interface NewClip {
  key: string;
  label: string;
  start: number;
}

export type Scene =
  | { kind: "files"; files: FilmFile[] }
  | { kind: "clips"; clips: NewClip[] }
  | { kind: "edit" };

/**
 * Adds a scene. The first is on screen and is left alone; what waits behind it is gathered,
 * so the show never falls far behind the work.
 */
export function queueScene(waiting: Scene[], next: Scene): Scene[] {
  const at = waiting.findIndex(({ kind }, index) => index > 0 && kind === next.kind);
  if (at < 0) return [...waiting, next];
  const old = waiting[at];
  let joined: Scene = old;
  if (old.kind === "files" && next.kind === "files") {
    const again = new Set(next.files.map(({ path }) => path));
    const isNew = new Set(old.files.filter((file) => file.isNew).map(({ path }) => path));
    joined = {
      kind: "files",
      files: [
        ...old.files.filter(({ path }) => !again.has(path)),
        ...next.files.map((file) => ({ ...file, isNew: file.isNew || isNew.has(file.path) })),
      ],
    };
  } else if (old.kind === "clips" && next.kind === "clips") {
    joined = { kind: "clips", clips: [...old.clips, ...next.clips] };
  }
  return waiting.with(at, joined);
}

export type FileKind = "picture" | "video" | "sound" | "page" | "code" | "text";

export function fileKind(path: string): FileKind {
  if (/\.(png|jpe?g|webp|gif|svg|avif)$/i.test(path)) return "picture";
  if (/\.(mp4|webm|mov)$/i.test(path)) return "video";
  if (/\.(wav|mp3|m4a|ogg|flac)$/i.test(path)) return "sound";
  if (/\.html?$/i.test(path)) return "page";
  return /\.(css|m?js|json)$/i.test(path) ? "code" : "text";
}

const NOUNS: Record<FileKind, string> = {
  picture: "ảnh",
  video: "video",
  sound: "âm thanh",
  page: "cảnh",
  code: "file",
  text: "ghi chú",
};

const nameOf = (path: string) => path.split(/[\\/]/).pop() ?? path;

const at = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/** What is ready while the film itself is still empty. */
export function draftText(files: FilmFile[]): string {
  const count = (kind: FileKind) => files.filter(({ path }) => fileKind(path) === kind).length;
  const parts = [
    [count("picture"), "ảnh"],
    [count("video"), "video"],
    [count("sound"), "đoạn âm thanh"],
  ].flatMap(([many, noun]) => (many ? [`${many} ${noun}`] : []));
  return `Bản nháp, chưa dựng cảnh · đã có ${parts.join(", ")}`;
}

/** The line under a scene. */
export function sceneText(scene: Scene): string {
  if (scene.kind === "edit") return "Đang sửa cảnh phim";
  if (scene.kind === "clips") {
    const [first] = scene.clips;
    return scene.clips.length === 1
      ? `Đặt "${first.label}" vào giây ${at(first.start)}`
      : `Đặt ${scene.clips.length} phần vào phim, từ giây ${at(Math.min(...scene.clips.map(({ start }) => start)))}`;
  }
  const { files } = scene;
  const kinds = new Set(files.map(({ path }) => fileKind(path)));
  const noun = kinds.size === 1 ? NOUNS[fileKind(files[0].path)] : "file";
  const verb = files.some(({ isNew }) => isNew) ? "Thêm" : "Sửa";
  return files.length === 1
    ? `${verb} ${noun}: ${nameOf(files[0].path)}`
    : `${verb} ${files.length} ${noun}`;
}
