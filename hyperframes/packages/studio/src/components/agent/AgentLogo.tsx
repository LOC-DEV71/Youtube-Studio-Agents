import { cn } from "../ui";
import type { AgentProvider } from "./agentStore";

/** The assistant's logo on a light tile: Codex's is black, so it needs one on the dark glass. */
export function AgentLogo({ of, className }: { of: AgentProvider; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-6 shrink-0 place-items-center overflow-hidden rounded-[7px] bg-white",
        className,
      )}
    >
      <img
        src={`/icons/agents/${of}.${of === "gemini" ? "svg" : "png"}`}
        alt=""
        className={cn("object-contain", of === "deepseek" ? "size-full" : "size-[72%]")}
      />
    </span>
  );
}
