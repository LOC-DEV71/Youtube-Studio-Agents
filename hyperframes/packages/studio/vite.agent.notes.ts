/** The person's own notes: one file beside the reminders, written by the Notes page and by Kaori. */
import { randomUUID } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { replaceFile } from "./vite.agent.library";

const FILE = resolve(__dirname, "../../../tro-ly/ghi-chu.json");
const LONGEST = 100_000;

export interface Note {
  id: string;
  /** Its first line is its title. */
  text: string;
  pinned: boolean;
  changed: number;
}
export interface NotesAnswer {
  notes: Note[];
  /** The note that was written, which is a new one when the old was changed elsewhere. */
  id?: string;
}

async function read(file: string): Promise<Note[]> {
  const text = await readFile(file, "utf8").catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return "[]";
    throw error;
  });
  return JSON.parse(text);
}

const inOrder = (notes: Note[]) =>
  notes.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.changed - a.changed);

export const listNotes = async (file = FILE): Promise<Note[]> => inOrder(await read(file));

function textOf(wish: Record<string, unknown>): string {
  if (typeof wish.text !== "string") throw new Error("Say what to write.");
  if (wish.text.length > LONGEST) throw new Error("This note is too long. Start another one.");
  return wish.text;
}

function change(all: Note[], wish: Record<string, unknown>): NotesAnswer {
  const old = all.find(({ id }) => id === wish.id);
  const others = all.filter((one) => one !== old);
  const put = (note: Omit<Note, "changed">, among = others) => {
    // Never the same moment twice, as the page tells by it whether a note changed elsewhere.
    const changed = Math.max(Date.now(), (old?.changed ?? 0) + 1);
    return { id: note.id, notes: [...among, { ...note, changed }] };
  };
  if (wish.act === "save") {
    const text = textOf(wish);
    const fresh = { id: randomUUID(), text, pinned: wish.pinned === true };
    if (!old) return put(fresh);
    if (old.text === text) return { id: old.id, notes: all };
    // Someone else wrote in it meanwhile: both stay.
    if (wish.seen !== undefined && wish.seen !== old.changed) return put(fresh, all);
    return put({ ...old, text });
  }
  if (!old) throw new Error("This note is no longer there.");
  if (wish.act === "add") {
    const text = `${old.text.trimEnd()}\n${textOf(wish)}`;
    return put({ ...old, text: textOf({ text }) });
  }
  if (wish.act === "pin")
    return { id: old.id, notes: [...others, { ...old, pinned: !old.pinned }] };
  if (wish.act === "remove") return { notes: others };
  throw new Error("Unknown tool");
}

// One after another: the page and Kaori may both write.
let turn: Promise<unknown> = Promise.resolve();

/** Writes one ("save"), adds lines at its end ("add"), pins or unpins it ("pin"), or takes it out ("remove"). */
export function changeNote(wish: Record<string, unknown>, file = FILE): Promise<NotesAnswer> {
  const mine = turn.then(async () => {
    const answer = change(await read(file), wish);
    await mkdir(dirname(file), { recursive: true });
    await replaceFile(file, JSON.stringify(answer.notes, null, 2));
    return { ...answer, notes: inOrder(answer.notes) };
  });
  turn = mine.catch(() => {});
  return mine;
}
