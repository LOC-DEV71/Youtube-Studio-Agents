import { create } from "zustand";
import type { UpdateState } from "../../../vite.agent.updates";
import { agentJson } from "./agentStore";

const LOOK_EVERY = 10 * 60_000;

export const useUpdates = create<{ state: UpdateState | null }>(() => ({ state: null }));

export const loadUpdates = async () =>
  useUpdates.setState({ state: await agentJson<UpdateState>("updates") });

export const changeUpdates = async (wish: { act: "look" | "get" | "auto"; on?: boolean }) =>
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
