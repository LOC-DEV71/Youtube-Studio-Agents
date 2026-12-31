import { useState } from "react";
import { ArrowLeft, Check, Coffee, Copy, Terminal } from "@phosphor-icons/react";
import { Button } from "../ui";

/** Where to sign up for the paid way. While it is empty the choice says it is not open yet. */
const SIGN_UP = "";
const INSTALL = "winget install --id Cloudflare.cloudflared";
const CARD =
  "flex w-full items-center gap-3 rounded-2xl border border-border-strong bg-bg-1 p-4 text-left";

function Guide({ onBack }: { onBack: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = () =>
    navigator.clipboard.writeText(INSTALL).then(
      () => setCopied(true),
      () => {}, // The command can still be selected by hand.
    );
  return (
    <section className="flex flex-col gap-3 text-step-13 text-text-1">
      <h3 className="text-step-13 font-semibold text-text-0">Tự cài miễn phí với Cloudflare</h3>
      <ol className="flex list-decimal flex-col gap-3 pl-5">
        <li>Bấm phím Windows, gõ PowerShell rồi nhấn Enter.</li>
        <li>
          Dán lệnh này, nhấn Enter, chọn Yes khi Windows hỏi.
          <span className="mt-2 flex items-center gap-2">
            <code className="min-w-0 flex-1 rounded-lg bg-bg-1 px-3 py-2 text-step-12 break-words text-text-0 select-text">
              {INSTALL}
            </code>
            <Button
              size="sm"
              icon={copied ? <Check size={14} /> : <Copy size={14} />}
              onClick={() => void copy()}
            >
              {copied ? "Đã chép" : "Chép"}
            </Button>
          </span>
        </li>
        <li>Quay lại đây. Cài xong thì công tắc tự hiện ra, bạn bật lên rồi quét mã.</li>
      </ol>
      <p className="text-step-12 text-text-2">
        Không cần tài khoản Cloudflare. App tự chạy cloudflared và chỉ mở cửa dành cho điện thoại.
        Đừng tự mở cổng 5190 ra ngoài, vì đó là cả app cùng phim và file trong máy.
      </p>
      <Button icon={<ArrowLeft size={14} />} onClick={onBack} className="self-start">
        Quay lại
      </Button>
    </section>
  );
}

/** For a computer without a way out yet: the two ways to get one. */
export function RemoteChoices() {
  const [guide, setGuide] = useState(false);
  if (guide) return <Guide onBack={() => setGuide(false)} />;
  const paid = (
    <>
      <Coffee size={28} aria-hidden className="shrink-0 text-accent-ink" />
      <span className="min-w-0 flex-1">
        <span className="block text-step-13 font-semibold text-text-0">Đăng ký, giá 1 USD</span>
        <span className="block text-step-12 text-text-2">
          Ủng hộ một tách cà phê, không phải tự cài gì
        </span>
      </span>
    </>
  );
  return (
    <div className="flex flex-col gap-3">
      <p className="text-step-13 text-text-1">
        Để điện thoại vào được từ bên ngoài, máy này cần một đường nối. Chọn một cách:
      </p>
      {SIGN_UP ? (
        <a href={SIGN_UP} target="_blank" rel="noreferrer" className={`${CARD} hover:bg-hover`}>
          {paid}
        </a>
      ) : (
        <div className={CARD}>
          {paid}
          <span className="shrink-0 text-step-11 text-text-2">Sắp mở</span>
        </div>
      )}
      <button
        type="button"
        onClick={() => setGuide(true)}
        className={`${CARD} cursor-pointer hover:bg-hover`}
      >
        <Terminal size={28} aria-hidden className="shrink-0 text-accent-ink" />
        <span className="min-w-0 flex-1">
          <span className="block text-step-13 font-semibold text-text-0">Tự cài, miễn phí</span>
          <span className="block text-step-12 text-text-2">
            Xem hướng dẫn cài cloudflared, chỉ một lệnh
          </span>
        </span>
      </button>
    </div>
  );
}
