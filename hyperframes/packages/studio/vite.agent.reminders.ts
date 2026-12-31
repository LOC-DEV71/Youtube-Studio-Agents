/** What the person wants to be reminded of, such as a subscription that renews: one file beside Kaori's notes. */
import { randomUUID } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { replaceFile } from "./vite.agent.library";

// The Windows app reads this file too (StudioApp.cs), so it can remind while its window is closed.
const FILE = resolve(__dirname, "../../../tro-ly/nhac.json");
const REPEATS = ["none", "week", "month", "year"] as const;
export type Repeat = (typeof REPEATS)[number];

export interface Reminder {
  id: string;
  title: string;
  note: string;
  /** Days are written 2026-12-31. */
  due: string;
  /** The day the count began: a renewal on the 31st returns to the 31st after a short month. */
  first: string;
  repeat: Repeat;
  /** So many days ahead it begins to remind. */
  before: number;
}
export interface ShownReminder extends Reminder {
  daysLeft: number;
  /** Time to say so. */
  now: boolean;
}

const DAY = 86_400_000;
const today = () => new Date().toLocaleDateString("sv-SE");
const at = (day: string) => Date.parse(`${day}T00:00:00Z`);
const isDay = (day: unknown): day is string =>
  typeof day === "string" &&
  /^\d{4}-\d\d-\d\d$/.test(day) &&
  !Number.isNaN(at(day)) &&
  new Date(at(day)).toISOString().startsWith(day);

/** The first time after a day that something which began on `first` comes round again. */
export function nextDue(first: string, repeat: Exclude<Repeat, "none">, after: string): string {
  if (repeat === "week") {
    const weeks = Math.max(1, Math.floor((at(after) - at(first)) / (7 * DAY)) + 1);
    return new Date(at(first) + weeks * 7 * DAY).toISOString().slice(0, 10);
  }
  const [year, month, day] = first.split("-").map(Number);
  for (let step = 1; ; step++) {
    const months = month - 1 + step * (repeat === "year" ? 12 : 1);
    const last = new Date(Date.UTC(year, months + 1, 0)).getUTCDate();
    const next = new Date(Date.UTC(year, months, Math.min(day, last))).toISOString().slice(0, 10);
    if (next > after) return next;
  }
}

async function read(file: string): Promise<Reminder[]> {
  const text = await readFile(file, "utf8").catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return "[]";
    throw error;
  });
  return JSON.parse(text);
}

export async function listReminders(file = FILE, day = today()): Promise<ShownReminder[]> {
  return (await read(file))
    .map((one) => {
      const daysLeft = Math.round((at(one.due) - at(day)) / DAY);
      return { ...one, daysLeft, now: daysLeft <= one.before };
    })
    .sort((a, b) => a.daysLeft - b.daysLeft);
}

function change(all: Reminder[], wish: Record<string, unknown>, day: string): Reminder[] {
  const old = all.find(({ id }) => id === wish.id);
  if (wish.id !== undefined && !old) throw new Error("This reminder is no longer there.");
  const others = all.filter((one) => one !== old);
  if (wish.act === "save") {
    const { title = old?.title, note = old?.note ?? "", due = old?.due } = wish;
    const { repeat = old?.repeat ?? "none", before = old?.before ?? 3 } = wish;
    if (typeof title !== "string" || !title.trim()) throw new Error("Say what to remind of.");
    if (!isDay(due)) throw new Error("Choose the day.");
    const known = REPEATS.find((one) => one === repeat);
    if (!known) throw new Error("Repeat is none, week, month or year.");
    if (typeof before !== "number" || !Number.isInteger(before) || before < 0 || before > 60)
      throw new Error("Remind at most 60 days ahead.");
    const saved: Reminder = {
      id: old?.id ?? randomUUID(),
      title: title.trim().slice(0, 120),
      note: String(note).trim().slice(0, 500),
      due,
      first: due === old?.due ? old.first : due,
      repeat: known,
      before,
    };
    return [...others, saved];
  }
  if (!old) throw new Error("Say which reminder, by its id.");
  if (wish.act === "remove" || (wish.act === "done" && old.repeat === "none")) return others;
  if (wish.act !== "done" || old.repeat === "none") throw new Error("Unknown tool");
  const yesterday = new Date(at(day) - DAY).toISOString().slice(0, 10);
  const after = old.due > yesterday ? old.due : yesterday;
  return [...others, { ...old, due: nextDue(old.first, old.repeat, after) }];
}

// One after another: the page and Kaori may both write.
let turn: Promise<unknown> = Promise.resolve();

/** Adds or changes one ("save"), ticks it off ("done": one that repeats moves on), or takes it out ("remove"). */
export function changeReminder(
  wish: Record<string, unknown>,
  file = FILE,
  day = today(),
): Promise<ShownReminder[]> {
  const mine = turn.then(async () => {
    const all = change(await read(file), wish, day);
    await mkdir(dirname(file), { recursive: true });
    await replaceFile(file, JSON.stringify(all, null, 2));
    return listReminders(file, day);
  });
  turn = mine.catch(() => {});
  return mine;
}
