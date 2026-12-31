import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button, cn, fieldBase, fieldText } from "../ui";
import { useDialogBehavior } from "../ui/useDialogBehavior";
import { useAsk, type Question } from "./ask";
import { VoicePicker } from "./VoicePicker";

function AskBox({ question }: { question: Question }) {
  const { title, text, input, choices, answer } = question;
  const [typed, setTyped] = useState("");
  const [voice, setVoice] = useState(question.voice);
  const box = useRef<HTMLFormElement>(null);
  const { requestClose } = useDialogBehavior({
    open: true,
    onClose: () => answer(null),
    containerRef: box,
  });
  const main = choices[choices.length - 1];
  const blocked = (needsText?: boolean) => needsText === true && !typed.trim();

  return createPortal(
    <div
      className="fixed inset-0 z-100 flex items-center justify-center bg-black/60 p-6"
      onClick={requestClose}
    >
      <form
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        data-no-translate
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault();
          if (!blocked(main.needsText)) answer({ choice: main.id, text: typed.trim(), voice });
        }}
        className="flex w-full max-w-md flex-col gap-4 rounded-3xl border border-border-strong bg-raised p-6 shadow-2xl outline-hidden"
      >
        <h2 className="text-step-16 font-semibold text-text-0">{title}</h2>
        {text && (
          <p className="whitespace-pre-wrap break-words text-step-13 leading-relaxed text-text-1">
            {text}
          </p>
        )}
        {input && (
          <div className={cn(fieldBase, "h-11 px-3 text-step-13")}>
            <input
              aria-label={input}
              placeholder={input}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              className={fieldText}
            />
          </div>
        )}
        {voice && <VoicePicker value={voice} onChange={setVoice} />}
        <div className="flex flex-wrap justify-end gap-2">
          {choices.map(({ id, label, needsText }) => (
            <Button
              key={id}
              type={id === main.id ? "submit" : "button"}
              variant={id === main.id ? "primary" : undefined}
              disabled={blocked(needsText)}
              onClick={
                id === main.id ? undefined : () => answer({ choice: id, text: typed.trim(), voice })
              }
            >
              {label}
            </Button>
          ))}
        </div>
      </form>
    </div>,
    document.body,
  );
}

/** Shows the app's own questions and messages, one after the other. */
export function AskDialog() {
  const question = useAsk((state) => state.waiting[0]);
  return question ? <AskBox key={question.key} question={question} /> : null;
}
