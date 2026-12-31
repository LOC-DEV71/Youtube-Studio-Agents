import { expect, it } from "vitest";
import { isChosen, LOOKS, looksFor, QUESTIONS, styleLine, styleNote, TONES } from "./filmStyles";

it("tells the person and the assistant the same choices, and skips what was left open", () => {
  const style = { look: "paper", answers: { people: "drawn", pace: "slow" } };
  expect(styleLine(style)).toBe("Phong cách: Cắt giấy · Nhân vật theo kiểu phim · Chậm, hồi hộp");
  expect(styleNote(style)).toContain("Paper cut-out");
  expect(styleNote(style).match(/^- /gm)).toHaveLength(3);
});

it("puts the looks that suit a tone first, and suggests only what exists", () => {
  expect(looksFor("deep")[0].id).toBe("archive");
  expect(looksFor(undefined).map(({ id }) => id)).toEqual(LOOKS.map(({ id }) => id));
  for (const { fits, suggests } of TONES) {
    for (const id of fits) expect(LOOKS.some((look) => look.id === id)).toBe(true);
    for (const { id, options } of QUESTIONS) {
      expect(options.some((option) => option.id === suggests[id])).toBe(true);
    }
  }
});

it("knows a style with every choice left open", () => {
  expect(isChosen(null)).toBe(false);
  expect(isChosen({ look: "", answers: { people: undefined } })).toBe(false);
  expect(isChosen({ look: "", tone: "deep", answers: {} })).toBe(true);
});

it("has no two options with one id", () => {
  for (const options of [LOOKS, ...QUESTIONS.map((question) => question.options)]) {
    expect(new Set(options.map(({ id }) => id)).size).toBe(options.length);
  }
});
