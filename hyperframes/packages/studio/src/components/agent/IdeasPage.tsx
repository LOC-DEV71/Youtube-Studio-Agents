import { useEffect, useLayoutEffect } from "react";
import { Button } from "../ui";
import { tell } from "./ask";
import { useChatFilm } from "./chatFilm";
import { describe, describeFilm } from "./describe";
import { newFilm, openFilm, openFilmName } from "./filmActions";
import {
  chatAbout,
  openIdea,
  resumeWork,
  showFilmChat,
  showIdea,
  useFilmChat,
  useIdeaChat,
} from "./chatStore";
import { ChatTools } from "./ChatHistory";
import { Conversation } from "./Conversation";

const STARTERS = [
  "Gợi ý 5 bí ẩn khách nước ngoài thích xem",
  "Tìm hiểu cỗ máy Antikythera, kèm nguồn",
  "Viết kịch bản 30 giây kiểu hồ sơ vụ án",
];

/** Talking a film through before it exists: topics, research, the script. Every chat is kept. */
export function IdeasPage() {
  const { id, running, messages, film } = useIdeaChat();
  const other = useChatFilm((state) => state.other);
  const joined = film !== undefined && film === (other ?? openFilmName());

  useEffect(() => {
    void resumeWork("idea")
      .catch(() => {})
      .then(showIdea)
      .catch(() => {});
  }, []);

  // The chat of its film, which need not be open. Before drawing, so the idea's own does not flash up.
  useLayoutEffect(() => {
    if (film && chatAbout(film)) void showFilmChat().catch(() => {});
  }, [film]);

  return (
    <div className="flex h-full">
      <main className="flex min-w-0 flex-1 justify-center px-6 py-4">
        <div className="flex min-h-0 w-full max-w-6xl flex-col items-center gap-4">
          <header className="flex w-full items-center justify-end gap-3">
            {joined && messages.length > 0 && (
              <p className="min-w-0 flex-1 text-step-12 text-text-2">
                This is the same chat as in the film.
              </p>
            )}
            {messages.length === 0 ? null : film ? (
              <Button variant="primary" onClick={() => void openFilm(film).catch(tell)}>
                Open the film
              </Button>
            ) : (
              <Button
                onClick={() => void newFilm(id).catch(tell)}
                disabled={running || !messages.some(({ from }) => from === "agent")}
              >
                Make this a film
              </Button>
            )}
            <ChatTools chat={useIdeaChat} open={(chosen) => openIdea(chosen).catch(tell)} />
          </header>
          {joined ? (
            <Conversation
              key={`film ${film}`}
              chat={useFilmChat}
              describe={describeFilm}
              empty="Ask about this film, for its title, description or subtitles, or for a change."
              placeholder="For example: write the YouTube description"
              styles="film"
            />
          ) : (
            <Conversation
              key={id}
              chat={useIdeaChat}
              describe={describe}
              greeting="What shall we make today?"
              empty="Ask anything: search the web, analyse, compare, write a script. Nothing in your films is changed here."
              placeholder="Ask anything"
              starters={STARTERS}
            />
          )}
        </div>
      </main>
    </div>
  );
}
