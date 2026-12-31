import type { AppWish } from "./src/components/agent/appHands";

/** What the AI assistant panel receives, one JSON object per line, whichever program answers. */
export type AgentEvent =
  | { type: "session"; id: string }
  | { type: "text"; text: string }
  /** The next few letters of an answer still being written; the whole of it follows as "text". */
  | { type: "typing"; text: string }
  /** `by`: the helper that does it, when it is not the assistant itself. */
  | { type: "tool"; name: string; detail: string; by?: string }
  /** A sign of life between steps, with how much was written since the last one. */
  | { type: "pulse"; chars: number }
  /** Something to do in the open window, which answers under this id. */
  | { type: "app"; id: string; wish: AppWish }
  /** Work the secretary hands to the assistant of a film. */
  | { type: "order"; film: string; request: string }
  /** `ranOut`: the account has no quota left, so another assistant should go on. */
  | { type: "done"; ok: boolean; error?: string; ranOut?: boolean };

export type AgentProvider = "claude" | "codex" | "gemini" | "deepseek";

export const AGENT_NAMES: Record<AgentProvider, string> = {
  claude: "Claude",
  codex: "Codex",
  gemini: "Gemini",
  deepseek: "DeepSeek",
};

type Json = Record<string, unknown>;
const isJson = (value: unknown): value is Json => typeof value === "object" && value !== null;
const text = (value: unknown): string => (typeof value === "string" ? value : "");
const fileName = (path: string): string => path.split(/[\\/]/).pop() ?? path;

/** Codex wraps the server's JSON answer inside its message; show the sentence, not the JSON. */
export function readableError(message: string): string {
  try {
    const parsed: unknown = JSON.parse(message);
    if (isJson(parsed) && isJson(parsed.error)) return text(parsed.error.message) || message;
  } catch {
    // Already a sentence.
  }
  return message;
}

const toolName = (name: string): string =>
  name.startsWith("mcp__claude-in-chrome__") ? "Work in Chrome" : name.replace("mcp__media__", "");

function claudeEvents(line: Json): AgentEvent[] {
  if (line.type === "system" && line.subtype === "init") {
    return [{ type: "session", id: text(line.session_id) }];
  }
  if (line.type === "result") {
    const ok = line.is_error !== true;
    return [ok ? { type: "done", ok } : { type: "done", ok, error: text(line.result) }];
  }
  if (line.type === "stream_event" && isJson(line.event) && !line.parent_tool_use_id) {
    const { delta } = line.event;
    if (isJson(delta) && delta.type === "input_json_delta") {
      return [{ type: "pulse", chars: text(delta.partial_json).length }];
    }
    const typed = isJson(delta) && delta.type === "text_delta" ? text(delta.text) : "";
    return typed ? [{ type: "typing", text: typed }] : [];
  }
  if (line.type !== "assistant" || !isJson(line.message)) return [];
  const content = Array.isArray(line.message.content) ? line.message.content : [];
  return content.filter(isJson).flatMap((block): AgentEvent[] => {
    if (block.type === "text" && text(block.text))
      return [{ type: "text", text: text(block.text) }];
    // ToolSearch only loads another tool: a step of the program, not of the work.
    if (block.type !== "tool_use" || block.name === "ToolSearch") return [];
    const input = isJson(block.input) ? block.input : {};
    const seconds = Array.isArray(input.at) ? `giây ${input.at.join(", ")}` : "";
    const detail =
      seconds ||
      fileName(text(input.file_path)) ||
      text(input.query) ||
      text(input.url) ||
      text(input.pattern) ||
      text(input.description);
    return [{ type: "tool", name: toolName(text(block.name)), detail: detail || text(input.name) }];
  });
}

function codexEvents(line: Json): AgentEvent[] {
  if (line.type === "thread.started") return [{ type: "session", id: text(line.thread_id) }];
  if (line.type === "turn.completed") return [{ type: "done", ok: true }];
  if (line.type === "turn.failed") {
    const message = isJson(line.error) ? text(line.error.message) : "";
    return [{ type: "done", ok: false, error: readableError(message) }];
  }
  if (line.type !== "item.completed" || !isJson(line.item)) return [];
  const { item } = line;
  if (item.type === "agent_message") return [{ type: "text", text: text(item.text) }];
  if (item.type === "command_execution") {
    // On Windows the whole call of PowerShell stands before what is run.
    const command = text(item.command).replace(
      /^"?[^"]*(?:powershell|pwsh)\.exe"?\s+-Command\s+/i,
      "",
    );
    return [{ type: "tool", name: "Command", detail: command }];
  }
  if (item.type === "mcp_tool_call") {
    const input = isJson(item.arguments) ? item.arguments : {};
    const detail = text(input.query) || text(input.name);
    return [{ type: "tool", name: text(item.tool), detail }];
  }
  if (item.type === "web_search") {
    return [{ type: "tool", name: "WebSearch", detail: text(item.query) }];
  }
  if (item.type !== "file_change" || !Array.isArray(item.changes)) return [];
  return item.changes
    .filter(isJson)
    .map((change) => ({ type: "tool", name: "Edit", detail: fileName(text(change.path)) }));
}

export function agentEvents(provider: AgentProvider, line: string): AgentEvent[] {
  try {
    const parsed: unknown = JSON.parse(line);
    if (!isJson(parsed)) return [];
    // DeepSeek answers through Claude's program.
    return provider === "codex" ? codexEvents(parsed) : claudeEvents(parsed);
  } catch {
    return [];
  }
}
