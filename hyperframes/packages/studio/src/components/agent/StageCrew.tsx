import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { toVietnamese } from "../../i18n/dictionary";
import { usePlayerStore } from "../../player";
import { cn } from "../ui";
import { NAMES } from "./agentNames";
import type { AgentProvider } from "./agentStore";
import { useBoard } from "./boardStore";
import { useFilmChat } from "./chatStore";
import { crewOf, drift, placeOf, type Member } from "./crew";
import { FilePicture } from "./FilePicture";
import { assetsRect, clipOf, previewRect, rectFor, rectOf, type Rect } from "./stageRects";
import { draftText, fileKind, type NewClip } from "./stageScenes";

const STROLL_MS = 1500;
/** With no sign of life for this long the pointers stand still: they never pretend. */
const STILL_MS = 25_000;
const DROP_MS = 1150;
const MAX_DROPS = 14;
const MAX_TILES = 24;

/** A mouse pointer in the assistant's own colour, with its name. */
function Pointer({ of, text }: { of: AgentProvider; text?: string }) {
  return (
    <span className="hf-crew flex items-start" data-crew={of}>
      <svg viewBox="0 0 20 22" className="hf-crew-arrow h-5.5 w-5 shrink-0" aria-hidden>
        <path d="M2 1.5 17.5 12l-7 1.2L7 19.8z" />
      </svg>
      <span className="hf-crew-name mt-3.5 -ml-1 flex max-w-64 flex-col rounded-lg px-2 py-0.5 shadow-lg">
        <span className="text-step-12 leading-4 font-semibold">{NAMES[of]}</span>
        {text && <span className="truncate text-step-11 leading-4">{text}</span>}
      </span>
    </span>
  );
}

function stepText({ step }: Member): string {
  if (!step) return "đang soạn…";
  const name = toVietnamese(step.text) ?? step.text;
  // A command as the computer reads it says nothing to a person.
  const detail = step.text === "Command" ? "" : step.detail;
  return detail ? `${name}: ${detail}` : name;
}

function useCrew(): { crew: Member[]; still: boolean } {
  const { work, messages } = useFilmChat();
  const heard = useRef(new Map<number, number>());
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), STROLL_MS);
    return () => clearInterval(timer);
  }, []);
  for (const { id } of messages) if (!heard.current.has(id)) heard.current.set(id, Date.now());
  if (!work) return { crew: [], still: true };
  return { crew: crewOf(work, messages, heard.current, now), still: now - work.news > STILL_MS };
}

/** Each assistant's pointer, strolling where its present step happens. */
export function Crew() {
  const { crew, still } = useCrew();
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (still) return;
    const timer = setInterval(() => setTurn((count) => count + 1), STROLL_MS);
    return () => clearInterval(timer);
  }, [still]);
  const checking = crew.some(({ step }) => step?.text === "check_film");
  const preview = checking && !still ? previewRect() : null;
  return (
    <>
      {preview && (
        <div className="fixed overflow-hidden" style={{ ...preview }}>
          <div className="hf-stage-scan absolute inset-y-0 w-24" />
        </div>
      )}
      {crew.map((member, index) => {
        const rect = rectFor(placeOf(member.step?.text));
        if (!rect) return null;
        const seed = turn + index * 40;
        const x = rect.left + rect.width * (0.1 + drift(seed) * 0.6);
        const y = rect.top + rect.height * (0.15 + drift(seed + 0.5) * 0.6);
        return (
          <div
            key={member.provider}
            className={cn("hf-crew-walk fixed top-0 left-0", still && "opacity-60")}
            style={{ transform: `translate(${x}px, ${y}px)` }}
          >
            <Pointer of={member.provider} text={still ? "đang chờ…" : stepText(member)} />
          </div>
        );
      })}
    </>
  );
}

