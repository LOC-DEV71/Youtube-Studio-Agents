import { memo, useEffect, useState } from "react";
import {
  ChatCircleDots,
  ClockCounterClockwise,
  GearSix,
  NotePencil,
  X,
} from "@phosphor-icons/react";
import { useDomEditContext } from "../../contexts/DomEditContext";
import { useStudioShellContext } from "../../contexts/StudioContext";
import { usePlayerStore } from "../../player";
import { IconButton, cn } from "../ui";
import { NAMES, stateOf } from "./agentNames";
import { tell } from "./ask";
import { useAgentStore } from "./agentStore";
import { useFilmChat, useIdeaChat, showFilmChat } from "./chatStore";
import { continueIdea, openFilmName } from "./filmActions";
import { ChatList, Conversation } from "./Conversation";

/** What the person is looking at, so "this text" and "here" mean something to the assistant. */
function useFilmContext(): () => Promise<string> {
  const { activeCompPath, waitForPendingDomEditSaves } = useStudioShellContext();
  const { domEditSelection } = useDomEditContext();
  return async () => {
    // The assistant reads the files, so edits still on their way there have to land first.
    await waitForPendingDomEditSaves();
    const time = usePlayerStore.getState().currentTime.toFixed(2);
    const lines = [`Open composition: ${activeCompPath ?? "index.html"}`, `Playhead: ${time}s`];
    if (domEditSelection) {
      const { label, selector, sourceFile } = domEditSelection;
      lines.push(`Selected element: ${label} (${selector ?? "no selector"}) in ${sourceFile}`);
    }
    return lines.join("\n");
  };
}

/** The film's assistant: a round button in the bottom right corner that opens the chat over the editor. */
export const AgentChat = memo(function AgentChat() {
  const { open, provider, status, setOpen, setPage } = useAgentStore();
  const { running, messages, saved } = useFilmChat();
  const [history, setHistory] = useState(false);
  // Just carried over from the Ideas page, and nothing said here yet.
  const last = messages.at(-1);
  const carried = last?.from === "note" && last.detail === "idea";
  const untouched = messages.length === 0 && saved.length === 0;
  const describe = useFilmContext();

  useEffect(() => {
    if (carried) setOpen(true);
  }, [carried, setOpen]);

  const fromIdea = async (id: string) => {
    const { film } = useIdeaChat.getState().saved.find((idea) => idea.id === id) ?? {};
    const chatId = await continueIdea(id, film);
    if (!chatId) return;
    await useFilmChat.getState().load(chatId);
    await useFilmChat.getState().refresh();
    // The idea now knows its film; its own page must not save over that.
    if (useIdeaChat.getState().id === id) await useIdeaChat.getState().load(id);
    setHistory(false);
  };

  // Coming back to a film picks up its last chat.
  useEffect(() => {
    void showFilmChat().catch(() => {});
  }, []);

  return (
    <>
      {open && (
        <section
          data-agent-chat
          aria-label="AI assistant"
          onKeyDown={(event) => {
            // Typing here must not reach the editor's one-key shortcuts.
            event.stopPropagation();
            if (event.key === "Escape") setOpen(false);
          }}
          className="fixed bottom-20 right-4 z-60 flex h-[min(600px,calc(100vh-112px))] w-[380px] max-w-[calc(100vw-32px)] flex-col gap-3 rounded-3xl border border-border-strong bg-raised p-4 shadow-2xl"
        >
          <header className="flex items-center gap-1">
            <div className="min-w-0 flex-1 px-1">
              <h2 className="text-step-12 font-semibold text-text-0">AI assistant</h2>
              <p className="text-step-11 text-text-2">
                <span data-no-translate>{NAMES[provider]}</span>{" "}
                <span>{stateOf(status?.[provider])}</span>
              </p>
            </div>
            <IconButton
              aria-label="New chat"
              title="New chat"
              icon={<NotePencil size={16} />}
              onClick={() => {
                useFilmChat.getState().newChat();
                setHistory(false);
              }}
              disabled={running || messages.length === 0}
            />
            <IconButton
              aria-label="Saved chats"
              title="Saved chats"
              aria-pressed={history}
              icon={<ClockCounterClockwise size={16} />}
              onClick={() => setHistory(!history)}
            />
            <IconButton
              aria-label="Settings"
              title="Settings"
              icon={<GearSix size={16} />}
              onClick={() => setPage("settings")}
            />
            <IconButton
              aria-label="Close the chat"
              icon={<X size={16} />}
              onClick={() => setOpen(false)}
            />
          </header>
          {history ? (
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
              <h3 className="px-2 text-step-12 font-semibold text-text-1">This film</h3>
              <ChatList
                chat={useFilmChat}
                open={(id) =>
                  useFilmChat
                    .getState()
                    .load(id)
                    .then(() => setHistory(false))
                }
              />
              <h3 className="px-2 pt-2 text-step-12 font-semibold text-text-1">
                From the Ideas page
              </h3>
              <ChatList
                chat={useIdeaChat}
                without={openFilmName()}
                open={(id) => fromIdea(id).catch(tell)}
              />
            </div>
          ) : (
            <Conversation
              key={carried ? "carried" : "chat"}
              styles={carried || untouched ? "new film" : "film"}
              startWith={carried ? "Dựng phim theo ý tưởng này" : ""}
              chat={useFilmChat}
              describe={describe}
              empty="Say what to change in the video. The assistant edits the files of this project only."
              placeholder="For example: at 0:12 make the text bigger"
            />
          )}
        </section>
      )}
      <button
        type="button"
        aria-label="AI assistant"
        title="AI assistant"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={cn(
          "fixed bottom-4 right-4 z-60 grid size-12 place-items-center rounded-full bg-accent text-on-accent shadow-lg",
          "outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
          running && "animate-pulse",
        )}
      >
        {open ? <X size={22} /> : <ChatCircleDots size={24} weight="fill" />}
      </button>
    </>
  );
});
