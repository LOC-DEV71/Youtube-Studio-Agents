import { readdirSync, realpathSync } from "node:fs";
import { join, relative, sep } from "node:path";

/** The watched project that owns `filePath`, nearest root first when projects nest. */
export function previewChangeOwner(
  watchedProjects: ReadonlyMap<string, string>,
  filePath: string,
): { projectDir: string; projectId: string } | null {
  const owner = [...watchedProjects]
    .sort(([left], [right]) => right.length - left.length)
    .find(([dir]) => filePath.startsWith(dir + sep));
  return owner ? { projectDir: owner[0], projectId: owner[1] } : null;
}

/**
 * Studio's own files below `.hyperframes/`: locks, backups, history. Some live for milliseconds, and
 * watching one as it goes fails on Windows. The two manifests directly inside stay watched.
 * Its caches too: they are written while a film opens, and each one told would load the film again.
 */
export const isStudioWorkFile = (path: string): boolean =>
  /[\\/]\.hyperframes[\\/](?:video-state-lock$|[^\\/]+[\\/])/.test(path) ||
  /[\\/]\.(?:waveform-cache|transcode-cache|thumbnails)(?:[\\/]|$)/.test(path);

/** A file of the film itself, by its path inside the film: none of Studio's own hidden folders. */
export function filmFile(projectDir: string, filePath: string): string | null {
  const path = relative(projectDir, filePath).split(sep).join("/");
  return !path || path.split("/").some((part) => part.startsWith(".")) ? null : path;
}

/** By its real folder, as changes are told: the project this server was started for first, then the linked ones. */
export function projectsToWatch(
  dataDir: string,
  previewed?: { id: string; dir: string },
): Map<string, string> {
  const watched = new Map<string, string>();
  const add = (id: string, dir: string) => {
    try {
      const real = realpathSync(dir);
      if (!watched.has(real)) watched.set(real, id);
    } catch {
      /* a link to nowhere */
    }
  };
  if (previewed) add(previewed.id, previewed.dir);
  try {
    for (const id of readdirSync(dataDir)) if (id !== previewed?.id) add(id, join(dataDir, id));
  } catch {
    /* dataDir doesn't exist yet */
  }
  return watched;
}
