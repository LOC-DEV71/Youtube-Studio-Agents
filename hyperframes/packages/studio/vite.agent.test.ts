// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  agentArgs,
  agentEnv,
  claudeModelsFrom,
  codexModels,
  fromStudioPage,
  parseAgentRequest,
} from "./vite.agent";
import { deepSeekEnv, modelsFrom } from "./vite.agent.deepseek.mjs";
import { geminiModels, geminiReader } from "./vite.agent.gemini";
import { ableTo, byQuota, parseHelp, ranOut, tightest } from "./vite.agent.team";
import { claudeUsage, codexUsage } from "./vite.agent.usage";
import { agentEvents } from "./vite.agent.events";

const SESSION = "01a2c7d0-c927-7711-8e49-28030f2ad6e5";

describe("agent requests", () => {
  const page = { host: "127.0.0.1:5190", "x-hyperframes-agent": "1" };
  it("start only from Studio's own page", () => {
    expect(fromStudioPage({ ...page, origin: "http://127.0.0.1:5190" })).toBe(true);
    expect(fromStudioPage({ ...page, "sec-fetch-site": "same-origin" })).toBe(true);
    expect(fromStudioPage({ ...page, origin: "https://evil.example" })).toBe(false);
    expect(fromStudioPage({ ...page, origin: "null" })).toBe(false);
    expect(fromStudioPage(page)).toBe(false);
    expect(fromStudioPage({ host: page.host, origin: "http://127.0.0.1:5190" })).toBe(false);
    expect(fromStudioPage({ ...page, host: "evil.example", origin: "http://evil.example" })).toBe(
      false,
    );
  });
  it("say which chat they answer in, when that is one of ours", () => {
    const parse = (chat: unknown) =>
      parseAgentRequest(JSON.stringify({ mode: "film", provider: "claude", prompt: "hi", chat }));
    expect(parse({ id: SESSION, after: 3 })?.chat).toEqual({ id: SESSION, after: 3 });
    expect(parse({ id: "../x", after: 3 })?.chat).toBeUndefined();
    expect(parse(null)?.chat).toBeUndefined();
  });
  it("refuse anything that could become a command-line option", () => {
    const parse = (value: object) => parseAgentRequest(JSON.stringify(value));
    expect(
      parse({ mode: "film", provider: "claude", prompt: "hi", sessionId: SESSION }),
    ).not.toBeNull();
    expect(parse({ mode: "film", provider: "sh", prompt: "hi" })).toBeNull();
    expect(parse({ mode: "film", provider: "claude", prompt: " " })).toBeNull();
    expect(
      parse({ mode: "film", provider: "claude", prompt: "hi", sessionId: "--add-dir" }),
    ).toBeNull();
    expect(parse({ mode: "film", provider: "codex", prompt: "hi", model: "--yolo" })).toBeNull();
    expect(
      parse({ mode: "film", provider: "claude", prompt: "hi", voice: { voice: "--x", speed: 1 } }),
    ).toBeNull();
    expect(parseAgentRequest("{")).toBeNull();
    expect(
      parse({ mode: "film", provider: "claude", prompt: "hi", sources: ["nasa", "http://x"] })
        ?.sources,
    ).toEqual(["nasa"]);
  });
});

