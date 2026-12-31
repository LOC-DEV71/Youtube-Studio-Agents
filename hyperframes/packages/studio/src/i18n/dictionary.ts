import source from "./vi.txt?raw";

const ARROW = " => ";
const exact = new Map<string, string>();
const patterns: { match: RegExp; parts: string[]; order: number[] }[] = [];

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

for (const raw of source.split(/\r?\n/)) {
  const at = raw.startsWith("#") ? -1 : raw.indexOf(ARROW);
  if (at < 0) continue;
  const english = raw.slice(0, at).trim();
  // "||1,3" after a translation names which {} of the English line fill the Vietnamese ones.
  const [vietnamese = "", picked] = raw.slice(at + ARROW.length).split("||");
  if (!english.includes("{}")) {
    exact.set(english, vietnamese.trim());
    continue;
  }
  const parts = vietnamese.trim().split("{}");
  patterns.push({
    match: new RegExp(`^${english.split("{}").map(escapeRegExp).join("(.*?)")}$`),
    parts,
    order: picked ? picked.split(",").map(Number) : parts.slice(1).map((_, index) => index + 1),
  });
}

/** The Vietnamese for one piece of interface text, or null when the dictionary has none. */
export function toVietnamese(text: string): string | null {
  const key = text.replace(/\s+/g, " ").trim();
  if (!key) return null;
  let found = exact.get(key) ?? null;
  if (found === null) {
    for (const { match, parts, order } of patterns) {
      const hit = match.exec(key);
      if (!hit) continue;
      found = parts.reduce((out, part, index) => {
        const value = hit[order[index - 1] ?? 0] ?? "";
        return out + (exact.get(value) ?? value) + part;
      });
      break;
    }
  }
  if (found === null) return null;
  return (/^\s/.test(text) ? " " : "") + found + (/\s$/.test(text) ? " " : "");
}
