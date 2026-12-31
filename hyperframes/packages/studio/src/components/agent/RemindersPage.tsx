import { useEffect, useRef, useState, type FormEvent } from "react";
import { BellRinging, Check, PencilSimple, Trash } from "@phosphor-icons/react";
import type { Repeat, ShownReminder } from "../../../vite.agent.reminders";
import { Button, IconButton, Select, cn } from "../ui";
import { fieldBase } from "../ui/Input";
import { messageOf, useAgentStore } from "./agentStore";
import {
  changeReminder,
  loadReminders,
  putOff,
  remindTomorrow,
  useReminders,
  watchReminders,
} from "./reminderStore";

const REPEATS: { value: Repeat; label: string }[] = [
  { value: "month", label: "Mỗi tháng" },
  { value: "year", label: "Mỗi năm" },
  { value: "week", label: "Mỗi tuần" },
  { value: "none", label: "Một lần" },
];
const AHEAD = [
  { value: "0", label: "Đúng ngày" },
  { value: "1", label: "Trước 1 ngày" },
  { value: "3", label: "Trước 3 ngày" },
  { value: "7", label: "Trước 7 ngày" },
];
const dayOf = (due: string) => due.split("-").reverse().join("/");
const leftOf = (days: number) =>
  days < 0 ? `quá ${-days} ngày` : days === 0 ? "hôm nay" : `còn ${days} ngày`;

