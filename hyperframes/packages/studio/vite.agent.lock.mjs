/**
 * The app's lock: a password, a face seen by the camera, and a code by e-mail when the password is
 * forgotten. It keeps other people at this computer out of the app; it does not encrypt the films.
 */
import { randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { connect } from "node:tls";

const COOKIE = "studio-lock";
const FACE_LENGTH = 128;
/** The library calls 0.6 the same person; stricter, since a stranger getting in is the worse mistake. */
const SAME_FACE = 0.45;
const CODE_LASTS = 10 * 60_000;

const hashOf = (password, salt) => scryptSync(password, Buffer.from(salt, "hex"), 32);
const same = (a, b) => a.length === b.length && timingSafeEqual(a, b);
const distance = (a, b) => Math.sqrt(a.reduce((sum, value, i) => sum + (value - b[i]) ** 2, 0));
const isFace = (face) =>
  Array.isArray(face) && face.length === FACE_LENGTH && face.every(Number.isFinite);
const hidden = (email) => email.replace(/^(.{2}).*(@.*)$/, "$1•••$2");

/** One plain-text message through Gmail, signed in with an app password. */
export function sendGmail({ email, appPassword }, subject, text) {
  const steps = [
    ["EHLO localhost", 250],
    [`AUTH PLAIN ${Buffer.from(`\0${email}\0${appPassword}`).toString("base64")}`, 235],
    [`MAIL FROM:<${email}>`, 250],
    [`RCPT TO:<${email}>`, 250],
    ["DATA", 354],
    [
      [
        `From: ${email}`,
        `To: ${email}`,
        `Subject: =?UTF-8?B?${Buffer.from(subject).toString("base64")}?=`,
        "Content-Type: text/plain; charset=utf-8",
        "Content-Transfer-Encoding: base64",
        "",
        Buffer.from(text).toString("base64"),
        ".",
      ].join("\r\n"),
      250,
    ],
  ];
  return new Promise((done, fail) => {
    const socket = connect({ host: "smtp.gmail.com", port: 465, servername: "smtp.gmail.com" });
    const end = (error) => {
      socket.destroy();
      if (error) fail(error);
      else done();
    };
    let step = -1;
    let buffer = "";
    socket.setTimeout(20_000, () => end(new Error("Gmail did not answer.")));
    socket.on("error", end);
    socket.on("close", () => fail(new Error("Gmail closed the connection.")));
    socket.on("data", (chunk) => {
      buffer += chunk;
      // An answer may take several lines; the last one has a space after its number.
      const answer = /^(\d{3}) .*\r\n$/m.exec(buffer);
      if (!answer) return;
      buffer = "";
      const wanted = step < 0 ? 220 : steps[step][1];
      if (Number(answer[1]) !== wanted)
        return end(
          new Error(
            step === 1
              ? "Gmail refused the app password."
              : `Gmail did not take the message (${answer[1]}).`,
          ),
        );
      step += 1;
      if (step === steps.length) return end();
      socket.write(`${steps[step][0]}\r\n`);
    });
  });
}

export function createLock(folder = join(homedir(), ".studio-lam-phim"), send = sendGmail) {
  const file = join(folder, "lock.json");
  const open = new Set();
  let wrong = 0;
  let waitUntil = 0;
  let code = null;

  // Only a missing file means "no lock": a damaged or unreadable one must not open the app.
  const read = () =>
    readFile(file, "utf8").then(JSON.parse, (error) => {
      if (error.code === "ENOENT") return {};
      throw error;
    });
  const write = async (lock) => {
    await mkdir(folder, { recursive: true });
    await writeFile(`${file}.tmp`, JSON.stringify(lock), { mode: 0o600 });
    await rename(`${file}.tmp`, file);
  };
  const tokenOf = (cookies) => new RegExp(`${COOKIE}=([0-9a-f]{64})`).exec(cookies ?? "")?.[1];
  const letIn = () => {
    const token = randomBytes(32).toString("hex");
    open.add(token);
    return { ok: true, cookie: `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/` };
  };
  const right = (lock, password) =>
    same(hashOf(String(password ?? ""), lock.salt), Buffer.from(lock.hash, "hex"));
  const guarded = (check) => {
    if (Date.now() < waitUntil) throw new Error("Too many wrong tries. Wait 30 seconds.");
    if (check()) {
      wrong = 0;
      return;
    }
    wrong += 1;
    if (wrong % 5 === 0) waitUntil = Date.now() + 30_000;
    throw new Error("That is not right.");
  };
  const withPassword = (lock, password) => {
    if (typeof password !== "string" || password.length < 4)
      throw new Error("Use at least 4 characters.");
    const salt = randomBytes(16).toString("hex");
    return { ...lock, salt, hash: hashOf(password, salt).toString("hex") };
  };

  const isOpen = async (cookies) => !(await read()).hash || open.has(tokenOf(cookies));

  /**
   * `action` is what follows /api/agent/lock/.
   * @param {string} action
   * @param {any} data
   * @param {string | undefined} cookies
   * @returns {Promise<any>}
   */
  async function act(action, data, cookies) {
    const lock = await read();
    const unlocked = !lock.hash || open.has(tokenOf(cookies));
    if (action === "state") {
      return {
        enabled: Boolean(lock.hash),
        face: Boolean(lock.faces?.length),
        recovery: lock.recovery ? hidden(lock.recovery.email) : null,
        unlocked,
      };
    }
    if (action === "open") {
      if (!lock.hash) return { ok: true };
      if (data.face) {
        if (!isFace(data.face)) throw new Error("No face was seen.");
        const known = (lock.faces ?? []).some((face) => distance(face, data.face) < SAME_FACE);
        return known ? letIn() : { ok: false };
      }
      guarded(() => right(lock, data.password));
      return letIn();
    }
    if (action === "forgot") {
      if (!lock.recovery) throw new Error("No e-mail was set up for a forgotten password.");
      if (code && Date.now() < code.madeAt + 60_000)
        throw new Error("A code was just sent. Wait a minute.");
      const made = String(randomInt(1_000_000)).padStart(6, "0");
      code = { text: made, madeAt: Date.now(), tries: 0 };
      try {
        await send(
          lock.recovery,
          "Mã mở Studio Làm Phim",
          `Mã của bạn: ${made}\nMã dùng được trong 10 phút.`,
        );
      } catch (error) {
        code = null;
        throw error;
      }
      return { ok: true };
    }
    if (action === "reset") {
      if (!code || Date.now() > code.madeAt + CODE_LASTS || code.tries >= 5)
        throw new Error("This code no longer works. Ask for a new one.");
      code.tries += 1;
      if (!same(Buffer.from(String(data.code ?? "").trim()), Buffer.from(code.text)))
        throw new Error("That is not right.");
      await write(withPassword(lock, data.password));
      code = null;
      open.clear();
      return letIn();
    }
    if (!unlocked) throw new Error("The app is locked.");
    if (action === "close") {
      open.clear();
      return { ok: true };
    }
    if (action === "password") {
      if (lock.hash) guarded(() => right(lock, data.current));
      if (!data.password) {
        // Without a password there is no lock, and a face kept for nothing should not be kept.
        const { recovery } = lock;
        if (recovery) await write({ recovery });
        else await rm(file, { force: true });
        return { ok: true };
      }
      await write(withPassword(lock, data.password));
      return letIn();
    }
    if (action === "face") {
      const { faces } = data;
      if (!lock.hash) throw new Error("Set a password first.");
      if (!Array.isArray(faces) || faces.length > 10 || !faces.every(isFace))
        throw new Error("No face was seen.");
      await write({ ...lock, faces });
      return { ok: true };
    }
    if (action === "recovery") {
      const email = String(data.email ?? "").trim();
      const appPassword = String(data.appPassword ?? "").replace(/\s/g, "");
      if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) throw new Error("Type a Gmail address.");
      if (!/^[a-z]{16}$/i.test(appPassword)) throw new Error("An app password has 16 letters.");
      const recovery = { email, appPassword };
      // Proved now, not on the day the password is forgotten.
      await send(
        recovery,
        "Studio Làm Phim",
        "Thư thử: khi quên mật khẩu, mã sẽ gửi về địa chỉ này.",
      );
      await write({ ...lock, recovery });
      return { ok: true };
    }
    return undefined;
  }

  return { act, isOpen };
}
