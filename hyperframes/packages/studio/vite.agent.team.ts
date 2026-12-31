/** The assistants as a team: who has quota left, and who takes over a job from the one that is short of it. */
import type { AgentProvider } from "./vite.agent.events";
import type { UsageLeft } from "./vite.agent.usage";

/** DeepSeek is never called in by itself: it costs money for every word. */
export const TEAM = ["claude", "codex", "gemini"] as const satisfies readonly AgentProvider[];
export type Member = (typeof TEAM)[number];

/** Below this an account may run dry in the middle of a job. */
const TOO_LITTLE = 5;
/** An account that gives no figure is worth a try, after those known to have plenty. */
const UNKNOWN = 50;
const FRESH_MS = 2 * 60_000;

/** The tightest limit is the one that stops the work. A limit whose reset time has passed is full again. */
export function tightest(windows: UsageLeft[] | undefined, now = Date.now()): number | undefined {
  const figures = (windows ?? []).flatMap(({ left, resets }) => {
    if (left === undefined) return [];
    return [typeof resets === "number" && resets * 1000 < now ? 100 : left];
  });
  return figures.length ? Math.min(...figures) : undefined;
}

/** The members that can take a job, the one with the most left first. */
export function byQuota(
  members: readonly Member[],
  left: Partial<Record<AgentProvider, number>>,
): Member[] {
  const of = (member: Member) => left[member] ?? UNKNOWN;
  return members.filter((member) => of(member) > TOO_LITTLE).sort((a, b) => of(b) - of(a));
}

const RAN_OUT =
  /hit your .{0,40}limit|limit (?:has been )?(?:reached|exceeded)|out of (?:extra )?(?:usage|credits|quota)|quota|RESOURCE_EXHAUSTED|insufficient balance/i;
export const ranOut = (error: string | undefined): boolean => RAN_OUT.test(error ?? "");

export type Quotas = Partial<Record<Member, UsageLeft[]>>;

/** Asking takes up to ten seconds, so an answer is good for two minutes. */
export function quotaBook(ask: (member: Member) => Promise<UsageLeft[]>) {
  const known: Partial<Record<Member, { at: number; windows: UsageLeft[] }>> = {};
  return async (): Promise<Quotas> => {
    const entries = await Promise.all(
      TEAM.map(async (member) => {
        const last = known[member];
        if (last && Date.now() - last.at < FRESH_MS) return [member, last.windows] as const;
        const windows = await ask(member).catch(() => []);
        known[member] = { at: Date.now(), windows };
        return [member, windows] as const;
      }),
    );
    return Object.fromEntries(entries);
  };
}

export type Help =
  | { kind: "quota" }
  | { kind: "picture" | "clip" | "job" | "check"; job: string; name?: string };

export function parseHelp(body: string): Help | null {
  try {
    const { kind, job, name } = JSON.parse(body) as Record<string, unknown>;
    if (kind === "quota") return { kind };
    if (kind !== "picture" && kind !== "clip" && kind !== "job" && kind !== "check") return null;
    if (typeof job !== "string" || !job.trim() || job.length > 18_000) return null;
    return {
      kind,
      job,
      name: typeof name === "string" ? name.replace(/[^\w-]+/g, "-") : undefined,
    };
  } catch {
    return null;
  }
}

/** Who may do it: a clip needs Google Flow, which only Claude can open. */
export const ableTo = ({ kind }: Help, asking: AgentProvider): Member[] =>
  (kind === "clip"
    ? (["claude"] as const)
    : kind === "picture"
      ? (["codex", "gemini"] as const)
      : TEAM
  ).filter((member) => member !== asking);

export function helpPrompt(help: Exclude<Help, { kind: "quota" }>, by?: Member): string {
  if (help.kind === "check")
    return `Another assistant wrote this film script and it is probably right. You have two minutes and at most six searches. Pick only the lines a viewer who knows the subject would catch: a wrong date, number or name, a myth or hypothesis told as fact, outdated news. Leave style, small nuances and lines you know to be right alone.
Change no files. Answer in English and write each mistake down as soon as you find it: the line, what is wrong, the source's address, a corrected line. If nothing is wrong, say so in one sentence.\n\n${help.job}`;
  if (help.kind === "job")
    return `Another assistant hands you this part of its work. Do it completely, then say briefly which files you made or changed and what you found.\n\n${help.job}`;
  const file = `assets/${help.name || (help.kind === "picture" ? "picture" : "clip")}`;
  return help.kind === "picture"
    ? `Make one picture ${by === "claude" ? "in Google Flow" : "with your own image generation tool"} and save it as ${file}.png in this folder (another number at the end if that name is taken). 16:9 unless told otherwise, no text and no logos in it. Add the line "<file> | AI picture, reconstruction" to assets/NGUON.txt. Others are painting at the same moment: take only the file that your own tool call returned, never the newest one in a shared folder, and look at it before you answer. Do not check or open the film. Change nothing else. Answer with the path only.\n\nThe picture: ${help.job}`
    : `Make this one video clip in Google Flow and save it as ${file}.mp4 in this folder, with its line in assets/NGUON.txt. Change nothing else. Answer with the path only, or with what stopped you.\n\nThe clip: ${help.job}`;
}