function Form({ old, onDone }: { old?: ShownReminder; onDone: () => void }) {
  const [repeat, setRepeat] = useState<string>(old?.repeat ?? "month");
  const [before, setBefore] = useState(String(old?.before ?? 3));
  const [trouble, setTrouble] = useState("");
  const ahead = AHEAD.some(({ value }) => value === before)
    ? AHEAD
    : [...AHEAD, { value: before, label: `Trước ${before} ngày` }];

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const { title, due, note } = Object.fromEntries(new FormData(form));
    try {
      await changeReminder({
        act: "save",
        id: old?.id,
        title,
        due,
        note,
        repeat,
        before: Number(before),
      });
      form.reset();
      setTrouble("");
      onDone();
    } catch (error) {
      setTrouble(messageOf(error));
    }
  };
  const fieldClass = "flex min-w-0 flex-col gap-1.5 text-step-12 text-text-2";
  return (
    <form onSubmit={save} className="glass flex flex-col gap-4 p-6">
      <h3 className="text-step-13 font-semibold text-text-0">
        {old ? "Sửa nhắc nhở" : "Thêm nhắc nhở"}
      </h3>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3">
        <label className={cn(fieldClass, "col-span-full")}>
          Nhắc gì
          <input
            name="title"
            required
            maxLength={120}
            defaultValue={old?.title}
            placeholder="Gói Claude gia hạn"
            className={cn(fieldBase, "w-full text-step-12")}
          />
        </label>
        <label className={fieldClass}>
          Đến hạn ngày
          <input
            name="due"
            type="date"
            required
            defaultValue={old?.due}
            className={cn(fieldBase, "w-full text-step-12")}
          />
        </label>
        <div className={fieldClass}>
          Lặp lại
          <Select label="Lặp lại" value={repeat} options={REPEATS} onCommit={setRepeat} />
        </div>
        <div className={fieldClass}>
          Bắt đầu nhắc
          <Select label="Bắt đầu nhắc" value={before} options={ahead} onCommit={setBefore} />
        </div>
        <label className={cn(fieldClass, "col-span-full")}>
          Ghi chú (giá tiền, tài khoản, không bắt buộc)
          <input
            name="note"
            maxLength={500}
            defaultValue={old?.note}
            className={cn(fieldBase, "w-full text-step-12")}
          />
        </label>
      </div>
      {trouble && (
        <p role="alert" className="text-step-12 text-danger-ink">
          {trouble}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" variant="primary">
          {old ? "Lưu" : "Thêm"}
        </Button>
        {old && <Button onClick={onDone}>Thôi</Button>}
      </div>
    </form>
  );
}

/** Everything to be reminded of: to look through, add, change and tick off. */
export function RemindersPage() {
  const { all } = useReminders();
  const [editing, setEditing] = useState<ShownReminder>();
  const [trouble, setTrouble] = useState("");
  const form = useRef<HTMLDivElement>(null);
  const say = (error: unknown) => setTrouble(messageOf(error));
  useEffect(() => void loadReminders().catch(say), []);
  const act = (wish: object) => {
    setTrouble("");
    changeReminder(wish).catch(say);
  };
  return (
    <main data-no-translate className="h-full overflow-y-auto px-10 py-6">
      <div className="mx-auto flex max-w-4xl flex-col gap-4">
        <h2 className="text-lg font-semibold text-text-0">Nhắc nhở</h2>
        <div ref={form}>
          <Form key={editing?.id ?? "new"} old={editing} onDone={() => setEditing(undefined)} />
        </div>
        {trouble && (
          <p role="alert" className="text-step-12 text-danger-ink">
            {trouble}
          </p>
        )}
        <section className="glass flex flex-col gap-2 p-6">
          <h3 className="text-step-13 font-semibold text-text-0">Sắp tới</h3>
          {all.length === 0 && (
            <p className="text-step-12 text-text-2">
              Chưa có gì. Thêm ở trên, hoặc nhắn Kaori: "nhắc mình gói ElevenLabs gia hạn ngày 5
              hằng tháng".
            </p>
          )}
          <ul className="flex flex-col divide-y divide-border">
            {all.map((one) => (
              <li key={one.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-step-13 break-words text-text-0">{one.title}</p>
                  <p className="text-step-12 break-words text-text-2">
                    {dayOf(one.due)} · {REPEATS.find(({ value }) => value === one.repeat)?.label}
                    {one.note && ` · ${one.note}`}
                  </p>
                </div>
                <span
                  className={cn(
                    "shrink-0 text-step-12",
                    one.daysLeft < 0
                      ? "text-danger-ink"
                      : one.now
                        ? "font-semibold text-text-0"
                        : "text-text-2",
                  )}
                >
                  {leftOf(one.daysLeft)}
                </span>
                <Button
                  size="sm"
                  icon={<Check size={14} />}
                  title={
                    one.repeat === "none" ? "Xong, bỏ khỏi danh sách" : "Xong, dời sang kỳ sau"
                  }
                  onClick={() => act({ act: "done", id: one.id })}
                >
                  Xong
                </Button>
                <IconButton
                  aria-label={`Sửa ${one.title}`}
                  title="Sửa"
                  icon={<PencilSimple size={16} />}
                  onClick={() => {
                    setEditing(one);
                    form.current?.scrollIntoView({ block: "center" });
                  }}
                />
                <IconButton
                  aria-label={`Xóa ${one.title}`}
                  title="Xóa"
                  icon={<Trash size={16} />}
                  onClick={() => {
                    if (editing?.id === one.id) setEditing(undefined);
                    act({ act: "remove", id: one.id });
                  }}
                />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}

/** What is due, over whichever page is open. */
export function ReminderCard() {
  const { all, later } = useReminders();
  const { page, setPage } = useAgentStore();
  const [trouble, setTrouble] = useState("");
  useEffect(watchReminders, []);
  const due = all.filter(({ now }) => now);
  if (due.length === 0 || page === "reminders" || putOff(later)) return null;
  return (
    <aside data-no-translate aria-label="Nhắc nhở đến hạn" className="floating-glass reminder-card">
      <header className="flex items-center gap-2 text-step-13 font-semibold text-text-0">
        <BellRinging size={18} weight="fill" aria-hidden />
        <span className="flex-1">Nhắc nhở</span>
      </header>
      <ul className="flex flex-col gap-2">
        {due.slice(0, 3).map((one) => (
          <li key={one.id} className="flex items-center gap-3">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-step-12 text-text-0">{one.title}</span>
              <span className="block text-step-12 text-text-2">
                {dayOf(one.due)} · {leftOf(one.daysLeft)}
              </span>
            </span>
            <Button
              size="sm"
              onClick={() =>
                changeReminder({ act: "done", id: one.id }).catch((error) =>
                  setTrouble(messageOf(error)),
                )
              }
            >
              Xong
            </Button>
          </li>
        ))}
      </ul>
      {trouble && <p className="text-step-12 text-danger-ink">{trouble}</p>}
      <footer className="flex gap-2">
        <Button size="sm" onClick={() => setPage("reminders")}>
          {due.length > 3 ? `Xem hết ${due.length} mục` : "Mở danh sách"}
        </Button>
        <Button size="sm" onClick={remindTomorrow}>
          Để mai
        </Button>
      </footer>
    </aside>
  );
}
