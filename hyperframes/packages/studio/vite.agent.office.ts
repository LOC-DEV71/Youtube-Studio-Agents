/** What the person's secretary knows of the studio, and the work it can hand to the film assistants. */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { AgentEvent } from "./vite.agent.events";
import { filmFolder, listFilms } from "./vite.agent.films";
import type { Job } from "./vite.agent.job";
import { changeNote, listNotes } from "./vite.agent.notes";
import { changeReminder, listReminders } from "./vite.agent.reminders";
import { listChats, listVideos, readChat, type SavedMessage } from "./vite.agent.library";

const when = (time: number) =>
  new Date(time).toLocaleString("sv-SE", { dateStyle: "short", timeStyle: "short" });
const short = (text: string, most: number) =>
  text.length > most ? `${text.slice(0, most)}…` : text;

/** How the last talk about a film ended, which tells what was left undone. */
export function howItEnded(messages: SavedMessage[]): string {
  const last = messages.findLast(({ from }) => from !== "note");
  if (!last) return "nothing was asked yet";
  if (last.from === "error") return `UNFINISHED, it stopped: ${short(last.text, 200)}`;
  if (last.from === "you") return "UNFINISHED, the last request was never answered";
  if (last.from === "tool") return "UNFINISHED, cut off in the middle of a step";
  return "the assistant answered; read its last words for what is still open";
}

const lengthOf = async (folder: string) =>
  Number(
    /data-duration="([\d.]+)"/.exec(
      await readFile(join(folder, "index.html"), "utf8").catch(() => ""),
    )?.[1],
  ) || undefined;

async function overview(job: Job | undefined) {
  const [films, videos, ideas] = await Promise.all([listFilms(), listVideos(), listChats("idea")]);
  const working = job?.running() ? job.info : undefined;
  return {
    now: when(Date.now()),
    remindersDue: (await listReminders().catch(() => [])).filter(({ now }) => now),
    working: working && {
      assistant: working.provider,
      on: working.mode === "film" ? `film ${working.film}` : "the Ideas page",
      since: when(working.since),
    },
    films: await Promise.all(
      films.map(async ({ name, changed, onDrive }) => {
        const [chat] = await listChats(name);
        const messages = chat ? (await readChat(chat.id)).messages : [];
        const said = messages.findLast(({ from }) => from === "agent");
        const mine = videos.filter(({ film }) => film === name);
        const exported = mine[0];
        const busy = working?.mode === "film" && working.film === name;
        return {
          name,
          seconds: await lengthOf(filmFolder(name, "") ?? ""),
          changed: when(changed),
          lastTalk: chat && when(chat.updated),
          state: busy ? "being worked on right now" : howItEnded(messages),
          lastWords: said && short(said.text, 400),
          exported: exported
            ? `${exported.file}, ${when(exported.made)}${changed > exported.made ? "; the film was changed after that" : ""}`
            : "never",
          onDrive: onDrive || mine.some(({ drive }) => drive) || undefined,
        };
      }),
    ),
    ideasWithoutFilm: ideas
      .filter(({ film }) => !film)
      .slice(0, 12)
      .map(({ title, updated }) => ({ title, updated: when(updated) })),
  };
}

/** All notes in short, or one in full. */
async function notes(id: unknown) {
  const all = await listNotes();
  if (id === undefined)
    return { notes: all.map((one) => ({ ...one, text: short(one.text, 400) })) };
  const note = all.find((one) => one.id === id);
  if (!note) throw new Error("This note is no longer there.");
  return { note };
}

/** What Kaori keeps in mind over all chats, in a file Kaori writes. */
export async function remembered(folder: string): Promise<string> {
  const text = await readFile(join(folder, "tri-nho/ghi-nho.md"), "utf8").catch(() => "");
  return (
    text.trim() &&
    `What you noted down earlier (tri-nho/ghi-nho.md):\n${text.trim().slice(0, 6000)}\n`
  );
}

const WORDS = ["you", "agent", "error"];

/** Answers the secretary's own tools; what goes wrong is thrown. */
export async function office(
  wish: Record<string, unknown>,
  job: Job | undefined,
  tell: (event: AgentEvent) => boolean,
): Promise<object> {
  const { what, film, request } = wish;
  if (what === "overview") return overview(job);
  if (what === "reminders") return { now: when(Date.now()), reminders: await listReminders() };
  if (what === "remind") return { reminders: await changeReminder(wish) };
  if (what === "notes") return notes(wish.id);
  if (what === "note") return { id: (await changeNote(wish)).id, said: "Kept." };
  if (what === "stop") {
    if (!job?.running()) return { said: "Nothing was running." };
    job.stop();
    return { said: "Stopped. What was done so far stays." };
  }
  const known = typeof film === "string" && (await listFilms()).some(({ name }) => name === film);
  if (!known) throw new Error("There is no film of that name. studio_overview lists them.");
  const name = String(film);
  if (what === "folder") {
    // Its files must hold still while they are packed, deleted or fetched back.
    if (job?.running() && job.info.mode === "film" && job.info.film === name)
      throw new Error("An assistant is working on this film now. Wait until it is done.");
    return { project: filmFolder(name, "") };
  }
  if (what === "chat") {
    const [chat] = await listChats(name);
    if (!chat) return { messages: [] };
    const { messages } = await readChat(chat.id);
    return {
      state: howItEnded(messages),
      messages: messages
        .filter(({ from }) => WORDS.includes(from))
        .slice(-12)
        .map(({ from, text }) => ({ from, text: short(text, 1500) })),
    };
  }
  if (what === "order") {
    if (typeof request !== "string" || !request.trim()) throw new Error("Say what is to be done.");
    if (!tell({ type: "order", film: name, request: request.trim().slice(0, 8000) }))
      throw new Error("The app's window is closed, so nobody can take the order.");
    return {
      said: job?.running()
        ? "Noted. It begins by itself when the work under way is done."
        : "The film's assistant begins now, in the film's own chat.",
    };
  }
  throw new Error("Unknown tool");
}
