import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "@phosphor-icons/react";
import { Button, IconButton, cn } from "../ui";
import { useDialogBehavior } from "../ui/useDialogBehavior";
import { useAgentStore } from "./agentStore";
import { isChosen, looksFor, QUESTIONS, TONES, type FilmStyle } from "./filmStyles";

const EMPTY: FilmStyle = { look: "", answers: {} };

/** How a film should look and sound. Whatever is left open, the assistant decides. */
export function StyleForm({
  value,
  onChange,
}: {
  value: FilmStyle;
  onChange: (style: FilmStyle) => void;
}) {
  const { tone, look, answers } = value;
  return (
    <div data-no-translate className="flex flex-col gap-5">
      <div
        role="radiogroup"
        aria-label="Giọng phim"
        className="grid shrink-0 grid-cols-2 gap-3 lg:grid-cols-4"
      >
        {TONES.map(({ id, name, about, suggests }) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={tone === id}
            onClick={() => onChange({ ...value, tone: id, answers: suggests })}
            className={cn(
              "rounded-lg px-3.5 py-2.5 text-left transition-colors",
              tone === id ? "bg-accent" : "bg-hover hover:bg-press",
            )}
          >
            <span
              className={cn(
                "block text-step-13 font-semibold",
                tone === id ? "text-on-accent" : "text-text-0",
              )}
            >
              {name}
            </span>
            <span
              className={cn("block text-step-11", tone === id ? "text-on-accent" : "text-text-2")}
            >
              {about}
            </span>
          </button>
        ))}
      </div>
      <div
        role="radiogroup"
        aria-label="Kiểu hình"
        className="grid shrink-0 grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-3"
      >
        {looksFor(tone).map(({ id, name, about, fits }) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={look === id}
            onClick={() => onChange({ ...value, look: id })}
            className={cn(
              "flex flex-col overflow-hidden rounded-lg border-2 bg-hover text-left transition-colors hover:bg-press",
              look === id ? "border-accent" : "border-transparent",
            )}
          >
            <img src={`/icons/styles/${id}.svg`} alt="" className="aspect-video w-full" />
            <span className="px-3 py-2">
              <span className="flex items-center justify-between gap-2 text-step-13 font-semibold text-text-0">
                {name}
                {fits && <span className="text-step-11 text-accent-ink">Hợp</span>}
              </span>
              <span className="block text-step-11 text-text-2">{about}</span>
            </span>
          </button>
        ))}
      </div>
      {QUESTIONS.map(({ id, ask, options }) => (
        <div key={id} role="group" aria-label={ask} className="flex flex-wrap items-center gap-2">
          <span className="w-44 shrink-0 text-step-12 font-semibold text-text-1">{ask}</span>
          {options.map((option) => {
            const on = answers[id] === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  onChange({ ...value, answers: { ...answers, [id]: on ? undefined : option.id } })
                }
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-step-12 transition-colors",
                  on ? "bg-accent text-on-accent" : "bg-hover text-text-1 hover:bg-press",
                )}
              >
                {option.name}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** The style of one film, starting from the one kept in the settings. */
export function StylePicker({
  start,
  onPick,
  onClose,
}: {
  start: FilmStyle | null;
  onPick: (style: FilmStyle | null) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState(start ?? EMPTY);
  const box = useRef<HTMLDivElement>(null);
  const { requestClose } = useDialogBehavior({ open: true, onClose, containerRef: box });

  return createPortal(
    <div
      className="fixed inset-0 z-100 flex items-center justify-center bg-black/60 p-6"
      onClick={requestClose}
    >
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label="Phong cách phim này"
        tabIndex={-1}
        data-no-translate
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-full w-full max-w-5xl flex-col rounded-3xl border border-border-strong bg-raised shadow-2xl outline-hidden"
      >
        <header className="flex items-center gap-2 px-6 pt-4 pb-2">
          <h2 className="flex-1 text-step-16 font-semibold text-text-0">Phong cách phim này</h2>
          <IconButton aria-label="Đóng" icon={<X size={16} />} onClick={onClose} />
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-3">
          <StyleForm value={value} onChange={setValue} />
        </div>
        <footer className="flex items-center gap-2 px-6 pt-3 pb-5">
          <p className="flex-1 text-step-12 text-text-2">Mục nào bỏ trống thì AI tự chọn.</p>
          <Button onClick={() => onPick(null)}>Để AI tự chọn hết</Button>
          <Button variant="primary" disabled={!isChosen(value)} onClick={() => onPick(value)}>
            Dùng cho phim này
          </Button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

/** The style every new film starts with. */
export function StyleSettings() {
  const { filmStyle, setFilmStyle } = useAgentStore();
  return (
    <section className="glass flex flex-col gap-4 p-6">
      <div className="flex items-start gap-3" data-no-translate>
        <p className="flex-1 text-step-12 leading-relaxed text-text-2">
          Phim mới trong Studio sẽ dùng sẵn phong cách này, không hỏi lại. Phim nào muốn khác thì
          bấm nút cây cọ trong khung chat. Mục nào bỏ trống thì AI tự chọn.
        </p>
        <Button size="sm" disabled={!filmStyle} onClick={() => setFilmStyle(null)}>
          Bỏ chọn hết
        </Button>
      </div>
      <StyleForm value={filmStyle ?? EMPTY} onChange={setFilmStyle} />
    </section>
  );
}
