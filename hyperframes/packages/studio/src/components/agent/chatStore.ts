import { create } from "zustand";
import type { AgentEvent, AgentProvider } from "../../../vite.agent.events";
import type { JobInfo } from "../../../vite.agent.job";
import type { ChatSummary, SavedChat, SavedMessage } from "../../../vite.agent.library";
import { chatFilm, useChatFilm } from "./chatFilm";
import { OPEN_IDEA, openFilm, openFilmName } from "./filmActions";
import { moveHands } from "./appHands";
import { NAMES } from "./agentNames";
import { isOut, standIn } from "./usageStore";
import { agentFetch, agentJson, messageOf, useAgentStore } from "./agentStore";

export type ChatMessage = SavedMessage;
/** An idea, the film, or the person's own assistant, which belongs to neither. */
export type ChatKind = JobInfo["mode"];

/** The answer under way: who works on it, since when, and when it last gave a sign of life. */
export interface Work {
  provider: AgentProvider;
  since: number;
  news: number;
  /** Letters written for the step that comes next. */
  chars: number;
}

/** Written while the assistant was busy; it goes out when that answer ends. */
export interface Waiting {
  request: string;
  context: string;
}

interface ChatState {
  id: string;
  messages: ChatMessage[];
  /** The film this idea became. */
  film?: string;
  /** Each program keeps its own memory of the chat, found again by this id. */
  sessions: Partial<Record<AgentProvider, string>>;
  heard: Partial<Record<AgentProvider, number>>;
  running: boolean;
  work: Work | null;
  /** The answer being written right now. */
  typing: string;
  saved: ChatSummary[];
  waiting: Waiting[];
  /** Asks now, or keeps the request for when the answer under way ends. */
  ask: (request: string, context: string) => Promise<void>;
  /** Sends what is waiting at once, ending the answer under way. */
  sendWaiting: () => void;
  dropWaiting: (at: number) => void;
  /** A file the assistant wrote in the folder this chat works in. */
  readNote: (file: string) => Promise<string>;
  stop: () => void;
  /** Goes on showing an answer that kept running while no page was open. */
  attach: (job: JobInfo) => Promise<void>;
  newChat: () => void;
  refresh: () => Promise<void>;
  load: (id: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

async function* eventsOf(response: Response): AsyncGenerator<AgentEvent> {
  const reader = response.body?.pipeThrough(new TextDecoderStream()).getReader();
  if (!reader) return;
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    const lines = (buffer + value).split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) if (line) yield JSON.parse(line) as AgentEvent;
  }
}

/** The assistant cannot open these places itself, so it says what to fetch there and the person does. */
function ownSourcesNote(ownSources: string): string {
  if (!ownSources.trim()) return "";
  return `\nThe person's own places for pictures and clips, which you cannot open yourself:\n${ownSources.trim().slice(0, 2000)}\nWhen one of them suits a shot better than what your tools find, name it and give the exact thing to fetch there: an English prompt for an AI generator, search words for a website. Then wait for the file.`;
}

/** The chat as text, to hand on to another program. */
function transcript(messages: ChatMessage[]): string {
  return messages
    .filter(({ from }) => from === "you" || from === "agent")
    .map(({ from, text }) => `${from === "you" ? "Person" : "Assistant"}: ${text}`)
    .join("\n");
}

/** What was said before, for a program that was not the one answering then. */
function earlier(messages: ChatMessage[], heard = 0): string {
  const said = transcript(messages.filter(({ id }) => id > heard));
  return said && `\nEarlier in this chat:\n${said.slice(-12_000)}`;
}

const TAKE_OVER = `
The assistant before you ran out of quota partway through this request. Look at what it already left in the folder, keep what is good, and finish the rest.`;

export const openIdeaId = () => sessionStorage.getItem(OPEN_IDEA);

const SAVE_EVERY = 5000;

