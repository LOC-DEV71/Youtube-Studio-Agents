import { describe, expect, it } from "vitest";
import { shownModels } from "./agentNames";

const models = [
  { value: "", label: "Default: Opus 5.6" },
  { value: "opus-5-6", label: "Opus 5.6" },
  { value: "haiku", label: "Haiku 5.5" },
];

describe("shownModels", () => {
  it("lists the default once", () => {
    expect(shownModels(models, "").map(({ value }) => value)).toEqual(["", "haiku"]);
  });
  it("keeps the copy the person has chosen", () => {
    expect(shownModels(models, "opus-5-6")).toEqual(models);
  });
});
