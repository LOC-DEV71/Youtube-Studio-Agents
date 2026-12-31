// @vitest-environment node
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { changeReminder, listReminders, nextDue } from "./vite.agent.reminders";

let root = "";
let file = "";
const TODAY = "2026-12-31";
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "nhac-"));
  file = join(root, "tro-ly", "nhac.json");
});
afterEach(() => rm(root, { recursive: true, force: true }));

it("comes round again on the same day, also after a short month", () => {
  expect(nextDue("2027-01-31", "month", "2027-01-31")).toBe("2027-02-28");
  expect(nextDue("2027-01-31", "month", "2027-02-28")).toBe("2027-03-31");
  expect(nextDue("2028-02-29", "year", "2028-02-29")).toBe("2029-02-28");
  expect(nextDue("2026-12-31", "week", "2026-12-31")).toBe("2027-01-07");
  expect(nextDue("2026-12-01", "week", "2026-12-31")).toBe("2027-01-05");
});

it("reminds the chosen days ahead and moves a renewal on when ticked off", async () => {
  expect(await listReminders(file, TODAY)).toEqual([]);
  const plan = { act: "save", title: " Claude ", due: "2027-01-03", repeat: "month" };
  const [claude] = await changeReminder(plan, file, TODAY);
  expect(claude).toMatchObject({ title: "Claude", daysLeft: 3, now: true, before: 3 });
  expect((await listReminders(file, "2026-12-30"))[0].now).toBe(false);
  const { id } = claude;
  expect((await changeReminder({ act: "save", id, before: 1 }, file, TODAY))[0].now).toBe(false);
  expect((await changeReminder({ act: "done", id }, file, TODAY))[0].due).toBe("2027-02-03");
  // Forgotten for months: the next one lies ahead, not in the past.
  expect((await changeReminder({ act: "done", id }, file, "2027-06-10"))[0].due).toBe("2027-07-03");
  expect(await changeReminder({ act: "remove", id }, file, TODAY)).toEqual([]);
});

it("ends what happens once, and keeps both of two written at the same time", async () => {
  const once = (title: string) => changeReminder({ act: "save", title, due: TODAY }, file, TODAY);
  await Promise.all([once("a"), once("b")]);
  const both = await listReminders(file, TODAY);
  expect(both).toHaveLength(2);
  expect(await changeReminder({ act: "done", id: both[0].id }, file, TODAY)).toHaveLength(1);
});

it("refuses what makes no sense and never writes over a file it cannot read", async () => {
  const save = (wish: object) => changeReminder({ act: "save", title: "x", ...wish }, file, TODAY);
  await expect(save({ due: "2027-02-30" })).rejects.toThrow("day");
  await expect(save({ due: TODAY, repeat: "often" })).rejects.toThrow("Repeat");
  await expect(save({ due: TODAY, before: 99 })).rejects.toThrow("60");
  await expect(save({ due: TODAY, title: " " })).rejects.toThrow("what");
  await expect(changeReminder({ act: "done", id: "x" }, file, TODAY)).rejects.toThrow("no longer");
  await save({ due: TODAY });
  await writeFile(file, "{hỏng");
  await expect(save({ due: TODAY })).rejects.toThrow();
  await expect(listReminders(file, TODAY)).rejects.toThrow();
});
