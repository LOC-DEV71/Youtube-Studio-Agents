import { useEffect, useState } from "react";
import type { DriveStatus } from "../../../vite.agent.library";
import { Button } from "../ui";
import { agentJson, messageOf } from "./agentStore";

const BOX =
  "h-ctl w-full min-w-0 rounded-md border border-border-input bg-input px-2 text-step-12 text-text-0";
const size = (bytes: number) =>
  bytes >= 1e12
    ? `${(bytes / 1024 ** 4).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} TB`
    : `${(bytes / 1024 ** 3).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} GB`;

function SpaceLeft({ used, limit }: { used: number; limit?: number }) {
  if (!limit) {
    return (
      <p className="text-step-12 text-text-1" data-no-translate>
        Đã dùng {size(used)}, không giới hạn dung lượng
      </p>
    );
  }
  const share = Math.min(100, (used / limit) * 100);
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-step-12 text-text-1" data-no-translate>
        Còn trống {size(Math.max(0, limit - used))} · đã dùng {size(used)} / {size(limit)}
      </p>
      <div
        role="meter"
        aria-label="Dung lượng Google Drive đã dùng"
        aria-valuenow={Math.round(share)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 overflow-hidden rounded-full bg-bg-1"
      >
        <div
          className="h-full rounded-full bg-accent"
          style={{ width: `${Math.max(1, share)}%` }}
        />
      </div>
    </div>
  );
}

/** The two codes go to this computer's own server and stay there; the page never gets them back. */
export function DriveSettings() {
  const [status, setStatus] = useState<DriveStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [codes, setCodes] = useState({ id: "", secret: "" });

  const act = async (path: string, body?: object) => {
    setBusy(true);
    setError(null);
    try {
      const init = body && { method: "POST", body: JSON.stringify(body) };
      const said = await agentJson<DriveStatus>(path, init);
      setStatus((old) => ({ ...old, ...said }) as DriveStatus);
      return true;
    } catch (failure) {
      setError(messageOf(failure));
      return false;
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => void act("drive"), []);

  // The sign-in happens in the browser; this page only asks whether it is done.
  const waiting = status?.waiting === true;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(
      () => void agentJson<DriveStatus>("drive").then(setStatus, () => {}),
      2000,
    );
    return () => clearInterval(timer);
  }, [waiting]);

  const save = async () => {
    if (await act("drive", codes)) setCodes({ id: "", secret: "" });
  };
  const problem = error ?? status?.problem;
  return (
    <section className="glass flex flex-col gap-3 p-6">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-step-13 font-semibold text-text-0">Google Drive</h3>
        {status?.signedIn && (
          <p className="min-w-0 truncate text-step-12 text-text-2" data-no-translate>
            {status.account}
          </p>
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          {status?.signedIn && (
            <Button size="sm" onClick={() => void act("drive")} disabled={busy}>
              Check again
            </Button>
          )}
          {status?.hasKey && (
            <Button
              size="sm"
              onClick={() => void act("drive", {}).then(() => act("drive"))}
              disabled={busy}
            >
              Disconnect
            </Button>
          )}
        </div>
      </div>
      <p className="text-step-12 text-text-2">
        Tell Kaori to put a film on Drive and clean up; the film assistants cannot. Kaori sends the
        project and the finished videos, compares every file, and only then deletes the big files
        here.
      </p>
      {status?.signedIn ? (
        <SpaceLeft used={status.used ?? 0} limit={status.limit} />
      ) : (
        <>
          {!status?.hasKey && (
            <ol className="flex list-decimal flex-col gap-1 pl-5 text-step-12 text-text-2">
              <li>
                Open console.cloud.google.com, make a project and enable Google Drive API there.
              </li>
              <li>In Google Auth Platform choose External, then press Publish app.</li>
              <li>Under Clients make one of the type Desktop app and copy its two codes here.</li>
            </ol>
          )}
          <input
            type="password"
            autoComplete="off"
            aria-label="Client ID"
            placeholder={status?.hasKey ? "Codes saved. Paste others to replace them" : "Client ID"}
            value={codes.id}
            onChange={(event) => setCodes({ ...codes, id: event.target.value })}
            className={BOX}
          />
          <input
            type="password"
            autoComplete="off"
            aria-label="Client secret"
            placeholder="Client secret"
            value={codes.secret}
            onChange={(event) => setCodes({ ...codes, secret: event.target.value })}
            className={BOX}
          />
        </>
      )}
      {waiting && (
        <p className="text-step-12 text-text-1">
          Finish signing in in the browser that opened. This page notices by itself.
        </p>
      )}
      {problem && <p className="text-step-12 text-danger-ink">{problem}</p>}
      {!status?.signedIn || status.problem ? (
        <div className="flex flex-wrap gap-2">
          {!status?.signedIn && (
            <Button onClick={() => void save()} disabled={busy || !codes.id.trim()}>
              Save the codes
            </Button>
          )}
          {status?.hasKey && (!status.signedIn || status.problem) && (
            <Button variant="primary" onClick={() => void act("drive/signin", {})} disabled={busy}>
              Sign in with Google
            </Button>
          )}
        </div>
      ) : null}
    </section>
  );
}
