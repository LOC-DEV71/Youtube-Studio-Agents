/** What was made for one film and is good enough for the next: pictures and 3D parts, shared by all films. */
import { copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const SHELF = resolve(dirname(fileURLToPath(import.meta.url)), "../../../kho-do");
const KIT = resolve(SHELF, "../tien-ich/claude/skills/stick-3d");
const PICTURE = /\.(png|jpe?g|webp|svg)$/i;
const PART = /\.js$/i;
const SOUND = /\.(wav|mp3|ogg|flac|m4a)$/i;
const MAX_BYTES = 20 * 1024 * 1024;

const slug = (name) =>
  String(name)
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);

async function listOf(shelf) {
  try {
    return JSON.parse(await readFile(join(shelf, "danh-sach.json"), "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

/** Pictures and sounds live in assets, 3D parts in lib; nothing else of a film may be shared. */
function placeOf(project, file) {
  const from = resolve(project, String(file));
  const inside = (folder) => from.startsWith(join(project, folder) + sep);
  const asset = PICTURE.test(from) || SOUND.test(from);
  if ((inside("assets") && asset) || (inside("lib") && PART.test(from))) return from;
  throw new Error("Give a picture or sound in assets, or a 3D part (.js) in lib.");
}

export async function shelfFind({ words = "" } = {}, { shelf = SHELF } = {}) {
  const wanted = String(words).toLowerCase().split(/\s+/).filter(Boolean);
  const score = ({ name, about }) => {
    const text = `${name} ${about}`.toLowerCase();
    return wanted.filter((word) => text.includes(word)).length;
  };
  const all = (await listOf(shelf)).map((item) => ({ ...item, score: score(item) }));
  const found = wanted.length ? all.filter((item) => item.score > 0) : all;
  return {
    total: all.length,
    items: found
      .sort((a, b) => b.score - a.score)
      .slice(0, 30)
      .map(({ score: _, ...item }) => item),
  };
}

// One after another: two saves at once would each write a list without the other's thing.
let turn = Promise.resolve();
export function shelfKeep(thing, settings) {
  const mine = turn.then(() => keep(thing, settings));
  turn = mine.catch(() => {});
  return mine;
}

async function keep({ file, name, about }, { project, shelf = SHELF }) {
  const from = placeOf(project, file);
  if ((await stat(from)).size > MAX_BYTES) throw new Error("Too large for the shelf.");
  const id = slug(name || basename(from, extname(from)));
  if (!id || !String(about ?? "").trim()) throw new Error("Give it a name and say what it is.");
  await mkdir(shelf, { recursive: true });
  const list = await listOf(shelf);
  if (list.some((item) => item.name === id)) {
    throw new Error("That name is taken on the shelf: choose another, or use the one there.");
  }
  const kept = `${id}${extname(from).toLowerCase()}`;
  await copyFile(from, join(shelf, kept));
  list.push({ name: id, file: kept, about: String(about).trim().slice(0, 500) });
  await writeFile(join(shelf, "danh-sach.json"), `${JSON.stringify(list, null, 2)}\n`);
  return { kept: id, total: list.length };
}

export async function shelfTake({ name }, { project, shelf = SHELF }) {
  const item = (await listOf(shelf)).find((one) => one.name === slug(name));
  if (!item) throw new Error("Nothing on the shelf has that name.");
  const folder = PART.test(item.file) ? "lib" : "assets";
  await mkdir(join(project, folder), { recursive: true });
  const to = join(project, folder, item.file);
  if (await stat(to).catch(() => null)) {
    return { already: `${folder}/${item.file}`, about: item.about };
  }
  await copyFile(join(shelf, item.file), to);
  return { saved: `${folder}/${item.file}`, about: item.about };
}

/** The 3D stage of the stick-3d skill, for this film. */
export async function use3dKit(_args, { project }) {
  await mkdir(join(project, "lib"), { recursive: true });
  const files = ["three.min.js", "stage3d.js"];
  for (const file of files) await copyFile(join(KIT, "lib", file), join(project, "lib", file));
  return { saved: files.map((file) => `lib/${file}`), example: join(KIT, "examples/index.html") };
}

const NAME = { type: "string", description: "Short English name, such as wooden-ship" };
export const SHELF_TOOLS = [
  {
    name: "use_3d_kit",
    description:
      "Puts the light 3D stage (three.min.js and stage3d.js) into this film's lib, and says where the example is. Read the lam-phim stick-3d skill for how to use it.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "shelf_find",
    description:
      "Things earlier films left for reuse: backgrounds, cut-outs, characters, 3D parts, sound effects. Look here before making anything. Without words it lists all.",
    inputSchema: {
      type: "object",
      properties: { words: { type: "string", description: "English words, such as ship boat" } },
    },
  },
  {
    name: "shelf_take",
    description: "Copies a thing from the shelf into this film, and says how it is used.",
    inputSchema: { type: "object", properties: { name: NAME }, required: ["name"] },
  },
  {
    name: "shelf_keep",
    description:
      "Puts a finished thing of this film on the shelf for later films: a picture or sound effect in assets, or a 3D part (.js) in lib. Not narration.",
    inputSchema: {
      type: "object",
      properties: {
        file: { type: "string" },
        name: NAME,
        about: {
          type: "string",
          description: "English: what it is, its look and colours, pixel size or how it is called",
        },
      },
      required: ["file", "name", "about"],
    },
  },
];
