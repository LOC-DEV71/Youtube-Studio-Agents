import { create } from "zustand";
import type { Note, NotesAnswer } from "../../../vite.agent.notes";
import { agentJson, messageOf } from "./agentStore";

const PAUSE = 500;

interface Notes {
  all: Note[];
  chosen?: string;
  /** Written here and not yet kept by the app. */
  unsaved: Record<string, string>;
  trouble: string;
  /** Taken out last, to be brought back. */
  removed?: Note;
}
export const useNotes = create<Notes>(() => ({ all: [], unsaved: {}, trouble: "" }));
const { getState: now, setState: set } = useNotes;

const send = (wish: object) =>
  agentJson<NotesAnswer>("notes", { method: "POST", body: JSON.stringify(wish) });

let timer: ReturnType<typeof setTimeout> | undefined;
let turn: Promise<unknown> = Promise.resolve();
/** One wish after another, so each knows what the one before it left. */
function inTurn(work: () => Promise<void>): Promise<void> {
  const mine = turn.then(work).then(
    () => set({ trouble: "" }),
    (error) => set({ trouble: messageOf(error) }),
  );
  turn = mine;
  return mine;
}

async function saveAll() {
  for (const [id, text] of Object.entries(now().unsaved)) {
    const seen = now().all.find((one) => one.id === id)?.changed;
    const answer = await send({ act: "save", id, text, seen });
    set(({ unsaved: { [id]: latest, ...rest }, chosen }) => {
      const kept = answer.id ?? id;
      return {
        all: answer.notes,
        // Typed on while this was on its way: that is saved next.
        unsaved: latest === undefined || latest === text ? rest : { ...rest, [kept]: latest },
        chosen: chosen === id ? kept : chosen,
      };
    });
  }
}

export function saveNotes(): Promise<void> {
  clearTimeout(timer);
  return inTurn(saveAll);
}

export function writeNote(id: string, text: string) {
  set(({ unsaved }) => ({ unsaved: { ...unsaved, [id]: text } }));
  clearTimeout(timer);
  timer = setTimeout(() => void saveNotes(), PAUSE);
}

export const loadNotes = () =>
  inTurn(async () => {
    await saveAll();
    const all = await agentJson<Note[]>("notes");
    set(({ chosen }) => ({
      all,
      chosen: all.some(({ id }) => id === chosen) ? chosen : all[0]?.id,
    }));
  });

/** An empty note that is already there does as well as a new one. */
export const newNote = () =>
  inTurn(async () => {
    await saveAll();
    const empty = now().all.find(({ text }) => !text.trim());
    if (empty) return set({ chosen: empty.id });
    const { id, notes } = await send({ act: "save", text: "" });
    set({ all: notes, chosen: id });
  });

export const pinNote = (id: string) =>
  inTurn(async () => {
    await saveAll();
    set({ all: (await send({ act: "pin", id })).notes });
  });

export const removeNote = (id: string) =>
  inTurn(async () => {
    await saveAll();
    const removed = now().all.find((one) => one.id === id);
    const { notes } = await send({ act: "remove", id });
    set(({ chosen }) => ({
      all: notes,
      chosen: chosen === id ? notes[0]?.id : chosen,
      removed: removed?.text.trim() ? removed : undefined,
    }));
  });

export const bringBack = () =>
  inTurn(async () => {
    const { removed } = now();
    if (!removed) return;
    const { id, notes } = await send({ act: "save", text: removed.text, pinned: removed.pinned });
    set({ all: notes, chosen: id, removed: undefined });
  });
