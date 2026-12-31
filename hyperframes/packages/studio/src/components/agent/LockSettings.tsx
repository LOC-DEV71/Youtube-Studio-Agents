import { useEffect, useRef, useState } from "react";
import { Button } from "../ui";
import { messageOf, openInChrome, useAgentStore } from "./agentStore";
import { FaceCamera } from "./faceCamera";
import { lockAct, refreshLock, useLock } from "./lockStore";

const FIELD =
  "h-ctl w-full rounded-md border border-border-input bg-input px-2 text-step-12 text-text-0";
const PART = "glass flex flex-col gap-3 p-6";
const FACES = 5;

export function LockSettings() {
  const lock = useLock((store) => store.state);
  const account = useAgentStore((store) => store.chromeAccount);
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState(account);
  const [appPassword, setAppPassword] = useState("");
  const [watching, setWatching] = useState(false);
  const [seen, setSeen] = useState(0);
  const faces = useRef<number[][]>([]);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ part: string; text: string; bad: boolean } | null>(null);

  useEffect(() => setEmail((typed) => typed || account), [account]);

  const attempt = async (part: string, text: string, work: () => Promise<unknown>) => {
    setBusy(true);
    setSaid(null);
    try {
      await work();
      await refreshLock();
      setSaid({ part, text, bad: false });
    } catch (error) {
      setSaid({ part, text: messageOf(error), bad: true });
    }
    setBusy(false);
  };
  const changePassword = (next: string, text: string) =>
    attempt("password", text, async () => {
      await lockAct("password", { current, password: next });
      setCurrent("");
      setPassword("");
    });
  const remember = async (face: number[]) => {
    faces.current.push(face);
    setSeen(faces.current.length);
    if (faces.current.length < FACES) return false;
    setWatching(false);
    await attempt("face", "Your face is saved.", () => lockAct("face", { faces: faces.current }));
    return true;
  };
  const note = (part: string) =>
    said?.part === part && (
      <p
        role="status"
        className={said.bad ? "text-step-12 text-danger-ink" : "text-step-12 text-accent-ink"}
      >
        {said.text}
      </p>
    );

  return (
    <>
      <section className={PART}>
        <h3 className="text-step-13 font-semibold text-text-0">Password</h3>
        <p className="text-step-12 text-text-2">
          {lock?.enabled
            ? "The app asks for the password each time it is started."
            : "The app opens without a password now."}
        </p>
        {lock?.enabled && (
          <input
            type="password"
            autoComplete="current-password"
            aria-label="Current password"
            placeholder="Current password"
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
            className={FIELD}
          />
        )}
        <input
          type="password"
          autoComplete="new-password"
          aria-label="New password"
          placeholder="New password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className={FIELD}
        />
        <div className="flex gap-2">
          <Button
            variant="primary"
            disabled={busy || password.length < 4}
            onClick={() => void changePassword(password, "The password is set.")}
          >
            {lock?.enabled ? "Change password" : "Turn the lock on"}
          </Button>
          {lock?.enabled && (
            <Button
              disabled={busy || !current}
              onClick={() => void changePassword("", "The lock is off.")}
            >
              Turn the lock off
            </Button>
          )}
        </div>
        {note("password")}
      </section>
      <section className={PART}>
        <h3 className="text-step-13 font-semibold text-text-0">Face</h3>
        <p className="text-step-12 text-text-2">
          The app recognises you through the camera, on this computer only. No picture is kept. A
          good photo of you could fool it, so treat it as a shortcut, not as strong protection.
        </p>
        {watching && (
          <>
            <FaceCamera onFace={remember} />
            <p className="text-step-12 text-text-0" data-no-translate>
              {seen}/{FACES}
            </p>
          </>
        )}
        <div className="flex gap-2">
          <Button
            disabled={busy || !lock?.enabled}
            onClick={() => {
              faces.current = [];
              setSeen(0);
              setSaid(null);
              setWatching(!watching);
            }}
          >
            {watching ? "Cancel" : lock?.face ? "Scan my face again" : "Add my face"}
          </Button>
          {lock?.face && !watching && (
            <Button
              disabled={busy}
              onClick={() =>
                void attempt("face", "Your face is forgotten.", () =>
                  lockAct("face", { faces: [] }),
                )
              }
            >
              Forget my face
            </Button>
          )}
        </div>
        {!lock?.enabled && <p className="text-step-11 text-text-2">Set a password first.</p>}
        {note("face")}
      </section>
      <section className={PART}>
        <h3 className="text-step-13 font-semibold text-text-0">When the password is forgotten</h3>
        <p className="text-step-12 text-text-2">
          The app mails a code to your own Gmail. For that Google needs an app password: open the
          page, create one, paste its 16 letters here.
        </p>
        <div>
          <Button onClick={() => openInChrome("apppasswords")}>
            Open Google's app password page
          </Button>
        </div>
        <input
          type="email"
          aria-label="Gmail address"
          placeholder="name@gmail.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className={FIELD}
        />
        <input
          type="password"
          autoComplete="off"
          aria-label="App password, 16 letters"
          placeholder="App password, 16 letters"
          value={appPassword}
          onChange={(event) => setAppPassword(event.target.value)}
          className={FIELD}
        />
        <div>
          <Button
            variant="primary"
            disabled={busy || !email || !appPassword}
            onClick={() =>
              void attempt("mail", "Saved. A test message is in your inbox.", async () => {
                await lockAct("recovery", { email, appPassword });
                setAppPassword("");
              })
            }
          >
            Save and send a test
          </Button>
        </div>
        {lock?.recovery && (
          <p className="text-step-12 text-text-2">
            <span>Codes go to</span> <span data-no-translate>{lock.recovery}</span>
          </p>
        )}
        {note("mail")}
      </section>
    </>
  );
}