/** Kept by chat, so loading the page again does not lose what was waiting. */
const waitingKey = (id: string) => `studio-waiting-${id}`;
function readWaiting(id: string): Waiting[] {
  try {
    return JSON.parse(localStorage.getItem(waitingKey(id)) ?? "[]");
  } catch {
    return [];
  }
}

/** One chat at a time on screen, saved on disk after every answer so it can be picked up later. */
function createChat(mode: ChatKind) {
  let current: AbortController | null = null;
  // One write after another, so an older state never lands on top of a newer one.
  let writing: Promise<unknown> = Promise.resolve();
  let written = 0;
  let hurry = false;
  /** The secretary's answers run beside those of the films. */
  const who = mode === "helper" ? "?who=helper" : "";
  const place = () => {
    const film = mode === "film" ? chatFilm() : openFilmName();
    return new URLSearchParams({ about: mode, ...(film ? { film } : {}) });
  };

  const keep = (id: string) => {
    if (mode === "idea") sessionStorage.setItem(OPEN_IDEA, id);
  };

  return create<ChatState>((set, get) => {
    const add = (from: ChatMessage["from"], text: string, detail?: string, by?: string) =>
      set(({ messages }) => ({
        messages: [...messages, { id: (messages.at(-1)?.id ?? 0) + 1, from, text, detail, by }],
      }));

    const setWaiting = (waiting: Waiting[]) => {
      const key = waitingKey(get().id);
      if (waiting.length) localStorage.setItem(key, JSON.stringify(waiting));
      else localStorage.removeItem(key);
      set({ waiting });
    };

    /** Everything that waited, as one request. */
    const askWaiting = async () => {
      const { waiting } = get();
      if (!waiting.length) return;
      setWaiting([]);
      const request = waiting.map((one) => one.request).join("\n\n");
      await get().ask(request, waiting.at(-1)?.context ?? "");
    };

    const alive = (chars: number) =>
      set(({ work }) => ({
        work: work && { ...work, news: Date.now(), chars: chars && work.chars + chars },
      }));

    const save = async () => {
      const { id, film, messages, sessions, heard } = get();
      const title = messages.find(({ from }) => from === "you")?.text ?? "";
      const chat: SavedChat = {
        id,
        about: mode,
        film,
        title,
        updated: 0,
        sessions,
        heard,
        messages,
      };
      const body = JSON.stringify(chat);
      const address = `chats?${place()}`;
      written = Date.now();
      const turn = writing.then(() => agentJson(address, { method: "POST", body }));
      writing = turn.catch(() => {});
      await turn;
      keep(id);
      await get().refresh();
    };

    const receive = (provider: AgentProvider, event: AgentEvent) => {
      if (event.type === "order") return void import("./orders").then((all) => all.addOrder(event));
      if (event.type === "app") {
        const answer = (body: object) =>
          agentJson("app-done", {
            method: "POST",
            body: JSON.stringify({ id: event.id, ...body }),
          });
        const film = chatFilm();
        // The window shows another film: what is seen or pressed there would be that one's.
        const hands =
          mode === "film" && film !== openFilmName()
            ? Promise.reject(
                new Error(
                  `The app has another film open, not "${film}". Work on this film's files and use look_at_film; for the app itself the person first presses "Mở phim".`,
                ),
              )
            : moveHands(event.wish);
        void hands
          .then((screen) => answer({ screen }))
          .catch((error) => answer({ error: messageOf(error) }))
          .catch(() => {}); // The server is gone, and the answer with it.
        return;
      }
      if (event.type === "pulse") {
        // One without letters only says that it is there: what was counted stays.
        return event.chars
          ? alive(event.chars)
          : set(({ work }) => ({ work: work && { ...work, news: Date.now() } }));
      }
      alive(0);
      if (event.type === "session") {
        set(({ sessions }) => ({ sessions: { ...sessions, [provider]: event.id } }));
        void save().catch(() => {}); // Saved again, with its error shown, when the answer ends.
      } else if (event.type === "typing") set(({ typing }) => ({ typing: typing + event.text }));
      else if (event.type === "text") {
        set({ typing: "" });
        add("agent", event.text);
      } else if (event.type === "tool") add("tool", event.name, event.detail, event.by);
      else if (!event.ok) add("error", event.error || "The assistant stopped with an error.");
      // Now and then on the way too: the app itself may be closed before the end.
      if (Date.now() - written > SAVE_EVERY) void save().catch(() => {});
    };

    /** One program answering one request. Running out of quota is told apart from other endings. */
    const runOnce = async (
      provider: AgentProvider,
      before: ChatMessage[],
      request: string,
      context: string,
      controller: AbortController,
      /** Already running: only listen to it. */
      job?: JobInfo,
    ): Promise<"ended" | "ran out"> => {
      const { model, sources, folder, ownSources, flow, chromeAccount, voice, team, ...others } =
        useAgentStore.getState();
      const { sessions, heard } = get();
      // A chat saved before "heard" was kept has only ever been told in full.
      const missed = sessions[provider]
        ? heard[provider] && earlier(before, heard[provider])
        : earlier(before);
      let ranOut = false;
      set(({ work }) => {
        const now = Date.now();
        return { work: { provider, since: job?.since ?? work?.since ?? now, news: now, chars: 0 } };
      });
      try {
        const { signal } = controller;
        const asked = {
          mode,
          film: mode === "film" ? chatFilm() : openFilmName(),
          provider,
          prompt: `${context}${ownSourcesNote(ownSources)}${missed || ""}\n\nRequest: ${request}`,
          sessionId: sessions[provider],
          model: model[provider] || undefined,
          models: model,
          team,
          sources,
          flow,
          chromeAccount,
          soundAccount: (others.freesound && others.soundAccount) || undefined,
          folder: folder || undefined,
          voice,
          myVoices: others.myVoices,
          chat: { id: get().id, after: get().messages.at(-1)?.id ?? 0 },
        };
        const response = job
          ? await agentFetch(`job/follow${who}`, { signal })
          : await agentFetch("run", { method: "POST", body: JSON.stringify(asked), signal });
        for await (const event of eventsOf(response)) {
          if (event.type === "done" && event.ranOut) ranOut = true;
          // Its message is shown only when nobody can go on.
          else receive(provider, event);
        }
      } catch (error) {
        if (get().typing) add("agent", get().typing);
        // The browser says "network error" when the server went away in the middle.
        const lost = error instanceof TypeError ? "The app was cut off." : messageOf(error);
        add("error", controller.signal.aborted ? "Stopped." : lost);
      }
      set(({ messages, heard }) => ({
        typing: "",
        heard: { ...heard, [provider]: messages.at(-1)?.id ?? 0 },
      }));
      return ranOut ? "ran out" : "ended";
    };

    /** One assistant after another, until one ends without running out of quota. */
    const drive = async (
      first: AgentProvider | undefined,
      tried: AgentProvider[],
      messages: ChatMessage[],
      request: string,
      context: string,
      controller: AbortController,
      job?: JobInfo,
    ) => {
      let provider = first;
      let takingOver = false;
      while (provider) {
        const now: AgentProvider = provider;
        tried.push(now);
        provider = undefined;
        const outcome = await runOnce(
          now,
          // On taking over, the request and what was done for it are part of what came before.
          takingOver ? get().messages : messages,
          request,
          takingOver ? context + TAKE_OVER : context,
          controller,
          takingOver ? undefined : job,
        );
        if (outcome !== "ran out") break;
        const other = standIn(tried);
        if (!other) {
          add("error", `${NAMES[now]} hết hạn mức, chưa có trợ lý nào làm tiếp được.`);
          break;
        }
        add("note", `${NAMES[now]} hết hạn mức giữa chừng, ${NAMES[other]} làm tiếp.`);
        takingOver = true;
        provider = other;
      }
      // After a stop or an error the person decides: going on by itself could cost for nothing.
      const goOn = hurry || get().messages.at(-1)?.from !== "error";
      hurry = false;
      await save().catch((error) => add("error", messageOf(error)));
      set({ running: false, work: null });
      if (goOn) await askWaiting();
    };

    return {
      id: crypto.randomUUID(),
      messages: [],
      sessions: {},
      heard: {},
      running: false,
      work: null,
      typing: "",
      saved: [],
      waiting: [],
      sendWaiting: () => {
        if (!get().running) return void askWaiting();
        hurry = true;
        // Not cut off here: its end is heard only once the server is free for the next request.
        void agentJson(`job/stop${who}`, { method: "POST" }).catch(() => {});
      },
      dropWaiting: (at) => setWaiting(get().waiting.filter((_, index) => index !== at)),
      ask: async (request, context) => {
        if (get().running) return setWaiting([...get().waiting, { request, context }]);
        const chosen = useAgentStore.getState().provider;
        const controller = new AbortController();
        current = controller;
        set({ running: true });
        const { messages } = get();
        add("you", request);
        await save().catch(() => {}); // So a page opened later finds the chat; told at the end.

        const tried: AgentProvider[] = [];
        let provider: AgentProvider | undefined = chosen;
        if (isOut(chosen)) {
          const other = standIn([chosen]);
          if (other) {
            tried.push(chosen);
            provider = other;
            add("note", `${NAMES[chosen]} sắp hết hạn mức, ${NAMES[other]} làm thay.`);
          }
        }
        await drive(provider, tried, messages, request, context, controller);
      },
      readNote: async (file) => {
        const address = `notes/${encodeURIComponent(file)}?${place()}`;
        return (await agentJson<{ text: string }>(address)).text;
      },
      stop: () => {
        void agentJson(`job/stop${who}`, { method: "POST" }).catch(() => {});
        current?.abort();
      },
      attach: async (job) => {
        if (get().running || !job.chat) return;
        const controller = new AbortController();
        current = controller;
        set({ running: true });
        const { id, after } = job.chat;
        const chat = await agentJson<SavedChat>(`chats/${id}`).catch(() => null);
        if (!chat) return set({ running: false });
        // What the answer brought so far is told again from its start.
        const messages = chat.messages.filter((message) => message.id <= after);
        const { film, sessions, heard = {} } = chat;
        set({ id, film, sessions, heard, messages, waiting: readWaiting(id) });
        keep(id);
        const request = messages.findLast(({ from }) => from === "you")?.text ?? "";
        await drive(job.provider, [], messages, request, "", controller, job);
      },
      newChat: () => {
        if (get().running) return;
        if (mode === "idea") sessionStorage.removeItem(OPEN_IDEA);
        set({
          id: crypto.randomUUID(),
          film: undefined,
          messages: [],
          sessions: {},
          heard: {},
          waiting: [],
        });
      },
      refresh: async () => {
        const about = place().toString();
        const saved = await agentJson<ChatSummary[]>(`chats?${about}`);
        // Another film's chat may have been chosen meanwhile.
        if (about === place().toString()) set({ saved });
      },
      load: async (id) => {
        if (get().running) return;
        const about = place().toString();
        const { film, messages, sessions, heard = {} } = await agentJson<SavedChat>(`chats/${id}`);
        if (get().running || about !== place().toString()) return;
        set({ id, film, messages, sessions, heard, waiting: readWaiting(id) });
        keep(id);
      },
      remove: async (id) => {
        if (get().running && get().id === id) return;
        await agentJson(`chats/${id}`, { method: "DELETE" });
        localStorage.removeItem(waitingKey(id));
        if (get().id === id) get().newChat();
        await get().refresh();
      },
    };
  });
}

