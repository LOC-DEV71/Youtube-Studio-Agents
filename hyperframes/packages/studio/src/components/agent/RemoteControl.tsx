import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Copy, DeviceMobile, X } from "@phosphor-icons/react";
import { useStudioShellContext } from "../../contexts/StudioContext";
import { Button, IconButton, Toggle, cn } from "../ui";
import { useDialogBehavior } from "../ui/useDialogBehavior";
import { messageOf } from "./agentStore";
import { openFilmName } from "./filmActions";
import { NAV_BUTTON } from "./navStyle";
import { QrCode } from "./QrCode";
import { RemoteChoices } from "./RemoteChoices";
import { RemoteSignup } from "./RemoteSignup";
import { refreshRemote, remoteAct, startRemoteHands, useExporting, useRemote } from "./remoteHands";

const LOOK_EVERY = 4000;

const day = (time: number) =>
  new Date(time).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });

function RemoteDialog({ onClose }: { onClose: () => void }) {
  const status = useRemote((state) => state.status);
  const box = useRef<HTMLDivElement>(null);
  const [code, setCode] = useState<{ link: string; until: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [signing, setSigning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { requestClose } = useDialogBehavior({ open: true, onClose, containerRef: box });
  const known = status?.devices.length ?? 0;
  const before = useRef(known);

  useEffect(() => {
    const look = () => {
      void refreshRemote().catch((failure) => setError(messageOf(failure)));
      setCode((shown) => (shown && Date.now() > shown.until ? null : shown));
    };
    look();
    const timer = setInterval(look, LOOK_EVERY);
    return () => clearInterval(timer);
  }, []);
  // One more phone means the code on screen has been used.
  useEffect(() => {
    if (known > before.current) setCode(null);
    before.current = known;
  }, [known]);

  const attempt = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    await work().catch((failure) => setError(messageOf(failure)));
    setBusy(false);
  };
  const flip = (on: boolean) =>
    attempt(async () => {
      setCode(null);
      useRemote.setState({ status: await remoteAct("switch", { on }) });
    });
  const pair = () =>
    attempt(async () => {
      setCopied(false);
      setCode(await remoteAct<{ link: string; until: number }>("pair"));
    });
  const forget = (id: string) =>
    attempt(async () => useRemote.setState({ status: await remoteAct("forget", { id }) }));

  const state = !status?.on
    ? "Đang tắt. Không ai vào được từ bên ngoài."
    : status.linked
      ? "Đang bật, điện thoại vào được."
      : "Đang nối ra ngoài…";

  return createPortal(
    <div
      className="fixed inset-0 z-100 flex items-center justify-center bg-black/60 p-6"
      onClick={requestClose}
    >
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label="Điều khiển từ xa"
        tabIndex={-1}
        data-no-translate
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-full w-full max-w-md flex-col gap-4 overflow-y-auto rounded-3xl border border-border-strong bg-raised p-6 shadow-2xl outline-hidden"
      >
        <header className="flex items-center gap-3">
          <h2 className="flex-1 text-step-16 font-semibold text-text-0">Điều khiển từ xa</h2>
          <IconButton aria-label="Đóng" icon={<X size={16} />} onClick={requestClose} />
        </header>
        {signing ? (
          <RemoteSignup onBack={() => setSigning(false)} />
        ) : status && !status.ready ? (
          <RemoteChoices onSignUp={() => setSigning(true)} />
        ) : (
          <>
            <div className="flex items-center gap-3">
              <p role="status" className="flex-1 text-step-13 text-text-1">
                {state}
              </p>
              <Toggle
                label="Bật điều khiển từ xa"
                checked={status?.on === true}
                disabled={busy || !status}
                onCommit={(on) => void flip(on)}
              />
            </div>
            {status?.changing && (
              <div className="flex items-center gap-3">
                <p className="flex-1 text-step-12 text-text-1">
                  Địa chỉ miễn phí đổi mỗi lần mở app, nên lần sau cần quét mã lại.
                </p>
                <Button size="sm" onClick={() => setSigning(true)}>
                  Lấy địa chỉ riêng
                </Button>
              </div>
            )}
            {status?.until && (
              <div className="flex items-center gap-3">
                <p className="flex-1 text-step-12 text-text-1">
                  {`Địa chỉ riêng dùng được tới ${day(status.until)}.`}
                </p>
                <Button size="sm" onClick={() => setSigning(true)}>
                  Gia hạn
                </Button>
              </div>
            )}
            <p className="text-step-12 text-text-2">
              Điện thoại nhắn được trợ lý, mở phim và đoạn chat, xem tiến độ xuất. Phim và tin nhắn
              vẫn nằm trong máy này; máy phải bật và app phải mở.
            </p>
          </>
        )}
        {!signing && status?.on && status.linked && !code && (
          <Button variant="primary" disabled={busy} onClick={() => void pair()}>
            Ghép điện thoại
          </Button>
        )}
        {!signing && status?.on && code && (
          <div className="flex flex-col items-center gap-3">
            <QrCode text={code.link} label="Mã QR để ghép điện thoại" />
            <p className="text-center text-step-12 text-text-2">
              Mở camera điện thoại, quét mã rồi bấm vào đường dẫn. Mã dùng một lần, trong 5 phút.
              Đừng gửi cho người khác.
            </p>
            <Button
              icon={copied ? <Check size={14} /> : <Copy size={14} />}
              onClick={() =>
                void attempt(() =>
                  navigator.clipboard.writeText(code.link).then(() => setCopied(true)),
                )
              }
            >
              {copied ? "Đã chép" : "Chép đường dẫn"}
            </Button>
          </div>
        )}
        {!signing && known > 0 && (
          <section className="flex flex-col gap-2">
            <h3 className="text-step-12 font-semibold text-text-0">Máy đã ghép</h3>
            <ul className="flex flex-col gap-2">
              {status?.devices.map(({ id, name, added, here }) => (
                <li key={id} className="flex items-center gap-3 rounded-lg bg-bg-1 px-3 py-2">
                  <DeviceMobile size={20} aria-hidden className="shrink-0 text-accent-ink" />
                  <p className="min-w-0 flex-1 text-step-12 text-text-1">
                    {name}
                    <span className="block text-step-11 text-text-2">
                      {here ? "Đang xem" : `Ghép lúc ${day(added)}`}
                    </span>
                  </p>
                  <Button size="sm" disabled={busy} onClick={() => void forget(id)}>
                    Gỡ
                  </Button>
                </li>
              ))}
            </ul>
            <p className="text-step-11 text-text-2">
              Máy đã ghép ra lệnh được như bạn ngồi trước app. Mất điện thoại thì bấm Gỡ.
            </p>
          </section>
        )}
        {(error || status?.error) && (
          <p role="alert" className="text-step-12 text-danger-ink">
            {error ?? status?.error}
          </p>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** In the bar of pages: opens the switch, and shows whether it is on. */
export function RemoteButton({ narrow }: { narrow: boolean }) {
  const on = useRemote((state) => state.status?.on === true);
  const [open, setOpen] = useState(false);
  const title = on ? "Điều khiển từ xa: đang bật" : "Điều khiển từ xa: đang tắt";

  useEffect(() => void refreshRemote().catch(() => {}), []);
  useEffect(() => (on ? startRemoteHands() : undefined), [on]);

  return (
    <>
      <button
        type="button"
        aria-label={title}
        title={title}
        data-no-translate
        onClick={() => setOpen(true)}
        className={cn(NAV_BUTTON, "mt-auto", narrow && "justify-center")}
      >
        <DeviceMobile
          size={20}
          aria-hidden
          weight={on ? "fill" : "regular"}
          className={cn("shrink-0", on && "text-accent-ink")}
        />
        {!narrow && <span className="flex-1">Điều khiển từ xa</span>}
        {!narrow && on && <span className="text-step-11 text-accent-ink">Bật</span>}
      </button>
      {open && <RemoteDialog onClose={() => setOpen(false)} />}
    </>
  );
}

/** Beside the editor, which alone knows the exports it started. */
export function RemoteExports() {
  const { jobs } = useStudioShellContext().renderQueue;
  useEffect(() => {
    const film = openFilmName() ?? "";
    const exporting = (jobs as { id: string; status: string }[])
      .filter(({ status }) => status === "rendering")
      .map(({ id }) => ({ id, film }));
    useExporting.setState({ exporting });
  }, [jobs]);
  return null;
}
