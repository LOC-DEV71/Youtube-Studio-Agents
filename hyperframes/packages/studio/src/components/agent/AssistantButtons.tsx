import { useEffect } from "react";
import { Microphone, Sparkle, X } from "@phosphor-icons/react";
import { IconButton, cn } from "../ui";
import { useAgentStore } from "./agentStore";
import { startCircle, toggleListening, useAssistant } from "./assistantStore";
import { windowCan } from "./appWindow";
import { useHelperChat } from "./chatStore";
import { runOrders } from "./orders";
import { CircleAsk } from "./CircleAsk";
import { NAV_BUTTON, NAV_CHOSEN } from "./navStyle";

/** What is being understood, at the top like on the desktop. */
function Island() {
  const { listening, words, level, trouble } = useAssistant();
  if (!listening && !trouble) return null;
  return (
    <div
      data-no-translate
      data-agent-chat
      role="status"
      className="floating-glass listening-island"
    >
      <span className="listening-waves" aria-hidden>
        {[0.55, 1, 0.75].map((share) => (
          <span key={share} style={{ height: `${4 + 16 * share * level}px` }} />
        ))}
      </span>
      <span className="line-clamp-2 min-w-0">{trouble ?? (words || "Đang nghe, nói đi…")}</span>
      {listening && (
        <IconButton
          size="sm"
          aria-label="Dừng nghe"
          title="Dừng nghe"
          icon={<X size={14} />}
          onClick={toggleListening}
        />
      )}
    </div>
  );
}

/** Kaori, the person's secretary, first in the bar of pages: its page, circling something, and speaking. */
export function AssistantButtons({ narrow }: { narrow: boolean }) {
  const { page, choose, setPage } = useAgentStore();
  const { unread, listening } = useAssistant();
  const working = useHelperChat((state) => state.running);
  const here = page === "assistant";

  useEffect(runOrders, []);
  useEffect(() => {
    if (here) useAssistant.setState({ unread: false });
  }, [here]);
  useEffect(
    () =>
      useHelperChat.subscribe((now, before) => {
        if (before.running && !now.running && useAgentStore.getState().page !== "assistant")
          useAssistant.setState({ unread: true });
      }),
    [],
  );

  const small = cn(NAV_BUTTON, "justify-center", !narrow && "flex-1 gap-2 px-1 text-step-12");
  return (
    <div data-no-translate data-agent-chat className="flex flex-col gap-1">
      <Island />
      <CircleAsk
        onChosen={(of) => {
          if (!working) choose(of);
          setPage("assistant");
        }}
      />
      <button
        type="button"
        aria-label="Thư ký Kaori"
        title={narrow ? "Thư ký Kaori" : undefined}
        aria-current={here ? "page" : undefined}
        onClick={() => setPage("assistant")}
        className={cn(NAV_BUTTON, "relative", narrow && "justify-center", here && NAV_CHOSEN)}
      >
        <Sparkle
          size={20}
          weight="fill"
          aria-hidden
          className={cn("shrink-0", working && "animate-pulse")}
        />
        {!narrow && <span className="flex-1">Thư ký Kaori</span>}
        {unread && <span className={cn("assistant-dot", narrow && "absolute right-1 top-1")} />}
      </button>
      <div className={cn("flex", narrow ? "flex-col gap-1" : "gap-1")}>
        {windowCan("look") && (
          <button
            type="button"
            aria-label="Khoanh để hỏi"
            title="Khoanh một chỗ trong app để hỏi"
            onClick={startCircle}
            className={small}
          >
            <span className="circle-sign" aria-hidden>
              ?
            </span>
            {!narrow && <span>Khoanh</span>}
          </button>
        )}
        {windowCan("hear") && (
          <button
            type="button"
            aria-label="Nói với Kaori"
            title={listening ? "Dừng nghe" : "Nói với Kaori"}
            aria-pressed={listening}
            onClick={() => {
              if (!listening) setPage("assistant");
              toggleListening();
            }}
            className={cn(small, listening && "text-accent-ink")}
          >
            <Microphone size={20} weight={listening ? "fill" : "regular"} aria-hidden />
            {!narrow && <span>Nói</span>}
          </button>
        )}
      </div>
    </div>
  );
}
