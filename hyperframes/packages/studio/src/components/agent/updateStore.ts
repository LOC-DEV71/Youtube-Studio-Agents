import { create } from "zustand";
import type { UpdateState } from "../../../vite.agent.updates";
import { agentJson } from "./agentStore";

const LOOK_EVERY = 10 * 60_000;

const LATER = "updates-later";
const mark = (state: UpdateState | null) =>
  `${state?.latest} ${new Date().toLocaleDateString("sv-SE")}`;

interface Updates {
  state: UpdateState | null;
  /** The version put off, and the day it was. */
  later: string | null;
}
export const useUpdates = create<Updates>(() => ({
  state: null,
  later: localStorage.getItem(LATER),
}));

/** Not asked again about this version today. */
export function updateLater() {
  const later = mark(useUpdates.getState().state);
  localStorage.setItem(LATER, later);
  useUpdates.setState({ later });
}
export const isPutOff = ({ state, later }: Updates) => later === mark(state);

export const loadUpdates = async () =>
  useUpdates.setState({ state: await agentJson<UpdateState>("updates") });

export const changeUpdates = async (wish: { act: "look" | "get" }) =>
  useUpdates.setState({
    state: await agentJson<UpdateState>("updates", { method: "POST", body: JSON.stringify(wish) }),
  });

export const isNewer = (state: UpdateState | null) =>
  Boolean(state?.current && state.latest && state.latest !== state.current);

export function watchUpdates() {
  const look = () => void loadUpdates().catch(() => {}); // The settings show what is wrong.
  look();
  const timer = setInterval(look, LOOK_EVERY);
  return () => clearInterval(timer);
}
