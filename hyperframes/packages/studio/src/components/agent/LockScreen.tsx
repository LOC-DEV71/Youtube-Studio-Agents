import { useState, type FormEvent } from "react";
import { LockKey, ScanSmiley } from "@phosphor-icons/react";
import { Button } from "../ui";
import { messageOf } from "./agentStore";
import { FaceCamera } from "./faceCamera";
import { lockAct, useLock } from "./lockStore";

const FIELD =
  "h-10 w-full rounded-md border border-border-input bg-input px-3 text-step-13 text-text-0";

export function LockScreen() {
  const lock = useLock((store) => store.state);
  const [way, setWay] = useState<"password" | "face" | "code">("password");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A fresh page: everything it asked for while locked was refused.
  const enter = () => window.location.reload();
  const attempt = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (failure) {
      setError(messageOf(failure));
    }
    setBusy(false);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void attempt(async () => {
      if (way === "code") await lockAct("reset", { code, password });
      else await lockAct("open", { password });
      enter();
    });
  };
  const go = (next: typeof way) => {
    setWay(next);
    setPassword("");
    setError(null);
  };

  return (
    <div className="grid h-full w-full place-items-center">
      <form onSubmit={submit} className="app-page glass flex w-[380px] flex-col gap-4 p-8">
        <LockKey size={32} aria-hidden className="text-accent-ink" />
        <h1 className="text-xl font-semibold text-text-0">The app is locked</h1>
        {way === "face" && (
          <FaceCamera
            onFace={async (face) => {
              const { ok } = await lockAct("open", { face });
              if (ok) enter();
              return ok;
            }}
          />
        )}
        {way === "code" && (
          <>
            <p className="text-step-12 text-text-2">
              <span>The code was sent to</span> <span data-no-translate>{lock?.recovery}</span>
            </p>
            <input
              aria-label="Code from the e-mail"
              placeholder="Code from the e-mail"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              value={code}
              onChange={(event) => setCode(event.target.value)}
              className={FIELD}
            />
          </>
        )}
        {way !== "face" && (
          <>
            <input
              key={way}
              type="password"
              aria-label={way === "code" ? "New password" : "Password"}
              placeholder={way === "code" ? "New password" : "Password"}
              autoComplete={way === "code" ? "new-password" : "current-password"}
              autoFocus={way === "password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={FIELD}
            />
            <Button type="submit" variant="primary" disabled={busy || !password}>
              {way === "code" ? "Change password and open" : "Open with password"}
            </Button>
          </>
        )}
        {error && (
          <p role="alert" className="text-step-12 text-danger-ink">
            {error}
          </p>
        )}
        {way !== "password" && <Button onClick={() => go("password")}>Use the password</Button>}
        {way === "password" && lock?.face && (
          <Button icon={<ScanSmiley size={16} />} onClick={() => go("face")}>
            Open with your face
          </Button>
        )}
        {way === "password" && lock?.recovery && (
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() =>
              void attempt(async () => {
                await lockAct("forgot");
                go("code");
              })
            }
          >
            Forgot the password
          </Button>
        )}
      </form>
    </div>
  );
}