export type ChatStore = ReturnType<typeof createChat>;
export const useIdeaChat = createChat("idea");
export const useFilmChat = createChat("film");
export const useHelperChat = createChat("helper");
const CHATS = { idea: useIdeaChat, film: useFilmChat, helper: useHelperChat };
/** An answer that kept running while the page was closed is shown again, in its own chat. */
export async function resumeWork(mode: ChatKind): Promise<void> {
  const { job } = await agentJson<{ job: JobInfo | null }>(
    mode === "helper" ? "job?who=helper" : "job",
  );
  if (job?.mode !== mode || (mode === "film" && job.film !== chatFilm())) return;
  // Until the end of the answer, which nobody here has to wait for.
  void CHATS[mode].getState().attach(job);
}

/**
 * Turns the film chat to a film without opening it, which would load the whole window anew.
 * False while it is busy with another one.
 */
export function chatAbout(film: string | undefined): boolean {
  if (film === chatFilm()) return true;
  const { running, newChat } = useFilmChat.getState();
  if (running) return false;
  useChatFilm.setState({ other: film === openFilmName() ? undefined : film });
  newChat();
  useFilmChat.setState({ saved: [] });
  return true;
}

/** The last chat of its film, wherever it is shown first: in Studio or on the Ideas page. */
export async function showFilmChat(): Promise<void> {
  await resumeWork("film").catch(() => {});
  const { refresh, load } = useFilmChat.getState();
  await refresh();
  const { saved, messages } = useFilmChat.getState();
  if (saved[0] && !messages.length) await load(saved[0].id);
}

