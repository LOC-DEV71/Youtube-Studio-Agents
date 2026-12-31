// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { clock, doing } from "./WorkBar";

const work = { provider: "claude", since: 0, news: 0, chars: 0 } as const;

it("writes times the way a clock does", () => {
  expect([clock(-5), clock(7_400), clock(750_000), clock(3_723_000)]).toEqual([
    "0:00",
    "0:07",
    "12:30",
    "1:02:03",
  ]);
});

it("says what is being done, and which helper does it", () => {
  const step = { id: 1, from: "tool", text: "WebSearch", detail: "MH370", by: "Gemini" } as const;
  expect(doing(work, step, "")).toBe("Gemini · Tìm trên mạng: MH370");
  expect(doing({ ...work, chars: 12_400 }, step, "")).toBe("Đang soạn: 12.400 ký tự");
  expect(doing(work, step, "Xin")).toBe("Đang trả lời");
  expect(doing(work, undefined, "")).toBe("Đang suy nghĩ");
});