/** While the film is still empty, what was made so far lies on a table in its place and grows. */
export function Board() {
  const since = useFilmChat(({ work }) => work?.since);
  const board = useBoard();
  const empty = usePlayerStore(({ elements }) => elements.length === 0);
  const stage = previewRect();
  if (!empty || !stage || board.since !== since) return null;
  const things = board.files.filter(({ path }) =>
    ["picture", "video", "sound"].includes(fileKind(path)),
  );
  if (!things.length) return null;
  const shown = things.slice(-MAX_TILES);
  const across = Math.max(2, Math.ceil(Math.sqrt(shown.length * 1.2)));
  return (
    <div className="fixed flex flex-col gap-1.5 overflow-hidden bg-raised p-2" style={{ ...stage }}>
      <div
        className="grid min-h-0 flex-1 gap-1.5"
        style={{
          gridTemplateColumns: `repeat(${across}, minmax(0, 1fr))`,
          gridAutoRows: "minmax(0, 1fr)",
        }}
      >
        {shown.map((file) => (
          <div key={file.path} className="hf-stage-card overflow-hidden rounded-md bg-hover">
            <FilePicture file={file} />
          </div>
        ))}
      </div>
      <p className="text-center text-step-12 text-text-0">{draftText(board.files)}</p>
    </div>
  );
}

/** One new clip: a pointer brings it from the material, lets go, and pulls it out to its length. */
function Drop({
  clip,
  from,
  delay,
  by,
}: {
  clip: NewClip;
  from: Rect;
  delay: number;
  by: AgentProvider;
}) {
  const pointer = useRef<HTMLDivElement>(null);
  const load = useRef<HTMLSpanElement>(null);
  const [box, setBox] = useState<Rect | null>(null);
  useLayoutEffect(() => {
    const element = clipOf(clip.key);
    const to = rectOf(element);
    if (!element || !to) return;
    setBox(to);
    const right = Math.min(to.left + to.width, window.innerWidth - 40);
    const y = to.top + to.height / 2;
    const at = (x: number, top: number) => `translate(${x}px, ${top}px)`;
    const timing = { duration: DROP_MS, delay, fill: "both" } as const;
    const running = [
      pointer.current?.animate(
        [
          { transform: at(from.left + from.width / 2, from.top + 12), opacity: 0 },
          { opacity: 1, offset: 0.08 },
          { transform: at(to.left, y), opacity: 1, offset: 0.55, easing: "ease-in-out" },
          { transform: at(right, y), opacity: 1, offset: 0.92 },
          { transform: at(right, y + 14), opacity: 0 },
        ],
        { ...timing, easing: "ease-in-out" },
      ),
      load.current?.animate([{ opacity: 1 }, { opacity: 1, offset: 0.55 }, { opacity: 0 }], timing),
      // The clip itself is there already: it is only uncovered as the pointer passes.
      element.animate([{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }], {
        duration: DROP_MS * 0.37,
        delay: delay + DROP_MS * 0.55,
        fill: "backwards",
        easing: "ease-in-out",
      }),
    ];
    return () => running.forEach((one) => one?.cancel());
  }, [clip.key, delay, from]);
  return (
    <>
      <div ref={pointer} className="fixed top-0 left-0 opacity-0">
        <Pointer of={by} />
        <span
          ref={load}
          className="hf-crew hf-crew-load absolute top-9 left-3 block max-w-40 truncate rounded px-2 py-1 text-step-11"
          data-crew={by}
        >
          {clip.label}
        </span>
      </div>
      {box && (
        <div
          className="hf-crew hf-crew-box fixed rounded-sm"
          data-crew={by}
          style={{ ...box, animationDelay: `${delay + DROP_MS * 0.55}ms` }}
        />
      )}
    </>
  );
}

/** New clips on the timeline, set down one after another by the assistants at work. */
export function Drops({ clips, onEnd }: { clips: NewClip[]; onEnd: () => void }) {
  const { crew } = useCrew();
  const [team] = useState(() => crew.map(({ provider }) => provider));
  const [from] = useState(() => assetsRect() ?? previewRect());
  const [shown] = useState(() => clips.filter(({ key }) => clipOf(key)).slice(0, MAX_DROPS));
  const gap = Math.max(110, 260 - shown.length * 12);
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const length = shown.length && !calm ? DROP_MS + gap * shown.length + 500 : 0;
    const timer = setTimeout(() => end.current(), length);
    return () => clearTimeout(timer);
  }, [shown, gap]);
  if (!from || !team.length || matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
  return shown.map((clip, index) => (
    <Drop key={clip.key} clip={clip} from={from} delay={index * gap} by={team[0]} />
  ));
}
