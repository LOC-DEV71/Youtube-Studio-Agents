import { useEffect, useState } from "react";
import { ArrowsClockwise, CheckCircle, DownloadSimple } from "@phosphor-icons/react";
import { Button, Toggle } from "../ui";
import { messageOf } from "./agentStore";
import { changeUpdates, isNewer, loadUpdates, useUpdates } from "./updateStore";

const REPO = "https://github.com/LOC-DEV71/Youtube-Studio-Agents";
const short = (sha?: string | null) => sha?.slice(0, 7) ?? "";

/** Which version this is, what is new on GitHub, and whether to fetch it by itself. */
export function UpdateSettings() {
  const state = useUpdates((all) => all.state);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const attempt = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    await work().catch((failure) => setError(messageOf(failure)));
    setBusy(false);
  };
  useEffect(() => void attempt(loadUpdates), []);

  const newer = isNewer(state);
  const working = busy || state?.busy === true;
  const said = !state
    ? "Đang xem phiên bản…"
    : !state.current
      ? "Bản này đang được sửa ngay trên máy nên không tự cập nhật."
      : state.ready
        ? "Bản mới đã tải xong. Tắt hẳn app rồi mở lại để dùng."
        : state.large
          ? "Bản mới thay đổi nhiều, cần tải lại file ZIP từ GitHub rồi cài đè."
          : newer
            ? "Có bản mới."
            : state.checked
              ? "Bạn đang dùng bản mới nhất."
              : "Chưa kiểm tra bản mới.";
  return (
    <section data-no-translate className="glass flex flex-col gap-4 p-6">
      <h3 className="text-step-13 font-semibold text-text-0">Phiên bản</h3>
      <p role="status" className="flex items-center gap-2 text-step-13 text-text-0">
        {state?.current && !newer && state.checked && (
          <CheckCircle size={20} weight="fill" aria-hidden className="shrink-0 text-accent-ink" />
        )}
        {said}
      </p>
      {state?.current && (
        <>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-step-12">
            <dt className="text-text-2">Bản đang dùng</dt>
            <dd className="text-text-0">
              {short(state.current)}
              {state.date && ` · ${new Date(state.date).toLocaleDateString("vi-VN")}`}
            </dd>
            <dt className="text-text-2">Bản mới nhất</dt>
            <dd className="text-text-0">{short(state.latest) || "Chưa rõ"}</dd>
            {state.checked && (
              <>
                <dt className="text-text-2">Kiểm tra lúc</dt>
                <dd className="text-text-0">
                  {new Date(state.checked).toLocaleString("vi-VN", {
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                </dd>
              </>
            )}
          </dl>
          {newer && state.changes.length > 0 && (
            <div className="flex flex-col gap-2">
              <h4 className="text-step-12 font-semibold text-text-0">Có gì mới</h4>
              <ul className="flex list-disc flex-col gap-1 pl-5 text-step-12 text-text-1">
                {state.changes.map((change, n) => (
                  <li key={n}>{change}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex items-center gap-3">
            <p className="flex-1 text-step-12 text-text-1">
              Tự cập nhật
              <span className="block text-text-2">
                App hỏi GitHub vài lần mỗi ngày, tải sẵn, rồi thay vào lần mở app sau. Phim, đoạn
                chat và cài đặt của bạn giữ nguyên.
              </span>
            </p>
            <Toggle
              label="Tự cập nhật"
              checked={state.auto}
              disabled={working}
              onCommit={(on) => void attempt(() => changeUpdates({ act: "auto", on }))}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {newer && !state.ready && !state.large && (
              <Button
                variant="primary"
                disabled={working}
                icon={<DownloadSimple size={14} />}
                onClick={() => void attempt(() => changeUpdates({ act: "get" }))}
              >
                {working ? "Đang tải…" : "Tải bản mới"}
              </Button>
            )}
            <Button
              disabled={working}
              icon={<ArrowsClockwise size={14} />}
              onClick={() => void attempt(() => changeUpdates({ act: "look" }))}
            >
              Kiểm tra ngay
            </Button>
          </div>
        </>
      )}
      {(error || state?.error) && (
        <p role="alert" className="text-step-12 text-danger-ink">
          {error ?? state?.error}
        </p>
      )}
      <a
        href={REPO}
        target="_blank"
        rel="noreferrer"
        className="self-start text-step-12 text-accent-ink underline"
      >
        Xem trên GitHub
      </a>
    </section>
  );
}
