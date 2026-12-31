import { useRef, useState } from "react";
import { ClockCounterClockwise, NotePencil, X } from "@phosphor-icons/react";
import { IconButton } from "../ui";
import { useDialogBehavior } from "../ui/useDialogBehavior";
import type { ChatStore } from "./chatStore";
import { ChatList } from "./Conversation";

interface HistoryProps {
  chat: ChatStore;
  open: (id: string) => Promise<unknown>;
}

function History({ chat, open, onClose }: HistoryProps & { onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const { requestClose } = useDialogBehavior({ open: true, onClose, containerRef: box });
  return (
    <>
      <div className="fixed inset-0" onClick={requestClose} />
      <div
        ref={box}
        role="dialog"
        aria-label="Lịch sử chat"
        tabIndex={-1}
        className="floating-glass history-pane"
      >
        <header className="flex items-center gap-2 pl-3" data-no-translate>
          <h2 className="flex-1 text-step-13 font-semibold text-text-0">Lịch sử chat</h2>
          <IconButton aria-label="Đóng" icon={<X size={16} />} onClick={onClose} />
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <ChatList chat={chat} open={(id) => open(id).then(onClose)} />
        </div>
      </div>
    </>
  );
}

/** Beginning anew and finding an old chat, at the top of a page with a chat. */
export function ChatTools({ chat, open }: HistoryProps) {
  const { running, messages, newChat } = chat();
  const [shown, setShown] = useState(false);
  return (
    <div className="glass z-20 flex shrink-0 gap-1 p-1.5">
      <IconButton
        aria-label="Chat mới"
        title="Chat mới"
        icon={<NotePencil size={20} />}
        onClick={newChat}
        disabled={running || messages.length === 0}
      />
      <IconButton
        aria-label="Lịch sử chat"
        title="Lịch sử chat"
        aria-expanded={shown}
        icon={<ClockCounterClockwise size={20} />}
        onClick={() => setShown(!shown)}
      />
      {shown && <History chat={chat} open={open} onClose={() => setShown(false)} />}
    </div>
  );
}
