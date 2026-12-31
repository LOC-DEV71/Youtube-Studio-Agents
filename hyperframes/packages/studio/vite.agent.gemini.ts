/**
 * Gemini, through Google's own command-line program (Antigravity, "agy") and the account signed in to it.
 * Google allows an unmodified agy behind another interface; its sign-in is never read or passed on.
 */
import { cp, mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { AgentEvent } from "./vite.agent.events";
import type { UsageLeft } from "./vite.agent.usage";

/** agy takes tools and skills from the ".agents" folder of a workspace; this one is the app's, not the film's. */
export const GEMINI_WORKSPACE = resolve(__dirname, "data/gemini");
const TOOL_SECONDS = 1200;

export async function prepareGemini(
  media: { command: string; args: string[] },
  skills: string,
  workspace = GEMINI_WORKSPACE,
): Promise<void> {
  const agents = join(workspace, ".agents");
  await mkdir(agents, { recursive: true });
  await cp(skills, join(agents, "skills"), { recursive: true });
  const servers = { mcpServers: { media: { ...media, timeoutSeconds: TOOL_SECONDS } } };
  await writeFile(join(agents, "mcp_config.json"), JSON.stringify(servers));
}

/** "auto" is agy's own safety check: it refuses what is risky, since nobody is there to be asked. */
export function geminiArgs(readable: string[], model?: string, sessionId?: string): string[] {
  const allow = ["mcp(media/*)", "read_url(*)", ...readable.map((path) => `read_file(${path})`)];
  return [
    "--input-format=stream-json",
    "--output-format=stream-json",
    "--mode=auto",
    // A shared background server would keep working after Stop.
    "--no-server",
    `--add-dir=${GEMINI_WORKSPACE}`,
    `--settings=${JSON.stringify({ permissions: { allow } })}`,
    ...(model ? [`--model=${model}`] : []),
    ...(sessionId ? [`--conversation=${sessionId}`] : []),
  ];
}

export const geminiPrompt = (content: string): string =>
  `${JSON.stringify({ event: "user", message: { content } })}\n`;

/** "agy models" prints "slug<tab>name"; the Claude models it also lists are here already. */
export const geminiModels = (output: string | null): { value: string; label: string }[] =>
  [...(output ?? "").matchAll(/^(gemini-[a-z0-9.-]+)\t(.+)$/gm)].map(([, value, label]) => ({
    value,
    label: label.trim(),
  }));

export function geminiUsage(output: string | null): UsageLeft[] {
  try {
    const { command } = JSON.parse((output ?? "").slice((output ?? "").indexOf("{"))) as {
      command: {
        data: {
          groups: {
            name: string;
            buckets: { window: string; remaining_fraction: number; reset_time?: string }[];
          }[];
        };
      };
    };
    const own = command.data.groups.find(({ name }) => name.startsWith("Gemini"));
    return (own?.buckets ?? [])
      .map(({ window, remaining_fraction, reset_time }) => ({
        label: window === "weekly" ? "Current week" : "Current session",
        left: Math.round(remaining_fraction * 100),
        resets: reset_time ? Date.parse(reset_time) / 1000 : undefined,
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  } catch {
    return [];
  }
}

const TOOL_NAMES: Record<string, string> = {
  run_command: "Command",
  edit_file: "Edit",
  sed_file: "Edit",
  multi_replace_file_content: "Edit",
  write_file: "Write",
  read_file: "Read",
  search_web: "WebSearch",
  read_url_content: "WebFetch",
  generate_image: "make_picture",
};

interface GeminiLine {
  event?: string;
  conversation_id?: string;
  step_update?: {
    state?: string;
    step_type?: string;
    text_delta?: string;
    tool_info?: { name?: string; parameters?: Record<string, unknown> };
  };
  result?: { status?: string; error?: string };
}

/** agy sends an answer only in pieces, so the pieces are kept until the answer is complete. */
export function geminiReader(): (line: string) => AgentEvent[] {
  let answer = "";
  return (line) => {
    let parsed: GeminiLine;
    try {
      parsed = JSON.parse(line) as GeminiLine;
    } catch {
      return [];
    }
    if (parsed.event === "init") return [{ type: "session", id: parsed.conversation_id ?? "" }];
    if (parsed.event === "result") {
      const ok = parsed.result?.status === "SUCCESS";
      return [ok ? { type: "done", ok } : { type: "done", ok, error: parsed.result?.error ?? "" }];
    }
    const { step_type, state, text_delta = "", tool_info } = parsed.step_update ?? {};
    if (step_type === "agent_response") {
      answer += text_delta;
      if (state !== "DONE") return text_delta ? [{ type: "typing", text: text_delta }] : [];
      const text = answer.trim();
      answer = "";
      return text ? [{ type: "text", text }] : [];
    }
    if (step_type !== "tool" || state !== "DONE" || !tool_info?.name) return [];
    const given = tool_info.parameters ?? {};
    const inner = (given.Arguments ?? {}) as Record<string, unknown>;
    const name = tool_info.name === "call_mcp_tool" ? given.ToolName : tool_info.name;
    const detail = [given.CommandLine, given.query, given.Url, given.Path, inner.query, inner.name];
    const shown = detail.find((value) => typeof value === "string");
    return [
      {
        type: "tool",
        name: TOOL_NAMES[String(name)] ?? String(name),
        detail: given.Path ? String(shown).replace(/^.*[\\/]/, "") : String(shown ?? ""),
      },
    ];
  };
}
