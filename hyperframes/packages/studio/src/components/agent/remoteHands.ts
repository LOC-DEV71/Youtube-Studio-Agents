import { create } from "zustand";
import type { PhoneWish, RemoteStatus } from "../../../vite.agent.remote";
import { toVietnamese } from "../../i18n/dictionary";
import { usePlayerStore } from "../../player";
import { agentFetch, agentJson, messageOf, useAgentStore } from "./agentStore";
import { openIdea, useFilmChat, useIdeaChat, type ChatMessage } from "./chatStore";
import { chatFilm } from "./chatFilm";
import { describe, describeFilm } from "./describe";
import { OPEN_IDEA, makeFilm, openFilm, openFilmName } from "./filmActions";
import { isChosen, styleNote } from "./filmStyles";

export const remoteAct = <T = RemoteStatus>(action: string, data: object = {}) =>
  agentJson<T>(`remote/${action}`, { method: "POST", body: JSON.stringify(data) });

export const useRemote = create<{ status: RemoteStatus | null }>(() => ({ status: null }));
export async function refreshRemote(): Promise<void> {
  useRemote.setState({ status: await remoteAct("state") });
}

/** Exports started in this window, told once each: the server follows them from there. */
export const useExporting = create<{ exporting: { id: string; film: string }[] }>(() => ({
  exporting: [],
}));

/** Which of the two chats the phone chose, over a reload; null follows this window's page. */
const CHOSEN = "studio-phone-chat";
type Place = "idea" | "film";
const choose = (place: Place) => sessionStorage.setItem(CHOSEN, place);

/** Studio starts on an empty page that is not one of the films. */
let films: string[] = [];
const film = () => {
  const open = chatFilm();
  return open && films.includes(open) ? open : undefined;
};

function place(): Place {
  if (!film()) return "idea";
  if (useIdeaChat.getState().running) return "idea";
  if (useFilmChat.getState().running) return "film";
  const chosen = sessionStorage.getItem(CHOSEN);
  if (chosen === "idea" || chosen === "film") return chosen;
  const joined = useIdeaChat.getState().film === film();
  return useAgentStore.getState().page === "ideas" && !joined ? "idea" : "film";
}
const chatHere = () => (place() === "film" ? useFilmChat : useIdeaChat);

const FROM_PHONE =
  "Sent from the person's phone: they see your words and steps there, not this app's window. Answer briefly and say in words what changed.";
const BUSY = "Trợ lý đang làm dở, chờ xong hoặc bấm Dừng đã nhé.";

const later = (work: () => Promise<unknown>) => setTimeout(() => void work().catch(() => {}), 200);

/** What is left undone is thrown, and shown on the phone. */
export async function carryOut(wish: PhoneWish): Promise<void> {
  const here = place();
  const chat = chatHere().getState();
  const idle = () => {
    if (chat.running) throw new Error(BUSY);
  };
  switch (wish.act) {
    case "say": {
      const other = (here === "film" ? useIdeaChat : useFilmChat).getState();
      if (other.running) throw new Error(BUSY);
      const { filmStyle } = useAgentStore.getState();
      const fresh = here === "film" && !chat.messages.length && !chat.saved.length;
      const style = fresh && isChosen(filmStyle) ? styleNote(filmStyle) : "";
      const context = `${here === "film" ? describeFilm() : describe()}\n${FROM_PHONE}${style}`;
      // Not waited for: the answer may take an hour, and the phone watches it arrive.
      void chat.ask(wish.text, context);
      return;
    }
    case "stop":
      return chat.stop();
    case "now":
      return chat.sendWaiting();
    case "newChat":
      idle();
      return chat.newChat();
    case "newIdea":
      if (useIdeaChat.getState().running) throw new Error(BUSY);
      useIdeaChat.getState().newChat();
      return choose("idea");
    case "chat":
      idle();
      choose("film");
      return useFilmChat.getState().load(wish.id);
    case "idea": {
      if (useIdeaChat.getState().running) throw new Error(BUSY);
      const { saved, refresh } = useIdeaChat.getState();
      if (!saved.some(({ id }) => id === wish.id)) await refresh();
      const idea = useIdeaChat.getState().saved.find(({ id }) => id === wish.id);
      choose(idea?.film ? "film" : "idea");
      // Opening its film loads the window anew, so the phone gets its answer first.
      if (idea?.film && idea.film !== openFilmName()) {
        const name = idea.film;
        sessionStorage.setItem(OPEN_IDEA, wish.id);
        return void later(() => openFilm(name, "ideas"));
      }
      return openIdea(wish.id);
    }
    case "film":
      choose("film");
      if (wish.name === chatFilm()) return;
      return void later(() => openFilm(wish.name));
    case "newFilm":
      choose("film");
      return void later(() => makeFilm(wish.title, undefined, useAgentStore.getState().voice));
  }
}

