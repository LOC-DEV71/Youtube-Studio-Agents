import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowUp,
  CaretRight,
  Check,
  Copy,
  Microphone,
  PaintBrush,
  Stop,
  Trash,
  X,
} from "@phosphor-icons/react";
import { Button, IconButton, cn } from "../ui";
import { ask, agree, tell } from "./ask";
import { useAgentStore } from "./agentStore";
import {
  useChatBusy,
  useFilmChat,
  useHelperChat,
  type ChatMessage,
  type ChatStore,
} from "./chatStore";
import { Markdown } from "./Markdown";
import { ModelPicker } from "./ModelPicker";
import { WorkBar } from "./WorkBar";
import { Notes } from "./Note";
import { useFilmVoice } from "./voices";
import { StylePicker } from "./StylePicker";
import { CIRCLED, savePicture, toggleListening, useAssistant } from "./assistantStore";
import { windowCan } from "./appWindow";
import { isChosen, styleLine, styleNote, type FilmStyle } from "./filmStyles";

function CopyAnswer({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <IconButton
      size="sm"
      aria-label={copied ? "Copied" : "Copy"}
      title={copied ? "Copied" : "Copy"}
      icon={copied ? <Check size={15} /> : <Copy size={15} />}
      onClick={() =>
        void navigator.clipboard.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }, tell)
      }
    />
  );
}

function StepText({ step: { by, text, detail } }: { step: ChatMessage }) {
  return (
    <>
      {by && <span data-no-translate>{by} · </span>}
      <span>{text}</span> <span data-no-translate>{detail}</span>
    </>
  );
}

