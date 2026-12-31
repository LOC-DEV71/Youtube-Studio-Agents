import { useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { TEAM } from "../../../vite.agent.team";
import { AgentLogo } from "./AgentLogo";
import { NAMES } from "./agentNames";
import { useAgentStore, type AgentProvider } from "./agentStore";
import { useAssistant } from "./assistantStore";

interface Part {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
/** People circle tightly. */
const ROOM = 6;
/** Less than this was only a click. */
const LEAST = 14;
const BAR_HEIGHT = 56;

function cut(image: HTMLImageElement, part: Part): string {
  const scale = image.naturalWidth / image.clientWidth;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round((part.right - part.left) * scale);
  canvas.height = Math.round((part.bottom - part.top) * scale);
  canvas.getContext("2d")?.drawImage(image, -part.left * scale, -part.top * scale);
  return canvas.toDataURL("image/jpeg", 0.92);
}

function Paper({ shot, onChosen }: { shot: string; onChosen: (of: AgentProvider) => void }) {
  const image = useRef<HTMLImageElement>(null);
  const [line, setLine] = useState<[number, number][]>([]);
  const [part, setPart] = useState<Part | null>(null);
  const { provider, status } = useAgentStore();
  const drawing = line.length > 0;
  const signedIn = TEAM.filter((member) => status?.[member].signedIn);
  const choices: AgentProvider[] = [provider, ...signedIn.filter((member) => member !== provider)];
  const close = () => useAssistant.setState({ shot: null });

  const follow = ({ clientX, clientY }: PointerEvent, start: Part | null) => {
    const x = Math.min(Math.max(clientX, 0), window.innerWidth);
    const y = Math.min(Math.max(clientY, 0), window.innerHeight);
    setLine((points) => (start ? [...points, [x, y]] : [[x, y]]));
    const { left, top, right, bottom } = start ?? { left: x, top: y, right: x, bottom: y };
    setPart({
      left: Math.min(left, x),
      top: Math.min(top, y),
      right: Math.max(right, x),
      bottom: Math.max(bottom, y),
    });
  };
  const end = () => {
    if (!drawing || !part) return;
    setLine([]);
    const { left, top, right, bottom } = part;
    if (right - left < LEAST && bottom - top < LEAST) return setPart(null);
    setPart({
      left: Math.max(0, left - ROOM),
      top: Math.max(0, top - ROOM),
      right: Math.min(window.innerWidth, right + ROOM),
      bottom: Math.min(window.innerHeight, bottom + ROOM),
    });
  };
  const choose = (of: AgentProvider) => {
    if (!image.current || !part) return;
    useAssistant.setState({ picture: cut(image.current, part), shot: null });
    onChosen(of);
  };

  const below = part ? part.bottom + 12 : 0;
  const above = part ? part.top - 12 - BAR_HEIGHT : 0;
  const barTop =
    below + BAR_HEIGHT < window.innerHeight - 12
      ? below
      : above > 12
        ? above
        : window.innerHeight - BAR_HEIGHT - 24;
  return (
    <div
      ref={(element) => {
        if (element && !element.contains(document.activeElement)) element.focus();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Khoanh để hỏi"
      tabIndex={-1}
      data-no-translate
      className="circle-ask"
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") close();
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        close();
      }}
      onPointerDown={(event) => {
        if (event.button !== 0 || (event.target as Element).closest("button")) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        follow(event, null);
      }}
      onPointerMove={(event) => drawing && follow(event, part)}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <img ref={image} src={shot} alt="" draggable={false} />
      {part ? (
        <div
          className="circle-hole"
          style={{
            left: part.left,
            top: part.top,
            width: part.right - part.left,
            height: part.bottom - part.top,
          }}
        />
      ) : (
        <div className="circle-shade" />
      )}
      {drawing && (
        <svg className="circle-line" aria-hidden>
          <polyline points={line.map((point) => point.join()).join(" ")} />
        </svg>
      )}
      {!part && <p className="floating-glass circle-hint">Khoanh chỗ muốn hỏi · Esc để thoát</p>}
      {part && !drawing && (
        <div
          className="floating-glass circle-choices"
          style={{
            top: barTop,
            left: `clamp(250px, ${(part.left + part.right) / 2}px, 100vw - 250px)`,
          }}
        >
          {choices.map((of, at) => (
            <button
              key={of}
              type="button"
              autoFocus={at === 0}
              onClick={() => choose(of)}
              className="flex items-center gap-2 rounded-xl px-3 py-2 text-step-12 font-semibold text-text-0 hover:bg-hover"
            >
              <AgentLogo of={of} />
              Hỏi {NAMES[of]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Circle something in the app and ask about it. The window stands still meanwhile. */
export function CircleAsk({ onChosen }: { onChosen: (of: AgentProvider) => void }) {
  const shot = useAssistant((state) => state.shot);
  return shot && createPortal(<Paper shot={shot} onChosen={onChosen} />, document.body);
}
