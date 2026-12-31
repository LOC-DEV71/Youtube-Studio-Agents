import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { NoteBlank, X } from "@phosphor-icons/react";
import { IconButton } from "../ui";
import { useDialogBehavior } from "../ui/useDialogBehavior";
import { messageOf } from "./agentStore";
import { Markdown } from "./Markdown";
import { nameOf, OpenNote } from "./NoteLink";

function NoteSheet({
  file,
  read,
  onClose,
}: {
  file: string;
  read: (file: string) => Promise<string>;
  onClose: () => void;
}) {
  const [text, setText] = useState<string>();
  const [error, setError] = useState("");
  const sheet = useRef<HTMLDivElement>(null);
  const { requestClose } = useDialogBehavior({ open: true, onClose, containerRef: sheet });

  useEffect(() => {
    let here = true;
    read(file).then(
      (found) => here && setText(found),
      (reason) => here && setError(messageOf(reason)),
    );
    return () => {
      here = false;
    };
  }, [file, read]);

  // Outside the chat's own box: its glass would keep the note from covering the page.
  return createPortal(
    <div
      className="fixed inset-0 z-100 flex items-center justify-center bg-black/60 p-6"
      onClick={requestClose}
    >
      <div
        ref={sheet}
        role="dialog"
        aria-modal="true"
        aria-label={nameOf(file)}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-full w-full max-w-4xl flex-col rounded-3xl border border-border-strong bg-raised shadow-2xl outline-hidden"
      >
        <header className="flex items-center gap-2 border-b border-border-strong px-6 py-3">
          <NoteBlank size={18} className="shrink-0 text-accent-ink" />
          <h2
            data-no-translate
            className="min-w-0 flex-1 truncate text-step-13 font-semibold text-text-0 first-letter:uppercase"
          >
            {nameOf(file)}
          </h2>
          <IconButton aria-label="Close" icon={<X size={16} />} onClick={onClose} />
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 text-step-13 leading-relaxed text-text-0">
          {error ? (
            <p className="text-danger-ink">{error}</p>
          ) : text === undefined ? (
            <p className="text-text-2">Loading</p>
          ) : (
            <Markdown text={text} />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Lets the answers inside it open the files they name. */
export function Notes({
  read,
  children,
}: {
  read: (file: string) => Promise<string>;
  children: ReactNode;
}) {
  const [file, setFile] = useState<string>();
  return (
    <OpenNote.Provider value={setFile}>
      {children}
      {file && <NoteSheet key={file} file={file} read={read} onClose={() => setFile(undefined)} />}
    </OpenNote.Provider>
  );
}
