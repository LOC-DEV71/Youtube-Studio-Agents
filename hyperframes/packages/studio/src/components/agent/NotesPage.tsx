import { useEffect, useRef, useState } from "react";
import { MagnifyingGlass, Plus, PushPin, Trash } from "@phosphor-icons/react";
import type { Note } from "../../../vite.agent.notes";
import { Button, IconButton, cn } from "../ui";
import { fieldBase } from "../ui/Input";
import {
  bringBack,
  loadNotes,
  newNote,
  pinNote,
  removeNote,
  saveNotes,
  useNotes,
  writeNote,
} from "./noteStore";

const linesOf = (text: string) => text.split("\n").filter((line) => line.trim());
const titleOf = (text: string) => linesOf(text)[0]?.trim().slice(0, 120) || "Ghi chú trống";
const whenOf = (time: number) =>
  new Date(time).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });
// "hai dang" finds "hải đăng".
const plain = (text: string) =>
  text.toLowerCase().replaceAll("đ", "d").normalize("NFD").replace(/\p{M}/gu, "");

function Row({ note, text, chosen }: { note: Note; text: string; chosen: boolean }) {
  return (
    <li>
      <button
        type="button"
        aria-current={chosen || undefined}
        onClick={() => useNotes.setState({ chosen: note.id })}
        className={cn(
          "flex w-full flex-col gap-0.5 rounded-xl px-3 py-2 text-left hover:bg-hover",
          chosen && "bg-hover",
        )}
      >
        <span className="flex w-full items-center gap-1.5 text-step-12 font-semibold text-text-0">
          {note.pinned && <PushPin size={12} weight="fill" role="img" aria-label="Đã ghim" />}
          <span className="min-w-0 flex-1 truncate">{titleOf(text)}</span>
        </span>
        <span className="w-full truncate text-step-12 text-text-2">
          {whenOf(note.changed)}
          {linesOf(text)[1] && ` · ${linesOf(text)[1].slice(0, 80)}`}
        </span>
      </button>
    </li>
  );
}

function Editor({ note, text, saved }: { note: Note; text: string; saved: boolean }) {
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!field.current?.value) field.current?.focus();
  }, []);
  return (
    <section className="glass flex min-h-[320px] min-w-0 flex-col gap-3 p-5">
      <header className="flex items-center gap-2">
        <p role="status" className="min-w-0 flex-1 truncate text-step-12 text-text-2">
          {saved ? `Đã lưu · ${whenOf(note.changed)}` : "Đang lưu…"}
        </p>
        <IconButton
          aria-label={note.pinned ? "Bỏ ghim" : "Ghim lên đầu"}
          title={note.pinned ? "Bỏ ghim" : "Ghim lên đầu"}
          icon={<PushPin size={16} weight={note.pinned ? "fill" : "regular"} />}
          onClick={() => void pinNote(note.id)}
        />
        <IconButton
          aria-label="Xóa ghi chú"
          title="Xóa ghi chú"
          icon={<Trash size={16} />}
          onClick={() => void removeNote(note.id)}
        />
      </header>
      <textarea
        ref={field}
        aria-label="Nội dung ghi chú"
        value={text}
        maxLength={100_000}
        placeholder="Viết gì cũng được. Dòng đầu là tên ghi chú."
        onChange={(event) => writeNote(note.id, event.target.value)}
        onBlur={() => void saveNotes()}
        className="min-h-0 w-full flex-1 resize-none bg-transparent text-step-13 leading-relaxed text-text-0 outline-hidden placeholder:text-text-3"
      />
    </section>
  );
}

/** The person's own notes. What is typed is kept by itself. */
export function NotesPage() {
  const { all, chosen, unsaved, trouble, removed } = useNotes();
  const [search, setSearch] = useState("");
  useEffect(() => {
    const look = () => void loadNotes();
    look();
    // Kaori may have written one from the phone.
    window.addEventListener("focus", look);
    window.addEventListener("pagehide", saveNotes);
    return () => {
      window.removeEventListener("focus", look);
      window.removeEventListener("pagehide", saveNotes);
      void saveNotes();
      useNotes.setState({ removed: undefined });
    };
  }, []);
  const textOf = (note: Note) => unsaved[note.id] ?? note.text;
  const wanted = plain(search.trim());
  const found = all.filter((note) => plain(textOf(note)).includes(wanted));
  const open = all.find(({ id }) => id === chosen);
  return (
    <main data-no-translate className="h-full overflow-y-auto px-6 py-6">
      <div className="mx-auto flex h-full max-w-6xl flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="flex-1 text-lg font-semibold text-text-0">Ghi chú</h2>
          <Button
            variant="primary"
            icon={<Plus size={14} />}
            onClick={() => {
              setSearch("");
              void newNote();
            }}
          >
            Ghi chú mới
          </Button>
        </div>
        {trouble && (
          <p role="alert" className="text-step-12 text-danger-ink">
            {trouble}
          </p>
        )}
        {removed && (
          <p role="status" className="flex items-center gap-3 text-step-12 text-text-1">
            <span className="min-w-0 truncate">{`Đã xóa "${titleOf(removed.text)}"`}</span>
            <Button size="sm" onClick={() => void bringBack()}>
              Hoàn tác
            </Button>
          </p>
        )}
        {all.length === 0 ? (
          <p className="glass p-6 text-step-12 text-text-2">
            Chưa có ghi chú nào. Bấm Ghi chú mới, hoặc nhắn Kaori: "ghi lại giúp mình ý tưởng phim
            về ngọn hải đăng".
          </p>
        ) : (
          <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
            <section className="glass flex max-h-[40vh] min-h-0 flex-col gap-2 p-3 lg:max-h-none">
              <label className={cn(fieldBase, "text-step-12")}>
                <MagnifyingGlass size={14} aria-hidden />
                <input
                  type="search"
                  aria-label="Tìm trong ghi chú"
                  placeholder="Tìm trong ghi chú"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  className="min-w-0 flex-1 bg-transparent outline-hidden placeholder:text-text-3"
                />
              </label>
              <ul className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
                {found.map((note) => (
                  <Row key={note.id} note={note} text={textOf(note)} chosen={note.id === chosen} />
                ))}
              </ul>
              {found.length === 0 && (
                <p className="px-3 pb-2 text-step-12 text-text-2">Không thấy ghi chú nào.</p>
              )}
            </section>
            {open && (
              <Editor
                key={open.id}
                note={open}
                text={textOf(open)}
                saved={unsaved[open.id] === undefined}
              />
            )}
          </div>
        )}
      </div>
    </main>
  );
}
