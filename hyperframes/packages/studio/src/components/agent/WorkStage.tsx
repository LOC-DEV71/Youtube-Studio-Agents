import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePlayerStore } from "../../player";
import { useAgentStore } from "./agentStore";
import "./boardStore";
import { useFilmChat } from "./chatStore";
import { FilePicture } from "./FilePicture";
import { openFilmName } from "./filmActions";
import { Board, Crew, Drops } from "./StageCrew";
import { assetsRect, previewRect, rectOf, type Rect } from "./stageRects";
import { queueScene, sceneText, type FilmFile, type Scene } from "./stageScenes";

const HOLD_MS = 900;
const FLY_MS = 620;
const GLOW_MS = 900;
/** The film reloads after a change and lists its clips a moment later. */
const SETTLE_MS = 200;

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** The changes the server saw in this film, and the clips that turned up on the timeline. */
function useScenes(): { scene: Scene | null; played: number; next: () => void } {
  const [played, setPlayed] = useState(0);
  const [waiting, setWaiting] = useState<Scene[]>([]);
  const add = useCallback((scene: Scene) => setWaiting((old) => queueScene(old, scene)), []);

  useEffect(() => {
    const hot = import.meta.hot;
    if (!hot) return;
    const onFile = ({ film, path, isNew }: FilmFile & { film: string }) => {
      if (film !== openFilmName()) return;
      add(path === "index.html" ? { kind: "edit" } : { kind: "files", files: [{ path, isNew }] });
    };
    hot.on("hf:film-file", onFile);
    return () => hot.off("hf:film-file", onFile);
  }, [add]);

  useEffect(() => {
    const keyOf = (element: { key?: string; id: string }) => element.key ?? element.id;
    const known = new Set(usePlayerStore.getState().elements.map(keyOf));
    let settle: ReturnType<typeof setTimeout> | undefined;
    const look = () => {
      const { elements, isPlaying, requestSeek } = usePlayerStore.getState();
      const fresh = elements.filter((element) => !known.has(keyOf(element)));
      if (!fresh.length) return;
      for (const element of fresh) known.add(keyOf(element));
      add({
        kind: "clips",
        clips: fresh.map((element) => ({
          key: keyOf(element),
          label: element.label ?? element.id,
          start: element.start,
        })),
      });
      // Shows the part just made, unless the person is watching something.
      const [first] = fresh;
      if (!isPlaying) requestSeek(first.start + Math.min(1, first.duration / 2));
    };
    const stop = usePlayerStore.subscribe((state, before) => {
      if (state.elements === before.elements) return;
      clearTimeout(settle);
      settle = setTimeout(look, SETTLE_MS);
    });
    return () => {
      stop();
      clearTimeout(settle);
    };
  }, [add]);

  const next = () => {
    setWaiting(([, ...rest]) => rest);
    setPlayed((count) => count + 1);
  };
  return { scene: waiting[0] ?? null, played, next };
}

/** New files: a card shows the last one, then flies to the tab it is listed in. A change of the film: its picture lights up. */
function ScenePlay({ scene, onEnd }: { scene: Scene; onEnd: () => void }) {
  const card = useRef<HTMLDivElement>(null);
  const end = useRef(onEnd);
  end.current = onEnd;
  const [glow, setGlow] = useState<Rect | null>(null);
  // While the film is empty the table shows every new thing itself.
  const [showCard] = useState(
    () => scene.kind === "files" && usePlayerStore.getState().elements.length > 0,
  );

  useEffect(() => {
    let here = true;
    const play = async () => {
      if (showCard) {
        await wait(HOLD_MS);
        const [target, from] = [assetsRect(), rectOf(card.current)];
        if (!here) return;
        if (target && from) {
          const x = target.left + target.width / 2 - (from.left + from.width / 2);
          const y = target.top + target.height / 2 - (from.top + from.height / 2);
          card.current?.animate(
            [
              { transform: "translate(0, 0) scale(1)", opacity: 1 },
              { transform: `translate(${x * 0.5}px, ${y * 0.5 - 40}px) scale(0.6)`, opacity: 1 },
              { transform: `translate(${x}px, ${y}px) scale(0.12)`, opacity: 0 },
            ],
            { duration: FLY_MS, easing: "cubic-bezier(.5,0,.3,1)", fill: "forwards" },
          );
          await wait(FLY_MS);
        }
      }
      if (!here) return;
      setGlow(scene.kind === "edit" ? previewRect() : assetsRect());
      await wait(GLOW_MS);
      if (here) end.current();
    };
    void play();
    return () => {
      here = false;
    };
  }, [scene, showCard]);

  const stage = previewRect();
  return (
    <>
      {showCard && stage && scene.kind === "files" && (
        <div className="fixed flex items-end justify-end p-3" style={{ ...stage }}>
          <div
            ref={card}
            className="hf-stage-card w-44 overflow-hidden rounded-xl border border-accent-ink bg-raised shadow-2xl"
          >
            <div className="h-24 bg-hover p-1.5">
              <FilePicture file={scene.files[scene.files.length - 1]} />
            </div>
            <p className="truncate px-2 py-1 text-center text-step-12 text-text-0">
              {sceneText(scene)}
            </p>
          </div>
        </div>
      )}
      {glow && (
        <div
          className="hf-stage-glow fixed rounded-md border-2 border-accent-ink"
          style={{
            left: glow.left - 4,
            top: glow.top - 4,
            width: glow.width + 8,
            height: glow.height + 8,
          }}
        />
      )}
    </>
  );
}

function Stage() {
  const { scene, played, next } = useScenes();
  return createPortal(
    // Only to look at: every click goes through to Studio.
    <div data-no-translate aria-hidden className="pointer-events-none fixed inset-0 z-50">
      <Board />
      {scene?.kind === "clips" && <Drops key={played} clips={scene.clips} onEnd={next} />}
      {scene && scene.kind !== "clips" && <ScenePlay key={played} scene={scene} onEnd={next} />}
      <Crew />
    </div>,
    document.body,
  );
}

/** While the assistants work on the open film, plays what they do over the editor. */
export function WorkStage() {
  const running = useFilmChat((state) => state.running);
  const page = useAgentStore((state) => state.page);
  return running && page === "studio" ? <Stage /> : null;
}
