import { useEffect, useState, type ReactNode } from "react";
import { FilmSlate, Plus } from "@phosphor-icons/react";
import type { Film } from "../../../vite.agent.films";
import type { FinishedVideo } from "../../../vite.agent.library";
import { Button } from "../ui";
import { agentJson, messageOf, useAgentStore } from "./agentStore";
import { openIdea, useIdeaChat } from "./chatStore";
import { tell } from "./ask";
import { newFilm, openFilm } from "./filmActions";
import { VideoCard } from "./VideosPage";

const when = (time: number) =>
  new Date(time).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });

function Shelf({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="glass flex flex-col gap-4 p-6">
      <div className="flex items-center justify-between">
        <h3 className="text-step-13 font-semibold text-text-0">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Where the app opens: the films to work on, the ideas under discussion, the videos already made. */
export function HomePage() {
  const { setPage } = useAgentStore.getState();
  const ideas = useIdeaChat((state) => state.saved);
  const [films, setFilms] = useState<Film[]>([]);
  const [videos, setVideos] = useState<FinishedVideo[]>([]);
  const [error, setError] = useState<string | null>(null);
  const fail = (failure: unknown) => setError(messageOf(failure));

  useEffect(() => {
    agentJson<Film[]>("films").then(setFilms, fail);
    agentJson<FinishedVideo[]>("videos").then(setVideos, fail);
    useIdeaChat.getState().refresh().catch(fail);
  }, []);

  return (
    <div className="h-full overflow-y-auto px-10 py-8">
      <div className="flex flex-col gap-5">
        <h2 className="text-xl font-semibold text-text-0">Home</h2>
        {error && <p className="text-step-12 text-danger-ink">{error}</p>}
        <Shelf
          title="Films in progress"
          action={
            <Button
              variant="primary"
              icon={<Plus size={14} />}
              onClick={() => void newFilm().catch(fail)}
            >
              New film
            </Button>
          }
        >
          {films.length === 0 && <p className="text-step-12 text-text-2">No films yet.</p>}
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
            {films.map(({ name, changed, onDrive }) => (
              <li key={name}>
                <button
                  type="button"
                  onClick={() => void openFilm(name).catch(fail)}
                  className="flex w-full items-center gap-3 rounded-lg bg-bg-1 p-4 text-left transition-colors hover:bg-press"
                >
                  <FilmSlate size={28} aria-hidden className="shrink-0 text-accent-ink" />
                  <span className="min-w-0" data-no-translate>
                    <span className="block truncate text-step-13 font-semibold text-text-0">
                      {name}
                    </span>
                    <span className="block text-step-11 text-text-2">
                      {when(changed)}
                      {onDrive && " · trên Drive"}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Shelf>
        <Shelf
          title="Recent ideas"
          action={<Button onClick={() => setPage("ideas")}>Open the ideas chat</Button>}
        >
          {ideas.length === 0 && <p className="text-step-12 text-text-2">No saved chats yet.</p>}
          <ul className="flex flex-col gap-1">
            {ideas.slice(0, 5).map(({ id, title, updated }) => (
              <li key={id}>
                <button
                  type="button"
                  data-no-translate
                  onClick={() => {
                    setPage("ideas");
                    void openIdea(id).catch(tell);
                  }}
                  className="flex w-full items-center gap-4 rounded-md px-3 py-2 text-left hover:bg-hover"
                >
                  <span className="min-w-0 flex-1 truncate text-step-12 text-text-0">{title}</span>
                  <span className="shrink-0 text-step-11 text-text-2">{when(updated)}</span>
                </button>
              </li>
            ))}
          </ul>
        </Shelf>
        <Shelf
          title="Finished videos"
          action={<Button onClick={() => setPage("videos")}>See all</Button>}
        >
          {videos.length === 0 && (
            <p className="text-step-12 text-text-2">
              No finished video yet. Press Export in Studio and it will show up here.
            </p>
          )}
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4">
            {videos.slice(0, 3).map((video) => (
              <VideoCard key={video.file} video={video} />
            ))}
          </ul>
        </Shelf>
      </div>
    </div>
  );
}