describe("agent runs", () => {
  it("give both programs their tools, but never without their safety checks", () => {
    const claude = agentArgs(
      { mode: "film", provider: "claude", prompt: "secret words", sources: [] },
      "C:/phim/a",
    );
    expect(claude).toContain("--permission-mode=auto");
    expect(claude).toContain("--strict-mcp-config");
    const codex = agentArgs(
      {
        mode: "film",
        provider: "codex",
        prompt: "secret words",
        sessionId: SESSION,
        sources: ["nasa"],
      },
      "C:/phim/a",
    );
    expect(codex.slice(0, 2)).toEqual(["exec", "resume"]);
    expect(codex).toContain('sandbox_mode="workspace-write"');
    expect(codex.join(" ")).toContain("mcp_servers.media.command");
    expect([...claude, ...codex].join(" ")).not.toMatch(/dangerously|secret words/);
  });
  it("reach the person's Chrome only for a film, with Claude, when switched on", () => {
    const film = { mode: "film" as const, prompt: "x", sources: [], provider: "claude" as const };
    const on = agentArgs({ ...film, flow: true }, "C:/y");
    expect(on).toContain("--chrome");
    expect(on.join(" ")).toContain("mcp__claude-in-chrome__javascript_tool");
    expect(agentArgs(film, "C:/y")).toContain("--no-chrome");
    expect(agentArgs({ ...film, flow: true, mode: "idea" }, "C:/y")).toContain("--no-chrome");
  });
  it("search the web on the Ideas page, and only look for pictures there", () => {
    const idea = { mode: "idea" as const, prompt: "x", sources: [] };
    const claude = agentArgs({ ...idea, provider: "claude" }, "C:/y").join(" ");
    expect(claude).toContain("WebSearch,WebFetch");
    expect(claude).toContain('\\"findOnly\\":true');
    const codex = agentArgs({ ...idea, provider: "codex" }, "C:/y").join(" ");
    expect(codex).toContain('web_search="live"');
  });
  it("use the sign-in, never an API key from the environment", () => {
    const env = agentEnv({
      PATH: "x",
      ANTHROPIC_API_KEY: "a",
      OPENAI_API_KEY: "b",
      CLAUDECODE: "1",
    });
    expect(env).toEqual({ PATH: "x" });
  });
  it("list only the Codex models the account offers", () => {
    const models = [
      { slug: "a-1", display_name: "A", visibility: "list" },
      { slug: "b", visibility: "hide" },
    ];
    expect(codexModels(JSON.stringify({ models }))).toEqual([{ value: "a-1", label: "A" }]);
    expect(codexModels(null)).toEqual([]);
  });
  it("runs DeepSeek on its own address and models, without an unchecked shell", () => {
    const data = [
      { id: "deepseek-flash", name: "Flash", context_window: 1_048_576 },
      { id: "small", context_window: 64_000 },
      { id: "--bad" },
    ];
    const models = modelsFrom({ data });
    expect(models).toEqual([
      { value: "deepseek-flash[1m]", label: "Flash" },
      { value: "small", label: "small" },
    ]);
    const env = deepSeekEnv("key", models[0].value);
    expect(env.ANTHROPIC_BASE_URL).toBe("https://api.deepseek.com/anthropic");
    expect(env.ANTHROPIC_DEFAULT_HAIKU_MODEL).toBe("deepseek-flash");
    const request = { mode: "film" as const, prompt: "x", sources: [], flow: true };
    const args = agentArgs({ ...request, provider: "deepseek" }, "C:/y");
    expect(args).toContain("--permission-mode=acceptEdits");
    expect(args).toContain("--no-chrome");
    expect(args.join(" ")).not.toMatch(/Bash|key/);
  });
  it("reads what is left of a plan from both programs", () => {
    const text =
      "You are using your subscription\n\nCurrent session: 57% used · 3h of 5h · resets Dec 31, 1:50am (Asia/X)\nCurrent week (all models): 41% used\n\nLast 24h · 9 requests\n  80%  Start fresh";
    expect(claudeUsage(text, new Date(2026, 11, 30))).toEqual([
      {
        label: "Current session",
        left: 43,
        resets: new Date(2026, 11, 31, 1, 50).getTime() / 1000,
      },
      { label: "Current week", left: 59, resets: undefined },
    ]);
    const [week] = claudeUsage("Current week: 9% used · resets Jan 5, 2027, 6pm (Asia/X)");
    expect(week.resets).toBe(new Date(2027, 0, 5, 18).getTime() / 1000);
    const [odd] = claudeUsage("Current week: 9% used · resets soon");
    expect(odd.resets).toBe("soon");
    expect(claudeUsage(null)).toEqual([]);
    const primary = { usedPercent: 2, windowDurationMins: 300, resetsAt: 5 };
    const answer = { id: 2, result: { rateLimits: { primary, secondary: null } } };
    expect(codexUsage(JSON.stringify(answer))).toEqual([
      { label: "Current session", left: 98, resets: 5 },
    ]);
    expect(codexUsage('{"id":1,"result":{}}')).toBeNull();
  });
  it("reads Claude's own model list, its default as no choice", () => {
    const models = [
      { value: "default", displayName: "Default", description: "Opus 9 · Hard work" },
      { value: "claude-x[1m]", displayName: "X" },
      { value: "--bad", displayName: "Bad" },
    ];
    const line = JSON.stringify({ type: "control_response", response: { response: { models } } });
    expect(claudeModelsFrom(line)?.map(({ value, label }) => [value, label])).toEqual([
      ["", "Default: Opus 9"],
      ["claude-x[1m]", "X"],
    ]);
    expect(claudeModelsFrom("noise")).toBeNull();
  });
});

