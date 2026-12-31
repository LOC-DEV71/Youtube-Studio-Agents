import { expect, it } from "vitest";
import type { ChatMessage } from "./chatStore";
import { crewOf, placeOf } from "./crew";

const work = { provider: "claude", since: 0, news: 0, chars: 0 } as const;
const messages: ChatMessage[] = [
  { id: 1, from: "tool", text: "Read", by: "Gemini" },
  { id: 2, from: "you", text: "go" },
  { id: 3, from: "tool", text: "Write", detail: "index.html" },
  { id: 4, from: "tool", text: "Called in to help", detail: "Codex" },
  { id: 5, from: "tool", text: "Command", by: "Codex" },
];
const heard = new Map(messages.map(({ id }) => [id, 1000]));

it("shows the leader and the helpers of this request, each with its own last step", () => {
  const crew = crewOf(work, messages, heard, 2000);
  expect(crew.map(({ provider, step }) => [provider, step?.id])).toEqual([
    ["claude", 3],
    ["codex", 5],
  ]);
});

it("lets a helper go when it has been silent, and shows a leader that is writing as thinking", () => {
  expect(crewOf(work, messages, heard, 200_000)).toHaveLength(1);
  expect(crewOf({ ...work, chars: 5 }, messages, heard, 2000)[0].step).toBeUndefined();
});

it("knows where on screen a step happens", () => {
  expect(["check_film", "make_picture", "make_narration", "Edit", undefined].map(placeOf)).toEqual([
    "preview",
    "assets",
    "timeline",
    "code",
    "preview",
  ]);
});
