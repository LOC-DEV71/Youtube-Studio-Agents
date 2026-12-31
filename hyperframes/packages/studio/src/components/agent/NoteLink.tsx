import { createContext, useContext, type ReactNode } from "react";
import { NoteBlank } from "@phosphor-icons/react";

/** Opens a file the assistant wrote. Missing where an answer is shown outside a chat. */
export const OpenNote = createContext<((file: string) => void) | null>(null);

const NOTE = /^[^:*?"<>|\n]+\.(md|txt)$/i;
export const isNote = (text: string) => NOTE.test(text);
export const nameOf = (file: string) =>
  (file.split(/[\\/]/).pop() ?? file).replace(/\.\w+$/, "").replace(/[-_]+/g, " ");

/** The name of a file in an answer: a button that opens it as a note. */
export function NoteLink({ file, children }: { file: string; children: ReactNode }) {
  const open = useContext(OpenNote);
  if (!open) return children;
  return (
    <button
      type="button"
      title={file}
      onClick={() => open(file)}
      className="inline-flex max-w-full items-center gap-1 rounded-md bg-hover px-2 py-0.5 align-baseline font-medium text-accent-ink hover:underline"
    >
      <NoteBlank size={15} className="shrink-0" />
      <span className="truncate first-letter:uppercase">{nameOf(file)}</span>
    </button>
  );
}
