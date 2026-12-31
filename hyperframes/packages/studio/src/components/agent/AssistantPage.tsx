import { useEffect } from "react";
import { TEAM } from "../../../vite.agent.team";
import { X } from "@phosphor-icons/react";
import { Button, IconButton, cn } from "../ui";
import { AgentLogo } from "./AgentLogo";
import { NAMES } from "./agentNames";
import { useAgentStore, type AgentProvider } from "./agentStore";
import { tell } from "./ask";
import { showHelperChat, useChatBusy, useFilmChat, useHelperChat } from "./chatStore";
import { useChatFilm } from "./chatFilm";
import { dropOrder, goOn, useOrders } from "./orders";
import { ChatTools } from "./ChatHistory";
import { Conversation } from "./Conversation";
import { openFilm, openFilmName } from "./filmActions";

const STARTERS = [
  "Có phim nào đang làm dở không?",
  "Chạy tiếp phim đang dở gần nhất",
  "Hôm nay nên làm gì trước?",
];
const describe = () => {
  const film = openFilmName();
  const waiting = useOrders.getState().waiting.map((order) => order.film);
  return [
    film && `Film open in Studio: ${film}`,
    waiting.length > 0 && `Orders waiting their turn: ${waiting.join(", ")}`,
  ]
    .filter(Boolean)
    .join("\n");
};

/** Who answers: the logos of the desktop's dock. */
function Who() {
  const { provider, choose } = useAgentStore();
  const busy = useChatBusy(useHelperChat);
  const members: AgentProvider[] = [...TEAM];
  if (!members.includes(provider)) members.push(provider);
  return (
    <div role="radiogroup" aria-label="Trợ lý" className="glass flex shrink-0 gap-1 p-1.5">
      {members.map((of) => (
        <button
          key={of}
          type="button"
          role="radio"
          aria-checked={of === provider}
          disabled={busy}
          onClick={() => choose(of)}
          className={cn(
            "flex items-center gap-2.5 rounded-2xl px-3 py-2 text-step-12 text-text-0 transition-colors hover:bg-hover",
            of === provider ? "bg-press font-semibold" : busy && "opacity-50",
          )}
        >
          <AgentLogo of={of} className="size-8 rounded-[9px]" />
          {NAMES[of]}
        </button>
      ))}
    </div>
  );
}

/** What the films' assistants do on the secretary's word, and what comes after. */
function Desk() {
  const { waiting, paused } = useOrders();
  const running = useFilmChat((state) => state.running);
  const other = useChatFilm((state) => state.other);
  const film = other ?? openFilmName();
  if (!running && !waiting.length) return null;
  return (
    <div
      data-no-translate
      className="glass flex w-full flex-wrap items-center gap-2 px-4 py-2 text-step-12 text-text-1"
    >
      {running && film && (
        <button
          type="button"
          onClick={() => void openFilm(film).catch(tell)}
          title="Mở phim này trong Studio"
          className="flex items-center gap-2 rounded-full bg-press px-3 py-1.5 text-text-0"
        >
          <span
            aria-hidden
            className="size-3 animate-spin rounded-full border-2 border-border-strong border-t-accent-ink"
          />
          Đang làm: {film}
        </button>
      )}
      {waiting.map((order, at) => (
        <span
          key={`${at}-${order.film}`}
          title={order.request}
          className="flex items-center gap-1 rounded-full bg-hover py-0.5 pr-1 pl-3"
        >
          Chờ: {order.film}
          <IconButton
            size="sm"
            aria-label={`Bỏ việc chờ của ${order.film}`}
            title="Bỏ"
            icon={<X size={12} />}
            onClick={() => dropOrder(at)}
          />
        </span>
      ))}
      {paused && waiting.length > 0 && (
        <Button size="sm" onClick={goOn}>
          Việc trước bị lỗi. Chạy tiếp
        </Button>
      )}
    </div>
  );
}

/** Kaori, the person's secretary: its chats belong to no film and no idea. */
export function AssistantPage() {
  const id = useHelperChat((state) => state.id);

  useEffect(() => void showHelperChat().catch(() => {}), []);

  return (
    <div className="flex h-full">
      <main className="flex min-w-0 flex-1 justify-center px-6 py-4">
        <div className="flex min-h-0 w-full max-w-6xl flex-col items-center gap-4">
          <header className="flex w-full items-center gap-2">
            <Who />
            <span className="flex-1" />
            <ChatTools
              chat={useHelperChat}
              open={(chosen) => useHelperChat.getState().load(chosen).catch(tell)}
            />
          </header>
          <Desk />
          <Conversation
            key={id}
            chat={useHelperChat}
            describe={describe}
            greeting="Kaori nghe đây, cần gì nè?"
            empty="Kaori nắm hết các phim: hỏi phim nào còn dở, bảo chạy tiếp, hoặc nhờ việc khác."
            placeholder="Nhắn Kaori"
            starters={STARTERS}
          />
        </div>
      </main>
    </div>
  );
}
