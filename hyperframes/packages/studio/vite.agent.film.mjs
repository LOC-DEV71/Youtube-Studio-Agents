/** The film as the assistant can know it without anybody opening the app: what is where, what is wrong, how it looks. */
import { spawn } from "node:child_process";
import { readFile, stat } from "node:fs/promises";
import { delimiter, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const TSX = resolve(ROOT, "node_modules/tsx/dist/cli.mjs");
const CLI = resolve(ROOT, "packages/cli/src/cli.ts");
/**
 * Studio itself runs in Bun, where tsx cannot load the command, and Bun puts a "node" of its own
 * first on the path: the real one is further on.
 */
const NODE = process.versions.bun ? "node" : process.execPath;
const PATH_NAME = Object.keys(process.env).find((name) => name.toUpperCase() === "PATH") ?? "PATH";
export const realPath = (path) =>
  path
    .split(delimiter)
    .filter((folder) => !/[\\/]bun-node-[^\\/]*[\\/]?$/.test(folder))
    .join(delimiter);
const QUIET = {
  HYPERFRAMES_NO_TELEMETRY: "1",
  DO_NOT_TRACK: "1",
  HYPERFRAMES_NO_UPDATE_CHECK: "1",
  HYPERFRAMES_SKIP_UPDATE_CHECK: "1",
  HYPERFRAMES_NO_AUTO_INSTALL: "1",
  HYPERFRAMES_SKIP_SKILLS: "1",
  HYPERFRAMES_NO_FEEDBACK: "1",
};
const MAX_FINDINGS = 25;
const MAX_IMAGE_BYTES = 3_500_000;

/** The commands talk before they answer: the answer is the JSON that starts on a line of its own. */
export function jsonFrom(output) {
  const start = output.search(/^\{/m);
  if (start < 0) return null;
  try {
    return JSON.parse(output.slice(start));
  } catch {
    return null;
  }
}

/** This app's own copy of HyperFrames, never one from the network. */
function hyperframes(args, seconds) {
  return new Promise((done, fail) => {
    const child = spawn(NODE, [TSX, CLI, ...args], {
      env: { ...process.env, ...QUIET, [PATH_NAME]: realPath(process.env[PATH_NAME] ?? "") },
      windowsHide: true,
    });
    let out = "";
    let err = "";
    const timer = setTimeout(() => child.kill(), seconds * 1000);
    child.stdout.on("data", (chunk) => (out += chunk));
    child.stderr.on("data", (chunk) => (err = (err + chunk).slice(-1500)));
    child.on("error", fail);
    child.on("close", () => {
      clearTimeout(timer);
      // A check that finds errors ends with an error code too: what it printed decides.
      const answer = jsonFrom(out);
      if (answer) done(answer);
      else fail(new Error(err.trim() || out.trim().slice(-1500) || "It took too long."));
    });
  });
}

const round = (seconds) => Math.round(seconds * 100) / 100;

export function rowsOf({ timeline }) {
  return {
    seconds: timeline.duration,
    parts: timeline.tracks.flatMap(({ rows }) =>
      rows.map((row) => ({
        id: row.elementId ?? row.id,
        label: row.label ?? undefined,
        kind: row.kind,
        from: round(row.absStart),
        to: round(row.absEnd),
        track: row.trackIndex,
        src: row.src ?? undefined,
        file: row.file,
      })),
    ),
  };
}

export async function filmMap(_args, { project }) {
  return rowsOf(await hyperframes(["timeline", project, "--json"], 60));
}

/** Errors first, then warnings, each with its place and how to mend it. */
export function findingsOf(report) {
  const rank = { error: 0, warning: 1 };
  const all = Object.entries(report)
    .flatMap(([part, value]) =>
      Array.isArray(value?.findings) ? value.findings.map((one) => ({ part, ...one })) : [],
    )
    .filter(({ severity }) => severity in rank)
    .sort((a, b) => rank[a.severity] - rank[b.severity]);
  return {
    ok: report.ok === true,
    errors: all.filter(({ severity }) => severity === "error").length,
    warnings: all.filter(({ severity }) => severity === "warning").length,
    findings: all
      .slice(0, MAX_FINDINGS)
      .map(({ part, severity, code, time, selector, sourceFile, file, message, fixHint }) => ({
        part,
        severity,
        code,
        time,
        selector,
        file: sourceFile ?? file,
        message,
        fix: fixHint,
      })),
  };
}

export async function checkFilm({ from, to }, { project }) {
  const range =
    Number.isFinite(from) && Number.isFinite(to) && to > from ? ["--range", `${from},${to}`] : [];
  return findingsOf(
    await hyperframes(["check", project, "--json", "--budget", "120s", ...range], 170),
  );
}

export async function lookAtFilm({ at }, { project }) {
  const times = (Array.isArray(at) ? at : [at]).filter(
    (time) => Number.isFinite(time) && time >= 0,
  );
  if (!times.length) throw new Error("Say which seconds to look at.");
  const shot = await hyperframes(
    ["snapshot", project, "--at", times.slice(0, 12).join(","), "--json"],
    170,
  );
  const frames = shot.frames.filter(({ time }) => times.some((t) => Math.abs(t - time) < 0.05));
  // One moment is shown whole; several come as one sheet, which costs far less to look at.
  const wanted = [frames.length === 1 && frames[0].path, shot.contactSheets?.[0]].filter(Boolean);
  const answer = { frames: frames.map(({ time, path }) => ({ time, path })) };
  for (const path of wanted) {
    if ((await stat(path)).size > MAX_IMAGE_BYTES) continue;
    const mimeType = path.endsWith(".png") ? "image/png" : "image/jpeg";
    return { ...answer, image: { data: await readFile(path, "base64"), mimeType } };
  }
  return answer;
}

export const FILM_TOOLS = [
  {
    name: "film_map",
    description:
      "What is in this film and when: every part with its id, seconds, track, source and file. Quick. Use it to know which scene something belongs in.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "check_film",
    description:
      "Plays the film unseen and lists what is wrong, with the place and a fix: script errors, missing files, text that overflows, overlaps or is hard to read, blank or frozen stretches. About 20 seconds. Give from and to (seconds) to check one stretch.",
    inputSchema: {
      type: "object",
      properties: { from: { type: "number" }, to: { type: "number" } },
    },
  },
  {
    name: "look_at_film",
    description:
      "Pictures of the film at the given seconds, taken unseen from the files: the app need not be open. One second gives a full frame, several give one sheet. About 10 seconds.",
    inputSchema: {
      type: "object",
      properties: { at: { type: "array", items: { type: "number" }, maxItems: 12 } },
      required: ["at"],
    },
  },
];
