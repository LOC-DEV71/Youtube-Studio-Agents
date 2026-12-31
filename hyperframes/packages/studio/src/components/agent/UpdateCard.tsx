import { useState } from "react";
import { DownloadSimple } from "@phosphor-icons/react";
import { Button } from "../ui";
import { useAgentStore } from "./agentStore";
import { changeUpdates, isNewer, isPutOff, updateLater, useUpdates } from "./updateStore";

/** Asks once a day whether a new version may come in. Nothing is fetched before the answer. */
export function UpdateCard() {
  const all = useUpdates();
  const page = useAgentStore((state) => state.page);
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState("");
  const { state } = all;
  if (!state || !isNewer(state) || state.large || page === "settings" || isPutOff(all)) return null;
  const get = async () => {
    setBusy(true);
    setTrouble("");
    await changeUpdates({ act: "get" }).then(
      () => setTrouble(useUpdates.getState().state?.error ?? ""),
      (error) => setTrouble(error instanceof Error ? error.message : String(error)),
    );
    setBusy(false);
  };
  return (
    <aside data-no-translate aria-label="Bản mới" className="floating-glass side-card">
      <header className="flex items-center gap-2 text-step-13 font-semibold text-text-0">
        <DownloadSimple size={18} weight="bold" aria-hidden />
        <span className="flex-1">
          {state.version ? `Có bản mới ${state.version}` : "Có bản mới"}
        </span>
      </header>
      <p role="status" className="text-step-12 text-text-1">
        {state.ready
          ? "Đã tải xong. Khi nào rảnh, bạn tắt hẳn app rồi mở lại là dùng bản mới."
          : "Bạn có muốn cập nhật không? Việc đang làm không bị ngắt, bản mới chỉ thay vào lần mở app sau."}
      </p>
      {trouble && <p className="text-step-12 text-danger-ink">{trouble}</p>}
      <footer className="flex gap-2">
        {!state.ready && (
          <Button size="sm" variant="primary" disabled={busy} onClick={() => void get()}>
            {busy ? "Đang tải…" : "Cập nhật"}
          </Button>
        )}
        <Button size="sm" disabled={busy} onClick={updateLater}>
          {state.ready ? "Đã hiểu" : "Để sau"}
        </Button>
      </footer>
    </aside>
  );
}
