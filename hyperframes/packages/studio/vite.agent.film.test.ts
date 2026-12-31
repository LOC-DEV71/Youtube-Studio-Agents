// @vitest-environment node
import { delimiter } from "node:path";
import { expect, it } from "vitest";
import { findingsOf, jsonFrom, realPath, rowsOf } from "./vite.agent.film.mjs";

it("finds the answer after what a command says on the way", () => {
  expect(jsonFrom('[hyperframes] check: {samples}\n{\n  "ok": true\n}\n')).toEqual({ ok: true });
  expect(jsonFrom("no answer")).toBeNull();
});

it("lists errors before warnings, with the place and the fix", () => {
  const warning = { code: "w", severity: "warning", message: "small" };
  const error = {
    code: "e",
    severity: "error",
    time: 3,
    sourceFile: "index.html",
    fixHint: "move",
  };
  const report = {
    ok: false,
    lint: { findings: [warning, { code: "i", severity: "info" }] },
    layout: { findings: [error] },
  };
  const { errors, warnings, findings } = findingsOf(report);
  expect([errors, warnings, findings.length]).toEqual([1, 1, 2]);
  expect(findings[0]).toMatchObject({ part: "layout", time: 3, file: "index.html", fix: "move" });
});

it("tells which part sits at which second", () => {
  const row = { elementId: "ugg", kind: "img", absStart: 1.004, absEnd: 4, trackIndex: 2 };
  const timeline = { duration: 10, tracks: [{ rows: [{ ...row, file: "index.html" }] }] };
  expect(rowsOf({ timeline })).toMatchObject({
    seconds: 10,
    parts: [{ id: "ugg", from: 1, to: 4, track: 2 }],
  });
});

it("passes over the node that Bun pretends to be", () => {
  const path = ["/tmp/bun-node-9749a871a", "/usr/bin"].join(delimiter);
  expect(realPath(path)).toBe("/usr/bin");
});
