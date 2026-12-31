/** The films of this app: one folder each, listed on the Home page and opened in Studio by name. */
import { existsSync } from "node:fs";
import { copyFile, mkdir, readFile, readdir, stat, symlink, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { basename, join, resolve } from "node:path";
import { MARK } from "./vite.agent.drive.mjs";

const FILMS_DIR = resolve(__dirname, "../../../phim");
/** Studio opens a film through a link of its name in here. */
const LINKS_DIR = resolve(__dirname, "data/projects");
const TEMPLATE = resolve(__dirname, "../cli/src/templates/blank/index.html");
const FILM = /^[\p{L}\p{N}][\p{L}\p{N} _-]{0,59}$/u;

export interface Film {
  name: string;
  changed: number;
  /** Its pictures, clips and sounds are only on Google Drive now. */
  onDrive?: boolean;
}

export const folderName = (title: string): string =>
  title
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 40)
    .replace(/^-+|-+$/g, "");

/** The folder of the film a request names: the one Studio was started for, or one of the app's own. */
export function filmFolder(name: unknown, started: string, films = FILMS_DIR): string | null {
  if (name === undefined || name === basename(started)) return started;
  if (typeof name !== "string" || !FILM.test(name)) return null;
  const folder = join(films, name);
  return existsSync(join(folder, "index.html")) ? folder : null;
}

export async function listFilms(films = FILMS_DIR): Promise<Film[]> {
  const entries = await readdir(films, { withFileTypes: true }).catch(() => []);
  const found = await Promise.all(
    entries
      .filter((entry) => entry.isDirectory() && FILM.test(entry.name))
      .map(async ({ name }) => {
        const page = await stat(join(films, name, "index.html")).catch(() => null);
        if (!page) return null;
        const onDrive = await readFile(join(films, name, MARK), "utf8").then(
          (text) => JSON.parse(text).cleaned === true,
          () => false,
        );
        return { name, changed: page.mtimeMs, ...(onDrive && { onDrive }) };
      }),
  );
  return found.filter((film) => film !== null).sort((a, b) => b.changed - a.changed);
}

/** Studio names an export "<film>_<date>_<time>-<random>.mp4". */
export function filmOfVideo(file: string, films: Film[]): string | undefined {
  const name = /^(.+)_\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d/.exec(file)?.[1];
  return films.find((film) => film.name === name)?.name;
}

export async function openFilm(name: string, films = FILMS_DIR, links = LINKS_DIR): Promise<Film> {
  const film = (await listFilms(films)).find((candidate) => candidate.name === name);
  if (!film) throw new Error("This film was not found.");
  await mkdir(links, { recursive: true });
  const link = join(links, name);
  // A junction, unlike a symbolic link, needs no administrator rights on Windows.
  if (!existsSync(link)) await symlink(join(films, name), link, "junction");
  return film;
}

/** A blank film that plays without the network: the template's web copy of GSAP becomes a local one. */
export async function createFilm(title: string, films = FILMS_DIR): Promise<string> {
  const base = folderName(title);
  if (!base) throw new Error("Give the film a name with letters or numbers.");
  let name = base;
  for (let n = 2; existsSync(join(films, name)); n++) name = `${base}-${n}`;
  const assets = join(films, name, "assets");
  await mkdir(assets, { recursive: true });
  const gsap = createRequire(import.meta.url).resolve("gsap/dist/gsap.min.js");
  await copyFile(gsap, join(assets, "gsap.min.js"));
  const page = (await readFile(TEMPLATE, "utf8")).replace(
    /https:\/\/cdn[^"]*gsap\.min\.js/,
    "assets/gsap.min.js",
  );
  await writeFile(join(films, name, "index.html"), page);
  return name;
}
