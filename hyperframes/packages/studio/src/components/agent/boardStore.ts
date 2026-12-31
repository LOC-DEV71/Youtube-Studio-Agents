import { create } from "zustand";
import { openFilmName } from "./filmActions";
import { useFilmChat } from "./chatStore";
import type { FilmFile } from "./stageScenes";

/** Everything the assistants made since the last request, in the order it came. */
export const useBoard = create<{ since: number; files: FilmFile[] }>(() => ({
  since: 0,
  files: [],
}));

// Listens from the start, so looking at another page in between loses nothing.
import.meta.hot?.on("hf:film-file", ({ film, path, isNew }: FilmFile & { film: string }) => {
  const since = useFilmChat.getState().work?.since;
  if (!since || film !== openFilmName() || path === "index.html") return;
  useBoard.setState((old) => ({
    since,
    files: [
      ...(old.since === since ? old.files : []).filter((file) => file.path !== path),
      { path, isNew },
    ],
  }));
});
