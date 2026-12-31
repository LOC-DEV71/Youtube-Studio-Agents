/**
 * A free way out for a computer without a server of its own: Cloudflare's quick tunnel. It needs no
 * account, and gives a new address each time it starts.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { Resolver } from "node:dns/promises";
import { delimiter, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const ADDRESS = /https:\/\/([a-z0-9-]+\.trycloudflare\.com)/;
const READY = "Registered tunnel connection";
const FIRST_WAIT = 5000;
const LONGEST_WAIT = 5 * 60_000;
const NAME_TRIES = 15;

/** Looked for in its usual places too: PATH is not read again by an app that is already open. */
export function findCloudflared(env: NodeJS.ProcessEnv = process.env): string | null {
  const folders = [
    join(env["ProgramFiles(x86)"] ?? "", "cloudflared"),
    join(env.ProgramFiles ?? "", "cloudflared"),
    join(env.LOCALAPPDATA ?? "", "Microsoft/WinGet/Links"),
    ...(env.PATH ?? env.Path ?? "").split(delimiter).filter(Boolean),
  ];
  const name = process.platform === "win32" ? "cloudflared.exe" : "cloudflared";
  return folders.map((folder) => join(folder, name)).find((file) => existsSync(file)) ?? null;
}

export const quickArgs = (port: number, config: string): string[] => [
  "tunnel",
  "--no-autoupdate",
  // The person's own Cloudflare settings, if any, are for other work and would stop a quick tunnel.
  "--config",
  config,
  "--url",
  `http://127.0.0.1:${port}`,
];

/** Waits until the new name is known. Asked too early, Windows remembers for minutes that it is not. */
async function known(name: string, gone: () => boolean): Promise<void> {
  const resolver = new Resolver({ timeout: 2000, tries: 1 });
  resolver.setServers(["1.1.1.1", "8.8.8.8"]);
  for (let n = 0; n < NAME_TRIES && !gone(); n += 1) {
    if (await resolver.resolve4(name).catch(() => null)) return;
    await sleep(1000);
  }
}

/** `tell` gets the address when phones can open it, and null when it stops working. */
export function startQuick(
  program: string,
  port: number,
  folder: string,
  tell: (address: string | null) => void,
): { stop: () => void } {
  let line: ChildProcess | undefined;
  let again: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let wait = FIRST_WAIT;
  const end = () => line?.kill();
  const config = join(folder, "cloudflared.yml");
  mkdirSync(folder, { recursive: true });
  writeFileSync(config, "{}\n");

  const connect = () => {
    let log = "";
    let over = false;
    let found = false;
    const mine = spawn(program, quickArgs(port, config), {
      stdio: ["ignore", "ignore", "pipe"],
      windowsHide: true,
    });
    line = mine;
    mine.stderr.setEncoding("utf8");
    mine.stderr.on("data", (part: string) => {
      if (found) return;
      log = (log + part).slice(-20_000);
      const address = ADDRESS.exec(log)?.[1];
      if (!address || !log.includes(READY)) return;
      found = true;
      wait = FIRST_WAIT;
      void known(address, () => over || stopped).then(() => {
        if (!over && !stopped) tell(address);
      });
    });
    const retry = () => {
      if (over || stopped) return;
      over = true;
      tell(null);
      again = setTimeout(connect, wait);
      wait = Math.min(wait * 2, LONGEST_WAIT);
    };
    mine.on("error", retry);
    mine.on("exit", retry);
  };
  connect();
  process.once("exit", end);
  return {
    stop() {
      stopped = true;
      clearTimeout(again);
      process.off("exit", end);
      end();
    },
  };
}
