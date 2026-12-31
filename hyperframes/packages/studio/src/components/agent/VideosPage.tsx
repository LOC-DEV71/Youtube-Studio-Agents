import { useEffect, useState } from "react";
import { GoogleDriveLogo, Play } from "@phosphor-icons/react";
import type { FinishedVideo } from "../../../vite.agent.library";
import { Button } from "../ui";
import { agentJson, messageOf, openInChrome } from "./agentStore";
import { tell } from "./ask";
import { openFilm } from "./filmActions";

/** Clicking the picture opens the film it came from; Watch plays it here. */
export function VideoCard({
  video: { file, bytes, made, film, drive, away },
}: {
  video: FinishedVideo;
}) {
  const [watching, setWatching] = useState(false);
  const onDrive = () =>
    agentJson(`drive/open?${new URLSearchParams({ film: film ?? "" })}`, {
      method: "POST",
      body: JSON.stringify({ video: file }),
    }).catch(tell);
  const player = away ? (
    <span className="grid aspect-video w-full place-items-center bg-bg-2">
      <GoogleDriveLogo size={40} aria-hidden className="text-text-2" />
    </span>
  ) : (
    <video
      key={String(watching)}
      controls={watching}
      autoPlay={watching}
      preload="metadata"
      src={`/api/agent/video/${encodeURIComponent(file)}`}
      className="aspect-video w-full bg-black"
    />
  );
  return (
    <li className="overflow-hidden rounded-lg bg-bg-1">
      {watching ? (
        player
      ) : (
        <button
          type="button"
          aria-label={away ? "Watch on Google Drive" : film ? "Open in Studio" : "Watch"}
          title={away ? "Watch on Google Drive" : film ? "Open in Studio" : "Watch"}
          onClick={() =>
            away ? void onDrive() : film ? void openFilm(film).catch(tell) : setWatching(true)
          }
          className="block w-full cursor-pointer"
        >
          {player}
        </button>
      )}
      <div className="flex flex-col gap-2 p-3">
        <p className="truncate text-step-12 text-text-0" title={file} data-no-translate>
          {file}
        </p>
        <p className="text-step-11 text-text-2" data-no-translate>
          {new Date(made).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" })}
          {" · "}
          {(bytes / 1024 / 1024).toFixed(1)} MB
          {drive && (away ? " · chỉ còn trên Drive" : " · có trên Drive")}
        </p>
        <div className="flex flex-wrap gap-2">
          {!watching && !away && (
            <Button size="sm" icon={<Play size={14} />} onClick={() => setWatching(true)}>
              Watch
            </Button>
          )}
          {drive && (
            <Button size="sm" icon={<GoogleDriveLogo size={14} />} onClick={() => void onDrive()}>
              Watch on Google Drive
            </Button>
          )}
          {!away && (
            <Button
              size="sm"
              onClick={() =>
                void agentJson(`reveal/${encodeURIComponent(file)}`, { method: "POST" })
              }
            >
              Show in folder
            </Button>
          )}
          <Button size="sm" onClick={() => openInChrome("youtube")}>
            Open YouTube upload page
          </Button>
        </div>
      </div>
    </li>
  );
}

/** Every film exported from Studio, newest first, to watch again or take to YouTube. */
export function VideosPage() {
  const [videos, setVideos] = useState<FinishedVideo[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    agentJson<FinishedVideo[]>("videos").then(setVideos, (failure) => setError(messageOf(failure)));
  }, []);

  return (
    <div className="h-full overflow-y-auto px-10 py-8">
      <h2 className="mb-6 text-xl font-semibold text-text-0">Finished videos</h2>
      {error && <p className="text-step-12 text-danger-ink">{error}</p>}
      {videos?.length === 0 && (
        <p className="text-step-12 text-text-2">
          No finished video yet. Press Export in Studio and it will show up here.
        </p>
      )}
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-6">
        {videos?.map((video) => (
          <VideoCard key={video.file} video={video} />
        ))}
      </ul>
    </div>
  );
}