/** What the assistant looked up or changed on the way, folded away under one line. */
function Steps({ steps, working }: { steps: ChatMessage[]; working: boolean }) {
  const last = steps[steps.length - 1];
  if (working) {
    return (
      <ul className="flex flex-col gap-1.5 text-step-12 text-text-2">
        {steps.slice(-4).map((step) => (
          <li key={step.id} className="hf-step-in flex items-center gap-2">
            {step === last ? (
              <span
                aria-hidden
                className="size-3 shrink-0 animate-spin rounded-full border-2 border-border-strong border-t-accent-ink"
              />
            ) : (
              <Check size={12} weight="bold" aria-hidden className="shrink-0 text-accent-ink" />
            )}
            <span className={cn("min-w-0 truncate", step === last && "text-text-0")}>
              <StepText step={step} />
            </span>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <details className="group text-step-12 text-text-2">
      <summary className="flex w-fit max-w-full cursor-pointer list-none items-center gap-1.5">
        <CaretRight size={12} className="shrink-0 group-open:rotate-90" />
        <span>{`${steps.length} steps done`}</span>
      </summary>
      <ul className="mt-2 flex flex-col gap-1 border-l border-border-strong pl-4">
        {steps.map((step) => (
          <li key={step.id} className="truncate" title={step.detail}>
            <StepText step={step} />
          </li>
        ))}
      </ul>
    </details>
  );
}

function Message({ message: { from, text } }: { message: ChatMessage }) {
  if (from === "error") {
    return <p className="whitespace-pre-wrap text-step-12 text-danger-ink">{text}</p>;
  }
  if (from === "note") {
    return (
      <p data-no-translate className="self-center text-step-12 text-text-2">
        {text}
      </p>
    );
  }
  if (from === "you") {
    return (
      <p
        data-no-translate
        className="max-w-[80%] self-end whitespace-pre-wrap break-words rounded-2xl bg-hover px-4 py-2.5 text-step-13 leading-relaxed text-text-0"
      >
        {text}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-1 text-step-13 leading-relaxed text-text-0">
      <Markdown text={text} />
      <div className="-ml-1.5">
        <CopyAnswer text={text} />
      </div>
    </div>
  );
}

/** Neighbouring steps become one line; everything else stands alone. */
function rows(messages: ChatMessage[], running: boolean): ReactNode[] {
  const out: ReactNode[] = [];
  for (let at = 0; at < messages.length; at++) {
    const message = messages[at];
    if (message.from !== "tool") {
      out.push(<Message key={message.id} message={message} />);
      continue;
    }
    const steps = [message];
    while (messages[at + 1]?.from === "tool") steps.push(messages[++at]);
    const working = running && at === messages.length - 1;
    out.push(<Steps key={message.id} steps={steps} working={working} />);
  }
  return out;
}

interface ConversationProps {
  chat: ChatStore;
  /** The large line over an empty chat. */
  greeting?: string;
  empty: string;
  placeholder: string;
  /** Ways to begin, put into the message box when clicked. */
  starters?: string[];
  /** What the person is looking at, sent along with each request. */
  describe: () => string | Promise<string>;
  /** Already typed in when the chat opens; nothing is sent until the person sends it. */
  startWith?: string;
  /** Offers a style for the film; a new one starts with the style of the settings. */
  styles?: "new film" | "film";
}

/** What was written while the assistant was busy, above the message box until it goes out. */
function WaitingList({ chat }: { chat: ChatStore }) {
  const { waiting, running } = chat();
  const { sendWaiting, dropWaiting } = chat.getState();
  if (!waiting.length) return null;
  return (
    <div data-no-translate className="mb-2 flex flex-col gap-1 rounded-2xl bg-hover px-3 py-2">
      <div className="flex items-center justify-between gap-2 text-step-11 text-text-2">
        <span>{running ? "Đang chờ, xong lượt này sẽ tự gửi" : "Chưa gửi"}</span>
        <Button
          size="sm"
          title={running ? "Dừng việc đang làm và gửi ngay" : undefined}
          onClick={sendWaiting}
        >
          {running ? "Dừng, gửi ngay" : "Gửi"}
        </Button>
      </div>
      <ul className="flex max-h-28 flex-col gap-1 overflow-y-auto">
        {waiting.map(({ request }, at) => (
          <li key={`${at}-${request}`} className="flex items-center gap-1">
            <span className="line-clamp-2 min-w-0 flex-1 text-step-12 text-text-0">{request}</span>
            <IconButton
              size="sm"
              aria-label="Bỏ tin này"
              title="Bỏ tin này"
              icon={<X size={14} />}
              onClick={() => dropWaiting(at)}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The film's language and narrator, shown beside the message box and changed there. */
function FilmVoiceButton({ disabled }: { disabled: boolean }) {
  const usual = useAgentStore((state) => state.voice);
  const mine = useAgentStore((state) => state.myVoices);
  const { voice: own, load, save } = useFilmVoice();
  // Again after each answer: the assistant may have changed the narrator.
  useEffect(() => void load().catch(() => {}), [load, disabled]);
  const voice = own ?? usual;
  const reader =
    voice.engine === "kokoro"
      ? "Kokoro"
      : (mine.find(({ id }) => id === voice.elevenVoice)?.name ?? "ElevenLabs");
  const change = async () => {
    const given = await ask({
      title: "Ngôn ngữ và giọng của phim này",
      text: "Áp dụng cho phần làm từ giờ. Giọng đã thu thì giữ nguyên, muốn thu lại thì nhắn trợ lý.",
      voice,
      choices: [
        { id: "no", label: "Thôi" },
        { id: "save", label: "Lưu" },
      ],
    });
    if (given?.choice === "save" && given.voice) await save(given.voice);
  };
  return (
    <button
      type="button"
      data-no-translate
      title="Ngôn ngữ và giọng của phim này"
      disabled={disabled}
      onClick={() => void change().catch(tell)}
      className="flex h-9 min-w-0 items-center gap-1.5 rounded-full px-3 text-step-12 text-text-1 transition-colors hover:bg-hover disabled:opacity-50"
    >
      <Microphone size={15} aria-hidden className="shrink-0" />
      <span className="truncate">
        {(voice.language ?? "en").toUpperCase()} · {reader}
      </span>
    </button>
  );
}

const ROUND =
  "grid size-9 shrink-0 place-items-center rounded-full transition-opacity disabled:opacity-40";
const LOUD = "bg-accent text-on-accent hover:bg-accent-hover";
const QUIET = "text-text-1 hover:bg-hover";

export function Conversation({
  chat,
  greeting,
  empty,
  placeholder,
  starters = [],
  describe,
  startWith = "",
  styles,
}: ConversationProps) {
  const { messages, running, typing } = chat();
  const busy = useChatBusy(chat);
  const { provider, status, statusError, setPage, checkStatus } = useAgentStore();
  const [draft, setDraft] = useState(startWith);
  // Undefined until the person picks one here.
  const [picked, setPicked] = useState<FilmStyle | null>();
  const [picking, setPicking] = useState(false);
  const { filmStyle } = useAgentStore();
  const usual = styles === "new film" ? filmStyle : null;
  const wanted = picked === undefined ? usual : picked;
  const style = isChosen(wanted) ? wanted : null;
  const box = useRef<HTMLTextAreaElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  // Follows the answer as it is written, until the person scrolls up to read.
  const follow = useRef(true);
  const ready = status?.[provider].signedIn === true;
  // This chat's own answer lets a request wait; one under way in the other chat does not.
  const { said, picture, listening } = useAssistant();
  const sendable = ready && (running || !busy) && (draft.trim() !== "" || picture !== null);
  const fresh = messages.length === 0;

  useEffect(() => {
    if (!useAgentStore.getState().status) void checkStatus();
  }, [checkStatus]);
  // Spoken words and a circled picture go to the chat in sight; Studio's may lie hidden under a page.
  useEffect(() => {
    if (!box.current || box.current.closest("[inert]")) return;
    const { said: words } = useAssistant.getState();
    if (words) {
      useAssistant.setState({ said: null });
      setDraft((before) => `${before.trimEnd()} ${words}`.trim());
    }
    if (words || picture) box.current.focus();
  }, [said, picture]);
  useLayoutEffect(() => {
    const element = scroller.current;
    if (element && follow.current) element.scrollTop = element.scrollHeight;
  }, [messages, typing]);

  const send = async () => {
    if (!sendable) return;
    let request = draft.trim() || "Xem giúp mình chỗ vừa khoanh.";
    if (picture) {
      useAssistant.setState({ picture: null });
      try {
        const about = chat === useFilmChat ? "film" : chat === useHelperChat ? "helper" : "idea";
        request += `\n\nHình khoanh: ${await savePicture(picture, about)}`;
      } catch (error) {
        useAssistant.setState({ picture });
        return tell(error);
      }
    }
    setDraft("");
    follow.current = true;
    setPicked(undefined);
    const seen = await describe();
    const context = picture ? `${seen}\n${CIRCLED}` : seen;
    await chat
      .getState()
      .ask(
        style ? `${request}\n\n${styleLine(style)}` : request,
        style ? context + styleNote(style) : context,
      );
  };

  const composer = (
    <div data-agent-chat className="w-full shrink-0">
      {running && <WorkBar chat={chat} />}
      <WaitingList chat={chat} />
      {(statusError || (status && !ready)) && (
        <Button size="sm" className="mb-2" onClick={() => setPage("settings")}>
          The assistant is not ready. Open settings
        </Button>
      )}
      <div className="flex flex-col gap-1 rounded-3xl border border-border-strong bg-input p-2 shadow-lg focus-within:border-accent-ink">
        {picture && (
          <div data-no-translate className="relative w-fit p-1">
            <img
              src={picture}
              alt="Hình vừa khoanh"
              className="max-h-24 max-w-52 rounded-xl border border-border-strong object-contain"
            />
            <IconButton
              size="sm"
              aria-label="Bỏ hình này"
              title="Bỏ hình này"
              icon={<X size={14} />}
              onClick={() => useAssistant.setState({ picture: null })}
              className="absolute -right-2 -top-1 rounded-full bg-raised"
            />
          </div>
        )}
        <textarea
          ref={box}
          aria-label="Request for the assistant"
          placeholder={placeholder}
          rows={1}
          autoFocus
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            // While a Vietnamese input method is composing, Enter finishes the word.
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            void send();
          }}
          className="field-sizing-content max-h-52 min-h-10 w-full resize-none bg-transparent px-3 py-2 text-step-13 leading-relaxed text-text-0 outline-hidden"
        />
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center">
            <ModelPicker disabled={busy} />
            {styles && <FilmVoiceButton disabled={busy} />}
            {styles && (
              <button
                type="button"
                data-no-translate
                title={style ? styleLine(style) : "Chọn phong cách phim"}
                disabled={busy}
                onClick={() => setPicking(true)}
                className={cn(
                  "flex h-9 min-w-0 items-center gap-1.5 rounded-full px-3 text-step-12 transition-colors hover:bg-hover disabled:opacity-50",
                  style ? "text-accent-ink" : "text-text-1",
                )}
              >
                <PaintBrush size={15} aria-hidden className="shrink-0" />
                <span className="truncate">
                  {style ? styleLine(style).replace("Phong cách: ", "") : "Phong cách"}
                </span>
              </button>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {windowCan("hear") && (
              <button
                type="button"
                data-no-translate
                aria-label="Nói thay vì gõ"
                title={listening ? "Dừng nghe" : "Nói thay vì gõ"}
                aria-pressed={listening}
                onClick={toggleListening}
                className={cn(ROUND, QUIET, listening && "text-accent-ink")}
              >
                <Microphone size={18} weight={listening ? "fill" : "regular"} />
              </button>
            )}
            {running && (
              <button
                type="button"
                aria-label="Stop"
                title="Stop"
                onClick={chat.getState().stop}
                className={cn(ROUND, sendable ? QUIET : LOUD)}
              >
                <Stop size={16} weight="fill" />
              </button>
            )}
            {(!running || sendable) && (
              <button
                type="button"
                aria-label="Send"
                title="Send"
                onClick={() => void send()}
                disabled={!sendable}
                className={cn(ROUND, LOUD)}
              >
                <ArrowUp size={18} weight="bold" />
              </button>
            )}
          </div>
        </div>
      </div>
      {picking && (
        <StylePicker
          start={style ?? filmStyle}
          onClose={() => setPicking(false)}
          onPick={(choice) => {
            setPicked(choice);
            setPicking(false);
          }}
        />
      )}
    </div>
  );

  if (fresh) {
    return (
      <div className="flex min-h-0 w-full flex-1 flex-col justify-end gap-5 sm:justify-center">
        <div className="flex flex-col items-center gap-2 text-center">
          {greeting && <h2 className="text-3xl font-semibold text-text-0">{greeting}</h2>}
          <p className="max-w-lg text-step-12 leading-relaxed text-text-2">{empty}</p>
        </div>
        {composer}
        {starters.length > 0 && (
          <div className="flex flex-wrap justify-center gap-2" data-no-translate>
            {starters.map((starter) => (
              <button
                key={starter}
                type="button"
                onClick={() => {
                  setDraft(starter);
                  box.current?.focus();
                }}
                className="rounded-full border border-border-strong px-4 py-2 text-step-12 text-text-1 transition-colors hover:bg-hover"
              >
                {starter}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }
  return (
    <Notes read={chat.getState().readNote}>
      <div
        data-agent-chat
        ref={scroller}
        onScroll={({ currentTarget: { scrollTop, scrollHeight, clientHeight } }) => {
          follow.current = scrollHeight - scrollTop - clientHeight < 60;
        }}
        className="flex min-h-0 w-full flex-1 flex-col gap-5 overflow-y-auto pr-2"
        aria-live="polite"
        aria-busy={running}
      >
        {rows(messages, running && !typing)}
        {typing && (
          <div className="text-step-13 leading-relaxed text-text-0">
            <Markdown text={typing} />
          </div>
        )}
      </div>
      {composer}
    </Notes>
  );
}

/** The saved chats, newest first. */
export function ChatList({
  chat,
  open,
  without,
}: {
  chat: ChatStore;
  open: (id: string) => Promise<unknown>;
  /** Leaves out the ideas that became this film. */
  without?: string;
}) {
  const { saved: all, id: openId, running } = chat();
  const saved = all.filter(({ film }) => !film || film !== without);
  const { remove, refresh } = chat.getState();

  useEffect(() => {
    void refresh().catch(() => {});
  }, [refresh]);

  if (!saved.length) return <p className="p-2 text-step-12 text-text-2">No saved chats yet.</p>;
  return (
    <ul className="flex flex-col gap-1">
      {saved.map(({ id, title, updated, film }) => (
        <li
          key={id}
          className={cn("flex items-center rounded-md hover:bg-hover", id === openId && "bg-on")}
        >
          <button
            type="button"
            disabled={running}
            aria-current={id === openId || undefined}
            onClick={() => void open(id)}
            className="min-w-0 flex-1 px-3 py-2 text-left disabled:opacity-60"
          >
            <span className="block truncate text-step-12 text-text-0" data-no-translate>
              {title}
            </span>
            <span className="block text-step-11 text-text-3" data-no-translate>
              {new Date(updated).toLocaleString("vi-VN", {
                dateStyle: "short",
                timeStyle: "short",
              })}
              {film && ` · ${film}`}
            </span>
          </button>
          <IconButton
            size="sm"
            aria-label="Delete this chat"
            icon={<Trash size={14} />}
            disabled={running}
            onClick={() => {
              void agree("Xóa cuộc chat này?", "Xóa", title).then((sure) => {
                if (sure) remove(id).catch(tell);
              });
            }}
          />
        </li>
      ))}
    </ul>
  );
}
