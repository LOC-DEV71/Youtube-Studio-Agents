import { beforeEach, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({
  asked: [] as string[],
  films: [] as string[],
  end: [] as ((ok: boolean) => void)[],
}));
vi.mock("./usageStore", () => ({ isOut: () => false, standIn: () => undefined }));
vi.mock("./agentStore", () => ({
  messageOf: String,
  useAgentStore: {
    subscribe: () => {},
    getState: () => ({ provider: "claude", model: {}, sources: [], ownSources: "" }),
  },
  agentJson: async (path: string) => {
    if (path === "job/stop") server.end.shift()?.(false);
    return [];
  },
  agentFetch: async (_path: string, init: { body: string }) => {
    server.films.push(JSON.parse(init.body).film);
    server.asked.push(JSON.parse(init.body).prompt.split("Request: ")[1]);
    const ok = await new Promise<boolean>((done) => server.end.push(done));
    return new Response(`${JSON.stringify({ type: "done", ok, error: ok ? "" : "Stopped." })}\n`);
  },
}));
import { chatFilm } from "./chatFilm";
import { chatAbout, useFilmChat } from "./chatStore";

const kept = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (key: string) => kept.get(key) ?? null,
  setItem: (key: string, value: string) => kept.set(key, value),
  removeItem: (key: string) => kept.delete(key),
});
vi.stubGlobal("window", { location: { hash: "#project/thu" } });
vi.stubGlobal("sessionStorage", { setItem: () => {}, removeItem: () => {}, getItem: () => null });

const chat = useFilmChat.getState;
const asked = (count: number) => vi.waitFor(() => expect(server.end.length).toBe(count));

beforeEach(() => {
  server.asked.length = 0;
  server.films.length = 0;
  server.end.length = 0;
  kept.clear();
  chat().newChat();
});

it("keeps what is written during an answer and sends it as one request after it", async () => {
  void chat().ask("one", "");
  await asked(1);
  await chat().ask("two", "");
  await chat().ask("three", "");
  await chat().ask("four", "");
  chat().dropWaiting(1);
  expect(server.asked).toEqual(["one"]);
  expect(kept.size).toBe(1);
  server.end.shift()?.(true);
  await vi.waitFor(() => expect(server.asked).toEqual(["one", "two\n\nfour"]));
  expect(chat().waiting).toEqual([]);
  expect(kept.size).toBe(0);
  await asked(1);
  server.end.shift()?.(true);
  await vi.waitFor(() => expect(chat().running).toBe(false));
});

it("does not go on by itself after a stop, only when told to", async () => {
  void chat().ask("one", "");
  await asked(1);
  await chat().ask("two", "");
  server.end.shift()?.(false);
  await vi.waitFor(() => expect(chat().running).toBe(false));
  expect(server.asked).toEqual(["one"]);
  expect(chat().waiting).toHaveLength(1);

  chat().sendWaiting();
  await asked(1);
  await chat().ask("three", "");
  chat().sendWaiting(); // Ends "two" first.
  await vi.waitFor(() => expect(server.asked).toEqual(["one", "two", "three"]));
  await asked(1);
  server.end.shift()?.(true);
  await vi.waitFor(() => expect(chat().running).toBe(false));
});

it("works on the film whose chat is shown, though Studio has another one open", async () => {
  expect(chatAbout("khac")).toBe(true);
  void chat().ask("one", "");
  await asked(1);
  expect(server.films).toEqual(["khac"]);
  expect(chatAbout("thu")).toBe(false); // Not while it answers.
  expect(chatFilm()).toBe("khac");
  server.end.shift()?.(true);
  await vi.waitFor(() => expect(chat().running).toBe(false));
  expect(chatAbout("thu")).toBe(true);
  expect(chatFilm()).toBe("thu");
  expect(chat().messages).toEqual([]);
});
