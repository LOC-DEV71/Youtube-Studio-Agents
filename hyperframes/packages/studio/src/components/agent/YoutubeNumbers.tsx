import { useCallback, useEffect, useState } from "react";
import type { YoutubeCard, YoutubeStatus } from "../../../vite.agent.library";
import { Button, cn } from "../ui";
import { agentJson, messageOf } from "./agentStore";

const SERVICES = [
  ["YouTube Data API", "youtube"],
  ["YouTube Analytics API", "youtubeanalytics"],
  ["YouTube Reporting API", "youtubereporting"],
];
const number = (value: number) => value.toLocaleString("vi-VN");

/** Beside the 28 days before, when there was anything to compare with. */
function Change({ now, before }: { now: number; before: number }) {
  if (!before) return null;
  const change = Math.round(((now - before) / before) * 100);
  return (
    <span className={change < 0 ? "text-danger-ink" : "text-text-1"}>
      {" "}
      ({change > 0 ? "+" : ""}
      {number(change)}%)
    </span>
  );
}

function Channel({
  card,
  busy,
  onRemove,
}: {
  card: YoutubeCard;
  busy: boolean;
  onRemove: () => void;
}) {
  return (
    <li className="flex items-start gap-2 rounded-md bg-bg-1 px-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="truncate text-step-12 font-semibold text-text-0" data-no-translate>
          {card.title}
        </p>
        {card.problem ? (
          <p className="text-step-12 text-danger-ink">{card.problem}</p>
        ) : (
          <p className="text-step-12 text-text-2" data-no-translate>
            {number(card.subscribers ?? 0)} người đăng ký · {number(card.videos ?? 0)} video · 28
            ngày: {number(card.views ?? 0)} lượt xem
            <Change now={card.views ?? 0} before={card.viewsBefore ?? 0} />,{" "}
            {number(card.hours ?? 0)} giờ xem
          </p>
        )}
      </div>
      <Button size="sm" onClick={onRemove} disabled={busy}>
        Disconnect
      </Button>
    </li>
  );
}

/** Each channel signs in once. The sign-ins stay with this computer's own server. */
export function YoutubeNumbers() {
  const [status, setStatus] = useState<YoutubeStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const act = useCallback(async (path: string, body?: object) => {
    setBusy(true);
    setError(null);
    try {
      const init = body && { method: "POST", body: JSON.stringify(body) };
      const said = await agentJson<Partial<YoutubeStatus>>(path, init);
      setStatus((old) => ({ channels: [], hasKey: false, waiting: false, ...old, ...said }));
    } catch (failure) {
      setError(messageOf(failure));
    }
    setBusy(false);
  }, []);
  useEffect(() => void act("youtube"), [act]);

  // The sign-in happens in the browser; this page only asks whether it is done.
  const waiting = status?.waiting === true;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(
      () => void agentJson<YoutubeStatus>("youtube").then(setStatus, () => {}),
      2000,
    );
    return () => clearInterval(timer);
  }, [waiting]);

  const channels = status?.channels ?? [];
  const problem = error ?? status?.problem;
  return (
    <section className="glass flex flex-col gap-3 p-6">
      <h3 className="text-step-13 font-semibold text-text-0">Channel numbers</h3>
      <p className="text-step-12 text-text-2">
        Kaori and the assistants read the real numbers of your channels: views, where people leave
        and which thumbnails get clicked. They can only read, never post or change anything.
      </p>
      {channels.length > 0 && (
        <ul className="flex flex-col gap-2">
          {channels.map((card) => (
            <Channel
              key={card.id}
              card={card}
              busy={busy}
              onRemove={() => void act("youtube", { id: card.id })}
            />
          ))}
        </ul>
      )}
      {status && !status.hasKey && (
        <p className="text-step-12 text-text-1">
          Paste the two codes under Google Drive first. YouTube uses the same ones.
        </p>
      )}
      {status?.hasKey &&
        (channels.length === 0 || problem || channels.some((card) => card.problem)) && (
          <ol className="flex list-decimal flex-col gap-1 pl-5 text-step-12 text-text-2">
            <li>
              <span>Open each of these three and press Enable:</span>{" "}
              {SERVICES.map(([name, service], n) => (
                <span key={service} data-no-translate>
                  {n > 0 && ", "}
                  <a
                    className="text-accent-ink underline"
                    target="_blank"
                    rel="noreferrer"
                    href={`https://console.cloud.google.com/apis/library/${service}.googleapis.com?project=${status.project ?? ""}`}
                  >
                    {name}
                  </a>
                </span>
              ))}
            </li>
            <li>Press Add a channel, choose the account and the channel, and tick every box.</li>
            <li>
              When Google says the app is not verified, press Advanced and go on: it is your own
              app.
            </li>
          </ol>
        )}
      {waiting && (
        <p className="text-step-12 text-text-1">
          Finish signing in in the browser that opened. This page notices by itself.
        </p>
      )}
      {problem && <p className="text-step-12 text-danger-ink">{problem}</p>}
      <div className={cn("mt-auto flex flex-wrap gap-2", !status?.hasKey && "hidden")}>
        <Button
          variant="primary"
          onClick={() => void act("youtube/signin", {})}
          disabled={busy || !status?.hasKey}
        >
          Add a channel
        </Button>
        {channels.length > 0 && (
          <Button onClick={() => void act("youtube")} disabled={busy}>
            Check again
          </Button>
        )}
      </div>
    </section>
  );
}
