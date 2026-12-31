import { useEffect, useState } from "react";
import { toVietnamese } from "../../i18n/dictionary";
import { cn } from "../ui";
import { AgentLogo } from "./AgentLogo";
import { NAMES } from "./agentNames";
import type { ChatMessage, ChatStore, Work } from "./chatStore";

/** With no sign of life for this long, the person should know that something may be wrong. */
const QUIET_MS = 2 * 60_000;

/** "0:07", "12:30", "1:02:03". */
export function clock(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  const two = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

/** What it is doing now, in the person's words. */
export function doing(work: Work, last: ChatMessage | undefined, typing: string): string {
  if (typing) return "Đang trả lời";
  if (work.chars > 0) return `Đang soạn: ${work.chars.toLocaleString("vi-VN")} ký tự`;
  if (last?.from !== "tool") return "Đang suy nghĩ";
  const step = [toVietnamese(last.text) ?? last.text, last.detail].filter(Boolean).join(": ");
  return last.by ? `${last.by} · ${step}` : step;
}

/** Shows that the assistant is alive: a turning ring, a clock, its present step, and a warning when it goes quiet. */
export function WorkBar({ chat }: { chat: ChatStore }) {
  const { work, messages, typing } = chat();
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!work) return null;
  const silent = now - work.news;
  const quiet = silent > QUIET_MS;
  return (
    <div
      data-no-translate
      role="status"
      className={cn(
        "mb-2 flex items-center gap-3 rounded-2xl border px-3 py-2",
        quiet ? "border-warning-ink bg-hover" : "border-transparent bg-hover",
      )}
    >
      <span className="relative grid size-9 shrink-0 place-items-center">
        <span
          aria-hidden
          className={cn(
            "absolute inset-0 rounded-full border-2",
            quiet
              ? "border-warning-ink"
              : "animate-spin border-border-strong border-t-accent-ink [animation-duration:1.4s]",
          )}
        />
        <AgentLogo of={work.provider} className="size-6 rounded-full" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2 text-step-12 font-semibold text-text-0">
          <span className="truncate">{NAMES[work.provider]} đang làm</span>
          <span className="shrink-0 tabular-nums">{clock(now - work.since)}</span>
        </span>
        <span
          key={quiet ? "quiet" : messages.length}
          className={cn(
            "hf-step-in block text-step-12",
            quiet ? "text-warning-ink" : "truncate text-text-2",
          )}
        >
          {quiet
            ? `${clock(silent)} chưa có động tĩnh. Có thể đang làm việc dài, hoặc bị đơ: chờ thêm hoặc bấm Dừng.`
            : doing(work, messages.at(-1), typing)}
        </span>
      </span>
    </div>
  );
}