describe("agentEvents", () => {
  const of = (provider: "claude" | "codex", line: object) =>
    agentEvents(provider, JSON.stringify(line));
  it("reads Claude's lines", () => {
    const content = [
      { type: "tool_use", name: "Edit", input: { file_path: "C:\\phim\\index.html" } },
      { type: "text", text: "Xong" },
    ];
    expect(of("claude", { type: "assistant", message: { content } })).toEqual([
      { type: "tool", name: "Edit", detail: "index.html" },
      { type: "text", text: "Xong" },
    ]);
    const delta = { type: "text_delta", text: "Xo" };
    const event = { type: "content_block_delta", delta };
    expect(of("claude", { type: "stream_event", event })).toEqual([{ type: "typing", text: "Xo" }]);
    expect(of("claude", { type: "stream_event", event, parent_tool_use_id: "a" })).toEqual([]);
    const input = { type: "input_json_delta", partial_json: '{"a":1' };
    const writing = { type: "content_block_delta", delta: input };
    expect(of("claude", { type: "stream_event", event: writing })).toEqual([
      { type: "pulse", chars: 6 },
    ]);
    expect(of("claude", { type: "result", is_error: true, result: "limit" })).toEqual([
      { type: "done", ok: false, error: "limit" },
    ]);
  });
  it("reads Codex's lines and unwraps its errors", () => {
    expect(of("codex", { type: "thread.started", thread_id: SESSION })).toEqual([
      { type: "session", id: SESSION },
    ]);
    const message = JSON.stringify({ error: { message: "Model not supported" } });
    expect(of("codex", { type: "turn.failed", error: { message } })).toEqual([
      { type: "done", ok: false, error: "Model not supported" },
    ]);
  });
  it("ignores what is not JSON", () => expect(agentEvents("claude", "warning")).toEqual([]));
});

describe("Gemini", () => {
  it("puts the pieces of an answer together", () => {
    const read = geminiReader();
    const step = (state: string, text_delta: string) =>
      read(
        JSON.stringify({
          event: "step_update",
          step_update: { step_type: "agent_response", state, text_delta },
        }),
      );
    expect(step("ACTIVE", "Xin ")).toEqual([{ type: "typing", text: "Xin " }]);
    expect(step("DONE", "chào\n")).toEqual([{ type: "text", text: "Xin chào" }]);
    expect(step("DONE", "")).toEqual([]);
  });

  it("lists only Gemini's own models", () => {
    expect(geminiModels("Fetching…\ngemini-4-x\tGemini X\r\nclaude-y\tClaude Y\n")).toEqual([
      { value: "gemini-4-x", label: "Gemini X" },
    ]);
  });

  it("never switches its safety check off", () => {
    const args = agentArgs(
      { mode: "film", provider: "gemini", prompt: "x", sources: [] },
      "C:/y",
    ).join(" ");
    expect(args).toContain("--mode=auto");
    expect(args).not.toMatch(/dangerously/);
  });
});

describe("the team", () => {
  it("goes by the tightest limit, and counts one that has reset as full", () => {
    const now = 1_000_000;
    expect(
      tightest(
        [
          { label: "a", left: 60 },
          { label: "b", left: 12, resets: 2000 },
        ],
        now,
      ),
    ).toBe(12);
    expect(tightest([{ label: "b", left: 12, resets: 500 }], now)).toBe(100);
    expect(tightest([], now)).toBeUndefined();
  });

  it("calls in the one with the most left, and nobody who is nearly out", () => {
    expect(byQuota(["claude", "codex", "gemini"], { claude: 4, codex: 30 })).toEqual([
      "gemini",
      "codex",
    ]);
  });

  it("sends clips to Claude and pictures to the others", () => {
    expect(ableTo({ kind: "clip", job: "x" }, "codex")).toEqual(["claude"]);
    expect(ableTo({ kind: "picture", job: "x" }, "gemini")).toEqual(["codex"]);
    expect(ableTo({ kind: "job", job: "x" }, "claude")).toEqual(["codex", "gemini"]);
  });

  it("tells running out of quota from other errors", () => {
    expect(ranOut("You've hit your session limit · resets 1:50am")).toBe(true);
    expect(ranOut("You've hit your usage limit. Try again later.")).toBe(true);
    expect(ranOut("The model is not supported")).toBe(false);
  });

  it("keeps a file name from leaving the assets folder", () => {
    const body = JSON.stringify({ kind: "picture", job: "a gear", name: "../../x" });
    expect(parseHelp(body)).toEqual({ kind: "picture", job: "a gear", name: "-x" });
    expect(parseHelp('{"kind":"other","job":"x"}')).toBeNull();
  });
});
