// @vitest-environment node
import { EventEmitter } from "node:events";
import type { ServerResponse } from "node:http";
import { describe, expect, it } from "vitest";
import { askWindow, parseWish, windowAnswered } from "./vite.agent.hands";
import { createJob } from "./vite.agent.job";

function openPage() {
  const heard: string[] = [];
  const page = Object.assign(new EventEmitter(), {
    ended: false,
    writeHead: () => {},
    write: (line: string) => heard.push(JSON.parse(line).text ?? JSON.parse(line).type),
    end: () => {
      page.ended = true;
    },
  });
  return {
    page: page as unknown as ServerResponse,
    heard,
    close: () => page.emit("close"),
    page_: page,
  };
}

const start = () => createJob({ mode: "film", film: "a", provider: "claude", since: 1 });

describe("an answer under way", () => {
  it("goes on when the page closes, and tells the next page what it missed", () => {
    const job = start();
    const first = openPage();
    job.follow(first.page);
    job.send({ type: "text", text: "one" });
    first.close();
    job.send({ type: "typing", text: "tw" });
    job.send({ type: "typing", text: "o" });
    expect(job.signal.aborted).toBe(false);
    expect(first.heard).toEqual(["one"]);
    const second = openPage();
    job.follow(second.page);
    expect(second.heard).toEqual(["one", "two"]);
    job.send({ type: "text", text: "two" });
    const third = openPage();
    job.follow(third.page);
    expect(third.heard).toEqual(["one", "two"]);
  });
  it("is kept after it ends until a page has seen it", () => {
    const job = start();
    job.send({ type: "text", text: "done alone" });
    job.end();
    expect(job.waiting()).toBe(true);
    const page = openPage();
    job.follow(page.page);
    expect(page.heard).toEqual(["done alone"]);
    expect(page.page_.ended).toBe(true);
    expect(job.waiting()).toBe(false);
  });
  it("is over for every page once the person stops it", () => {
    const job = start();
    job.stop();
    expect(job.signal.aborted).toBe(true);
    expect(job.waiting()).toBe(false);
  });
});

describe("the assistant's hands in the app", () => {
  it("reach the window opened last, once", () => {
    const job = start();
    const wish = { type: "app", id: "1", wish: { act: "look" } } as const;
    expect(job.tell(wish)).toBe(false);
    const [first, last, late] = [openPage(), openPage(), openPage()];
    job.follow(first.page);
    job.follow(last.page);
    expect(job.tell(wish)).toBe(true);
    job.follow(late.page);
    expect([first.heard, last.heard, late.heard]).toEqual([[], ["app"], []]);
  });
  it("bring back what the window shows, and do not wait for ever", async () => {
    const wish = parseWish('{"act":"press","target":3}');
    if (!wish) throw new Error("not read");
    expect(wish.target).toBe("3");
    expect(parseWish('{"act":"run","target":"x"}')).toBeNull();
    const answer = await askWindow(wish, (event) => {
      const id = event.type === "app" ? event.id : "";
      setTimeout(() => windowAnswered(JSON.stringify({ id, screen: "Home" })));
      return true;
    });
    expect(answer.screen).toBe("Home");
    expect((await askWindow(wish, () => true, 5)).error).toContain("did not answer");
    expect((await askWindow(wish, () => false)).error).toContain("closed");
  });
});
