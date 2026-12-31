/** What is left of each account's plan or balance, read from the answers of the programs and services. */
export interface UsageLeft {
  label: string;
  /** Percent still unused. */
  left?: number;
  /** An amount, for accounts that count money or credits. */
  amount?: string;
  /** When it fills up again: seconds since 1970, or the program's own words. */
  resets?: number | string;
}

const MONTHS = "JanFebMarAprMayJunJulAugSepOctNovDec";

/** "Jan 5, 2027, 6am", in this computer's own time zone, as seconds since 1970. */
function secondsOf(words: string, now: Date): number | undefined {
  const [, month, day, year, hour, minute, half] =
    /^([A-Z][a-z]{2}) (\d+)(?:, (\d{4}))?,? (?:at )?(\d+)(?::(\d+))?(am|pm)$/.exec(words) ?? [];
  const index = MONTHS.indexOf(month ?? "?") / 3;
  if (index < 0) return undefined;
  const hours = (Number(hour) % 12) + (half === "pm" ? 12 : 0);
  const at = new Date(
    Number(year ?? now.getFullYear()),
    index,
    Number(day),
    hours,
    Number(minute ?? 0),
  );
  return at.getTime() / 1000;
}

/** Claude's /usage, printed as text: "Current session: 57% used · … · resets Dec 31, 1:50am (Zone)". */
export function claudeUsage(output: string | null, now = new Date()): UsageLeft[] {
  const lines = (output ?? "").matchAll(/^(Current [^:\n]+): (\d+)% used(?:.*resets ([^(\n]+))?/gm);
  return [...lines].map(([, label, used, resets]) => ({
    label: label.replace(" (all models)", ""),
    left: 100 - Number(used),
    resets: resets && (secondsOf(resets.trim(), now) ?? resets.trim()),
  }));
}

/** One line from Codex's app server; null until it is the answer to the question with id 2. */
export function codexUsage(line: string): UsageLeft[] | null {
  try {
    const { id, result } = JSON.parse(line);
    if (id !== 2) return null;
    const { primary, secondary, credits } = result?.rateLimits ?? {};
    const windows = [primary, secondary].filter(Boolean).map((window) => ({
      label: window.windowDurationMins >= 10_080 ? "Current week" : "Current session",
      left: Math.max(0, 100 - window.usedPercent),
      resets: window.resetsAt ?? undefined,
    }));
    return credits?.hasCredits
      ? [...windows, { label: "Credits", amount: String(credits.balance) }]
      : windows;
  } catch {
    return null;
  }
}
