/** Signing in with Google, for Google Drive and YouTube: in the person's browser, back to this computer only. */
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

/** Outside the films and the settings file, so sharing either never gives a sign-in away. */
export const SECRETS = join(homedir(), ".studio-lam-phim");
/** The person's own two codes, pasted under Google Drive and used for YouTube too. */
export const DRIVE_SECRET = join(SECRETS, "google-drive.json");
export const SIGN = "https://accounts.google.com/o/oauth2/v2/auth";
export const TOKEN = "https://oauth2.googleapis.com/token";

export const readJson = (file) => readFile(file, "utf8").then(JSON.parse, () => null);
export async function writeJson(file, value) {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(`${file}.tmp`, JSON.stringify(value, null, 1), { mode: 0o600 });
  await rename(`${file}.tmp`, file);
}

export async function askToken(fields, google, ended) {
  const response = await fetch(google.token, {
    method: "POST",
    body: new URLSearchParams(fields),
    signal: AbortSignal.timeout(30_000),
  });
  const said = await response.json().catch(() => ({}));
  if (response.ok) return said;
  if (said.error === "invalid_grant") throw new Error(ended);
  throw new Error(`Google: ${said.error_description ?? said.error ?? response.status}`);
}

/** Google refuses its sign-in page inside an app, so it opens in the person's browser. */
export function openBrowser(url) {
  spawn("rundll32", ["url.dll,FileProtocolHandler", url], { detached: true, stdio: "ignore" })
    .on("error", () => {})
    .unref();
}

/** One place to sign in: a new try ends the one before. */
export function signInDoor(ended) {
  let gate;
  const door = {
    problem: undefined,
    get waiting() {
      return Boolean(gate);
    },
    close() {
      gate?.close();
      gate?.closeAllConnections();
      gate = undefined;
    },
    /** Waits on this computer only, five minutes, for Google to send the browser back. */
    async open({ client, scope, google, show = openBrowser, name, keep }) {
      door.close();
      door.problem = undefined;
      const state = randomBytes(16).toString("hex");
      const verifier = randomBytes(32).toString("base64url");
      const server = createServer((req, res) => {
        const said = new URL(req.url ?? "/", "http://127.0.0.1").searchParams;
        if (said.get("state") !== state) return void res.writeHead(404).end();
        const finish = async () => {
          if (!said.get("code")) throw new Error("The sign-in was cancelled.");
          const given = await askToken(
            {
              grant_type: "authorization_code",
              code: said.get("code"),
              code_verifier: verifier,
              redirect_uri: back,
              client_id: client.id,
              client_secret: client.secret,
            },
            google,
            ended,
          );
          // On Google's page each right has its own tick, which can be left out.
          const rights = String(given.scope).split(" ");
          if (!scope.split(" ").every((one) => rights.includes(one)) || !given.refresh_token)
            throw new Error(`${name} was not ticked. Sign in again and tick it.`);
          await keep(given);
        };
        void finish()
          .then(
            () => `Đã kết nối ${name}. Bạn đóng thẻ này và quay lại app nhé.`,
            (error) => {
              door.problem = error.message;
              return "Chưa kết nối được. Bạn quay lại app để xem lý do nhé.";
            },
          )
          .then((text) => {
            res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
            res.end(`<!doctype html><title>Youtube Create</title><p>${text}</p>`, () => {
              if (gate === server) door.close();
            });
          });
      });
      await new Promise((ready, failed) => {
        server.once("error", failed);
        server.listen(0, "127.0.0.1", ready);
      });
      gate = server;
      const back = `http://127.0.0.1:${server.address().port}`;
      setTimeout(() => gate === server && door.close(), 5 * 60_000).unref();
      const asked = new URLSearchParams({
        client_id: client.id,
        redirect_uri: back,
        response_type: "code",
        scope,
        state,
        code_challenge: createHash("sha256").update(verifier).digest("base64url"),
        code_challenge_method: "S256",
        access_type: "offline",
        prompt: "consent select_account",
      });
      show(`${google.sign}?${asked}`);
      return { waiting: true };
    },
  };
  return door;
}
