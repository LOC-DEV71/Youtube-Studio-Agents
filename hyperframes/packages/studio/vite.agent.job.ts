import type { ServerResponse } from "node:http";
import type { AgentEvent, AgentProvider } from "./vite.agent.events";

/** Where an answer belongs, so that a page opened later can find its chat again. */
export interface JobInfo {
  mode: "idea" | "film" | "helper";
  film?: string;
  provider: AgentProvider;
  since: number;
  /** The chat it answers in, and the last message that was there before it. */
  chat?: { id: string; after: number };
}

/**
 * An answer under way. It belongs to the app, not to the page that asked: closing or reloading that
 * page leaves it running, and the next page to open is told everything it missed.
 */
export function createJob(info: JobInfo) {
  const stopped = new AbortController();
  const log: AgentEvent[] = [];
  const pages = new Set<ServerResponse>();
  let typing = "";
  let ended = false;
  let seen = false;
  const line = (event: AgentEvent) => `${JSON.stringify(event)}\n`;

  return {
    info,
    signal: stopped.signal,
    /** Someone still has to see it: it is running, or it ended while no page was open. */
    waiting: () => !seen,
    running: () => !ended,
    send(event: AgentEvent): void {
      if (event.type === "typing") typing += event.text;
      else if (event.type !== "pulse") {
        if (event.type === "text") typing = "";
        log.push(event);
      }
      for (const page of pages) page.write(line(event));
    },
    /** To the window opened last, once: a page that joins later must not do it again. */
    tell(event: AgentEvent): boolean {
      return [...pages].at(-1)?.write(line(event)) !== undefined;
    },
    follow(page: ServerResponse): void {
      page.writeHead(200, { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" });
      for (const event of log) page.write(line(event));
      if (typing) page.write(line({ type: "typing", text: typing }));
      if (ended) {
        seen = true;
        page.end();
        return;
      }
      pages.add(page);
      page.on("close", () => pages.delete(page));
    },
    end(): void {
      ended = true;
      if (pages.size > 0) seen = true;
      for (const page of pages) page.end();
      pages.clear();
    },
    stop(): void {
      seen = true;
      stopped.abort();
    },
  };
}

export type Job = ReturnType<typeof createJob>;