const MOST_MESSAGES = 80;
const MOST_LETTERS = 6000;
const forPhone = (messages: ChatMessage[]) =>
  messages.slice(-MOST_MESSAGES).map(({ id, from, text, detail, by }) => ({
    id,
    from,
    // The names of steps and errors are the app's own words; everything else is somebody's.
    text:
      ((from === "tool" || from === "error") && toVietnamese(text)) || text.slice(0, MOST_LETTERS),
    detail: from === "tool" ? detail?.slice(0, 200) : undefined,
    by,
  }));

function shown(): Record<string, unknown> {
  const { messages, running, work, typing, waiting, id } = chatHere().getState();
  return {
    place: place(),
    film: film() ?? null,
    chat: id,
    running,
    // Its last sign of life comes twice a second and would keep the phone's radio awake.
    work: work && { provider: work.provider, since: work.since },
    typing: typing.slice(-MOST_LETTERS),
    waiting: waiting.map(({ request }) => request),
    seconds: film() ? Math.round(usePlayerStore.getState().duration) : 0,
    exporting: useExporting.getState().exporting,
    messages,
  };
}

const EVERY_MS = 400;

/** Keeps the phones told what this window shows. */
function reporter(window: string) {
  let last: Record<string, unknown> = {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  let sending = false;
  let stopped = false;
  const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

  const report = async () => {
    timer = undefined;
    const now = shown();
    const changed = Object.entries(now).filter(([key, value]) =>
      // Long, and a new list each time something is said: its identity tells enough.
      key === "messages" ? value !== last[key] : !(key in last) || !same(value, last[key]),
    );
    if (!changed.length) return;
    sending = true;
    const news = Object.fromEntries(changed);
    if (news.messages) news.messages = forPhone(news.messages as ChatMessage[]);
    // Unsent news is sent again with the next change.
    await remoteAct("news", { window, news }).then(
      () => (last = now),
      () => {},
    );
    sending = false;
    soon();
  };
  const soon = () => {
    if (!stopped && !sending && timer === undefined)
      timer = setTimeout(() => void report(), EVERY_MS);
  };
  const stores = [useIdeaChat, useFilmChat, useAgentStore, useExporting];
  const leave = stores.map((store) => store.subscribe(soon));
  let seconds = 0;
  leave.push(
    usePlayerStore.subscribe(({ duration }) => {
      if (duration !== seconds) soon();
      seconds = duration;
    }),
  );
  soon();
  return {
    soon,
    stop() {
      stopped = true;
      clearTimeout(timer);
      for (const go of leave) go();
    },
  };
}

type Line = { window?: string; replaced?: boolean; id?: string; wish?: PhoneWish };

async function follow(signal: AbortSignal): Promise<"replaced" | "ended"> {
  films = (await agentJson<{ name: string }[]>("films")).map(({ name }) => name);
  const response = await agentFetch("remote/listen", { signal });
  const reader = response.body?.pipeThrough(new TextDecoderStream()).getReader();
  if (!reader) return "ended";
  let told: ReturnType<typeof reporter> | undefined;
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return "ended";
      const lines = (buffer + value).split("\n");
      buffer = lines.pop() ?? "";
      for (const text of lines.filter(Boolean)) {
        const { window, replaced, id, wish } = JSON.parse(text) as Line;
        if (replaced) return "replaced";
        if (window) told = reporter(window);
        if (!id || !wish) continue;
        const error = await carryOut(wish).then(() => undefined, messageOf);
        await remoteAct("done", { id, error }).catch(() => {});
        told?.soon();
      }
    }
  } finally {
    told?.stop();
  }
}

/** Does what the phones ask in this window, until the returned function is called. */
export function startRemoteHands(): () => void {
  const ended = new AbortController();
  const { signal } = ended;
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    while (!signal.aborted) {
      const how = await follow(signal).catch(() => "ended");
      if (how === "replaced") break;
      await new Promise((next) => setTimeout(next, 3000));
    }
    running = false;
  };
  void run();
  // Another window took over; the one the person comes back to takes it again.
  const again = () => void run();
  window.addEventListener("focus", again);
  return () => {
    window.removeEventListener("focus", again);
    ended.abort();
  };
}

/** The person went to another page here, so the phone follows again. */
let page = useAgentStore.getState().page;
useAgentStore.subscribe((state) => {
  if (state.page !== page) sessionStorage.removeItem(CHOSEN);
  page = state.page;
});