/** The person's own assistant goes on where it was left. */
export async function showHelperChat(): Promise<void> {
  await resumeWork("helper").catch(() => {});
  const { refresh, load } = useHelperChat.getState();
  await refresh();
  const { saved, messages } = useHelperChat.getState();
  if (saved[0] && !messages.length) await load(saved[0].id);
}

/** An idea that became a film has one chat with it: that film's. The film itself opens only when asked for. */
export async function openIdea(id: string): Promise<void> {
  await useIdeaChat.getState().load(id);
  const { film } = useIdeaChat.getState();
  // Busy with another film: that answer goes on by itself, and this window turns to the chosen one.
  if (film && !chatAbout(film)) await openFilm(film, "ideas");
}

/** What the Ideas page shows first: the idea left open there, else the one the open film came from. */
export async function showIdea(): Promise<void> {
  const { refresh, load } = useIdeaChat.getState();
  await refresh();
  const { messages, saved } = useIdeaChat.getState();
  if (messages.length) return;
  const open = openFilmName();
  const here = saved.filter(({ film }) => !film || film === open);
  const left = openIdeaId();
  const idea =
    saved.find(({ id }) => id === left) ?? here.find(({ film }) => film && film === open);
  if (idea) await load(idea.id);
}

// Studio always shows its own film's chat.
useAgentStore.subscribe(({ page }) => {
  if (page !== "studio" || chatFilm() === openFilmName()) return;
  if (chatAbout(openFilmName())) return void showFilmChat().catch(() => {});
  // Still answering for the other film; that goes on while this page starts anew.
  window.dispatchEvent(new Event("studio-open-film"));
  window.location.reload();
});

// Closing the window by accident is asked about first. The work itself would go on.
let leaving = false;
if (typeof window !== "undefined") {
  // The app reloads itself to open another film; that is no accident.
  window.addEventListener("studio-open-film", () => void (leaving = true));
  window.addEventListener("beforeunload", (event) => {
    const running = Object.values(CHATS).some((chat) => chat.getState().running);
    if (running && !leaving) event.preventDefault();
  });
}

/** The server answers one request at a time for films and ideas, so either being busy holds up the other. */
export const useAssistantBusy = () => {
  const idea = useIdeaChat((state) => state.running);
  const film = useFilmChat((state) => state.running);
  return idea || film;
};
/** The secretary has a place of its own there. */
export const useChatBusy = (chat: ChatStore) => {
  const others = useAssistantBusy();
  const helper = useHelperChat((state) => state.running);
  return chat === useHelperChat ? helper : others;
};
