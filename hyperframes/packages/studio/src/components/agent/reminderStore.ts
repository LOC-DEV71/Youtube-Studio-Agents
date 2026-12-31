import { create } from "zustand";
import type { ShownReminder } from "../../../vite.agent.reminders";
import { agentJson } from "./agentStore";
import { useHelperChat } from "./chatStore";

const LOOK_EVERY = 10 * 60_000;
const LATER = "reminders-later";
const today = () => new Date().toLocaleDateString("sv-SE");

interface Reminders {
  all: ShownReminder[];
  /** The day on which "Để mai" was pressed. */
  later: string | null;
}
export const useReminders = create<Reminders>(() => ({
  all: [],
  later: localStorage.getItem(LATER),
}));

export const loadReminders = async () =>
  useReminders.setState({ all: await agentJson<ShownReminder[]>("reminders") });

export const changeReminder = async (wish: object) =>
  useReminders.setState({
    all: await agentJson<ShownReminder[]>("reminders", {
      method: "POST",
      body: JSON.stringify(wish),
    }),
  });

export function remindTomorrow() {
  localStorage.setItem(LATER, today());
  useReminders.setState({ later: today() });
}
export const putOff = (later: string | null) => later === today();

/** Looks now, from time to time, and after Kaori was at work, who may have added one. */
export function watchReminders() {
  const look = () => void loadReminders().catch(() => {}); // The page itself shows what is wrong.
  look();
  const timer = setInterval(look, LOOK_EVERY);
  window.addEventListener("focus", look);
  const stop = useHelperChat.subscribe((now, before) => {
    if (before.running && !now.running) look();
  });
  return () => {
    clearInterval(timer);
    window.removeEventListener("focus", look);
    stop();
  };
}
