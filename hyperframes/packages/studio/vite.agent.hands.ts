/** Carries what the assistant wants to do in the app to the open window, and the answer back. */
import { randomUUID } from "node:crypto";
import type { AppWish } from "./src/components/agent/appHands";
import type { AgentEvent } from "./vite.agent.events";

const PATIENCE_MS = 15_000;
const waiting = new Map<string, (answer: { screen?: string; error?: string }) => void>();

export function parseWish(body: string): AppWish | null {
  try {
    const { act, target, text } = JSON.parse(body);
    if (act !== "look" && act !== "press" && act !== "fill") return null;
    if (act !== "look" && target === undefined) return null;
    return {
      act,
      target: String(target ?? "").slice(0, 200),
      text: String(text ?? "").slice(0, 5000),
    };
  } catch {
    return null;
  }
}

/** `tell` answers whether a window was there to hear it. */
export async function askWindow(
  wish: AppWish,
  tell: (event: AgentEvent) => boolean,
  patience = PATIENCE_MS,
): Promise<{ screen?: string; error?: string }> {
  const id = randomUUID();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise((done) => {
      waiting.set(id, done);
      const late = "The window did not answer; it may be loading another page. Look again.";
      timer = setTimeout(() => done({ error: late }), patience);
      if (!tell({ type: "app", id, wish })) done({ error: "The app's window is closed now." });
    });
  } finally {
    clearTimeout(timer);
    waiting.delete(id);
  }
}

export function windowAnswered(body: string): void {
  const { id, screen, error } = JSON.parse(body);
  waiting.get(id)?.({ screen, error });
}
