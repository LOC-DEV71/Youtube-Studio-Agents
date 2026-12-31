import { FileHtml, Note } from "@phosphor-icons/react";
import { useState } from "react";
import { encodePreviewPath } from "../../player/components/thumbnailUtils";
import { buildProjectApiPath } from "../../utils/projectRouting";
import { openFilmName } from "./filmActions";
import { fileKind, type FilmFile } from "./stageScenes";

/** A file of the film as a small picture: itself, a clip playing, sound as waves, or a sheet. */
export function FilePicture({ file }: { file: FilmFile }) {
  const kind = fileKind(file.path);
  const film = openFilmName();
  // Written again, a file keeps its name: the number makes the browser fetch it anew.
  const [seen] = useState(Date.now);
  const address =
    film && buildProjectApiPath(film, `/preview/${encodePreviewPath(file.path)}?seen=${seen}`);
  if (address && kind === "picture") {
    return <img src={address} alt="" className="size-full object-contain" />;
  }
  if (address && kind === "video") {
    return <video src={address} muted autoPlay loop className="size-full object-contain" />;
  }
  if (kind === "sound") {
    return (
      <span className="flex h-full items-center justify-center gap-1" aria-hidden>
        {[40, 75, 55, 95, 65, 100, 50, 85].map((height, index) => (
          <span
            key={index}
            className="hf-stage-wave w-1 rounded-full bg-accent-ink"
            style={{ height: `${height * 0.6}%`, animationDelay: `${index * 70}ms` }}
          />
        ))}
      </span>
    );
  }
  const Icon = kind === "page" || kind === "code" ? FileHtml : Note;
  return (
    <span className="grid size-full place-items-center">
      <Icon size={36} aria-hidden className="text-accent-ink" />
    </span>
  );
}
