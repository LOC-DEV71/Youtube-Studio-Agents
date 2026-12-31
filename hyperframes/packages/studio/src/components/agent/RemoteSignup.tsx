import { useEffect, useRef, useState } from "react";
import { ArrowLeft } from "@phosphor-icons/react";
import type { Order } from "../../../vite.agent.signup";
import { Button } from "../ui";
import { messageOf } from "./agentStore";
import { QrCode } from "./QrCode";
import { remoteAct, useRemote } from "./remoteHands";

const LOOK_EVERY = 5000;

/** The bank code for an address of one's own; closes itself when the money has come. */
export function RemoteSignup({ onBack }: { onBack: () => void }) {
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [again, setAgain] = useState(0);
  const [now, setNow] = useState(Date.now);
  const done = useRef(onBack);
  done.current = onBack;

  useEffect(() => {
    let gone = false;
    setError(null);
    setOrder(null);
    remoteAct<{ order: Order }>("order").then(
      (said) => !gone && setOrder(said.order),
      (failure) => !gone && setError(messageOf(failure)),
    );
    return () => {
      gone = true;
    };
  }, [again]);

  useEffect(() => {
    if (!order) return;
    setNow(Date.now());
    let gone = false;
    const timer = setInterval(() => {
      setNow(Date.now());
      remoteAct<{ paid: boolean }>("paid")
        .then(async ({ paid }) => {
          if (!paid || gone) return;
          useRemote.setState({ status: await remoteAct("state") });
          done.current();
        })
        .catch(() => {}); // The next look tries again.
    }, LOOK_EVERY);
    return () => {
      gone = true;
      clearInterval(timer);
    };
  }, [order]);

  const minutes = order ? Math.ceil((order.until - now) / 60_000) : 0;
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-step-13 font-semibold text-text-0">Địa chỉ riêng cho máy này</h3>
      {!order && !error && (
        <p role="status" className="text-step-13 text-text-1">
          Đang tạo mã thanh toán…
        </p>
      )}
      {order && minutes > 0 && (
        <div className="flex flex-col items-center gap-3">
          <QrCode text={order.qr} label="Mã QR để chuyển khoản" />
          <p className="text-step-16 font-semibold text-text-0">
            {`${order.amount.toLocaleString("vi-VN")}đ cho ${order.days} ngày`}
          </p>
          <p role="status" className="text-center text-step-12 text-text-1">
            {`Đang chờ tiền vào. Mã còn dùng được ${minutes} phút.`}
          </p>
        </div>
      )}
      {order && minutes <= 0 && (
        <p role="status" className="text-step-13 text-text-1">
          Mã đã hết hạn. Nếu bạn vừa chuyển tiền thì cứ để bảng này mở, app vẫn đang kiểm tra.
        </p>
      )}
      <ul className="flex list-disc flex-col gap-1 pl-5 text-step-12 text-text-2">
        <li>Quét bằng app ngân hàng Việt Nam.</li>
        <li>Trả một lần, không tự trừ tiền. Hết hạn thì gia hạn nếu muốn.</li>
        <li>
          Không phải cài gì. Địa chỉ giữ nguyên, điện thoại không phải quét lại mỗi lần mở app.
        </li>
      </ul>
      {error && (
        <p role="alert" className="text-step-12 text-danger-ink">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button icon={<ArrowLeft size={14} />} onClick={onBack}>
          Quay lại
        </Button>
        {(error || (order && minutes <= 0)) && (
          <Button variant="primary" onClick={() => setAgain((n) => n + 1)}>
            Tạo mã mới
          </Button>
        )}
      </div>
    </section>
  );
}
