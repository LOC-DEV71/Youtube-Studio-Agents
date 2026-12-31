/** Who of the assistants is at work, on what, and where on screen that is: the pointers follow this. */
import type { AgentProvider } from "./agentStore";
import type { ChatMessage, Work } from "./chatStore";
import { NAMES } from "./agentNames";

export type Place = "preview" | "assets" | "code" | "timeline";

const PLACES: Record<string, Place> = {
  check_film: "preview",
  look_at_film: "preview",
  film_map: "timeline",
  make_narration: "timeline",
  Read: "code",
  Edit: "code",
  Write: "code",
  Bash: "code",
  PowerShell: "code",
  Command: "code",
  Grep: "code",
  Glob: "code",
};

/** Searching, painting, fetching and the shelf all end in the film's material. */
export const placeOf = (step: string | undefined): Place =>
  step === undefined ? "preview" : (PLACES[step] ?? "assets");

export interface Member {
  provider: AgentProvider;
  /** The step it took last; none while it thinks. */
  step?: ChatMessage;
}

/** A helper leaves the stage when nothing was heard from it for this long. */
const GONE_MS = 90_000;

/**
 * The one that leads, then each helper heard from lately.
 * heard: when each message arrived, by its id.
 */
export function crewOf(
  work: Work,
  messages: ChatMessage[],
  heard: ReadonlyMap<number, number>,
  now: number,
): Member[] {
  const start = messages.findLastIndex(({ from }) => from === "you");
  const steps = messages.slice(start + 1).filter(({ from }) => from === "tool");
  const providerOf = (name: string | undefined) =>
    (Object.keys(NAMES) as AgentProvider[]).find((provider) => NAMES[provider] === name);
  const helpers = new Map<AgentProvider, ChatMessage>();
  for (const step of steps) {
    const called = step.text === "Called in to help" ? step.detail : step.by;
    const provider = providerOf(called);
    if (!provider || provider === work.provider) continue;
    if (now - (heard.get(step.id) ?? 0) < GONE_MS) helpers.set(provider, step);
    else helpers.delete(provider);
  }
  const own = steps.findLast(({ by, text }) => !by && text !== "Called in to help");
  return [
    { provider: work.provider, step: work.chars > 0 ? undefined : own },
    ...[...helpers].map(([provider, step]) => ({ provider, step })),
  ];
}

/** Always the same for the same numbers, so a pointer strolls without jumping. */
export const drift = (seed: number): number => {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
