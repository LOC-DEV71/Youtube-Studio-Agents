import { create } from "zustand";
import { agentJson } from "./agentStore";

interface LockState {
  enabled: boolean;
  face: boolean;
  /** Where the code goes, partly hidden. */
  recovery: string | null;
  unlocked: boolean;
}

export const useLock = create<{ state: LockState | null; error: string | null }>(() => ({
  state: null,
  error: null,
}));

export const lockAct = <T = { ok: boolean }>(action: string, data: object = {}) =>
  agentJson<T>(`lock/${action}`, { method: "POST", body: JSON.stringify(data) });

export async function refreshLock(): Promise<void> {
  useLock.setState({ state: await lockAct<LockState>("state") });
}
