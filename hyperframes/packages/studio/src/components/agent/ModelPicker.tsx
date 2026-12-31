import { useState } from "react";
import { CaretDown, Check } from "@phosphor-icons/react";
import { Popover, cn } from "../ui";
import { AgentLogo } from "./AgentLogo";
import { NAMES, PROVIDERS, nameOf, shownModels } from "./agentNames";
import { useAgentStore } from "./agentStore";

/** One assistant at a time: its logo on the left, its models on the right. */
export function ModelPicker({ disabled }: { disabled: boolean }) {
  const { provider, model, status } = useAgentStore();
  const { choose, chooseModel } = useAgentStore.getState();
  const [open, setOpen] = useState(false);
  const [looking, setLooking] = useState(provider);
  const ready = PROVIDERS.filter((id) => status?.[id].signedIn);
  const current = status?.[provider].models.find(({ value }) => value === model[provider]);

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setLooking(provider);
        setOpen(next);
      }}
      side="top"
      align="start"
      aria-label="Model"
      className="flex overflow-hidden p-0"
      trigger={
        <button
          type="button"
          aria-label="Model"
          disabled={disabled}
          className="flex h-9 min-w-0 items-center gap-2 rounded-full pr-3 pl-1.5 text-step-12 text-text-1 transition-colors hover:bg-hover disabled:opacity-50"
        >
          <AgentLogo of={provider} />
          <span className="truncate" data-no-translate>
            {current ? nameOf(current) : NAMES[provider]}
          </span>
          <CaretDown size={12} aria-hidden className="shrink-0" />
        </button>
      }
    >
      <div className="flex flex-col gap-1 border-r border-border p-2">
        {ready.map((id) => (
          <button
            key={id}
            type="button"
            aria-label={NAMES[id]}
            title={NAMES[id]}
            aria-pressed={looking === id}
            onClick={() => setLooking(id)}
            className={cn(
              "rounded-md p-2 transition-colors hover:bg-hover",
              looking === id && "bg-press",
            )}
          >
            <AgentLogo of={id} className="size-7" />
          </button>
        ))}
      </div>
      <div className="flex w-56 flex-col p-2">
        <p className="px-2.5 pt-1 pb-2 text-step-11 text-text-2" data-no-translate>
          {NAMES[looking]}
        </p>
        <ul className="h-64 overflow-y-auto">
          {shownModels(status?.[looking].models ?? [], model[looking]).map((item) => {
            const chosen = looking === provider && item.value === model[provider];
            return (
              <li key={item.value}>
                <button
                  type="button"
                  aria-pressed={chosen}
                  onClick={() => {
                    choose(looking);
                    chooseModel(item.value);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-step-12 text-text-1 transition-colors hover:bg-hover",
                    chosen && "font-semibold text-text-0",
                  )}
                >
                  <span className="min-w-0 flex-1 truncate" data-no-translate>
                    {nameOf(item)}
                  </span>
                  {!item.value && <span className="text-step-11 text-text-2">default</span>}
                  {chosen && <Check size={14} weight="bold" aria-hidden className="shrink-0" />}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </Popover>
  );
}
