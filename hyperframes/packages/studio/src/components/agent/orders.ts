import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { JobInfo } from "../../../vite.agent.job";
import { agentJson, useAgentStore } from "./agentStore";
import { chatAbout, showFilmChat, useFilmChat, useIdeaChat } from "./chatStore";
import { openFilmName } from "./filmActions";

export interface Order {
  film: string;
  request: string;
}

interface Orders {
  waiting: Order[];
  /** After an error the person decides: going on by itself could cost for nothing. */
  paused: boolean;
}

/** Work the secretary handed on, one film after another. Kept over a reload, not over a restart. */
export const useOrders = create<Orders>()(
  persist((): Orders => ({ waiting: [], paused: false }), {
    name: "studio-orders",
    storage: createJSONStorage(() => sessionStorage),
  }),
);

const FROM_KAORI =
  "Passed on by Kaori, the person's secretary, on the person's word. The film may not be open in the app's window: work on its files, and use look_at_film to see it.";
const AGAIN = 5000;
let starting = false;

async function next(): Promise<void> {
  const { waiting, paused } = useOrders.getState();
  const [order] = waiting;
  if (!order || paused || starting) return;
  if (useFilmChat.getState().running || useIdeaChat.getState().running) return;
  // Turning Studio to another film would load the window anew under the person's hands.
  if (useAgentStore.getState().page === "studio" && order.film !== openFilmName()) return;
  starting = true;
  try {
    const { running } = await agentJson<{ job: JobInfo | null; running: boolean }>("job");
    if (running || !chatAbout(order.film)) return void setTimeout(() => void next(), AGAIN);
    await showFilmChat();
    useOrders.setState((state) => ({ waiting: state.waiting.slice(1) }));
    void useFilmChat.getState().ask(order.request, FROM_KAORI);
  } catch {
    setTimeout(() => void next(), AGAIN);
  } finally {
    starting = false;
  }
}

export function addOrder(order: Order): void {
  useOrders.setState(({ waiting }) => ({ waiting: [...waiting, order], paused: false }));
  void next();
}
export const dropOrder = (at: number) =>
  useOrders.setState(({ waiting }) => ({ waiting: waiting.filter((_, index) => index !== at) }));
export function goOn(): void {
  useOrders.setState({ paused: false });
  void next();
}

/** For as long as the app is open. */
export function runOrders(): () => void {
  const stops = [useFilmChat, useIdeaChat].map((chat) =>
    chat.subscribe((now, before) => {
      if (now.running || !before.running) return;
      const failed = now.messages.at(-1)?.from === "error";
      if (failed && useOrders.getState().waiting.length) useOrders.setState({ paused: true });
      void next();
    }),
  );
  stops.push(
    useAgentStore.subscribe(({ page }, before) => {
      if (page !== before.page) void next();
    }),
  );
  void next();
  return () => stops.forEach((stop) => stop());
}
