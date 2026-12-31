/** Holds a line open to the person's own server, so their phone finds this computer behind its router. */
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

/** Written once in cau-noi.json when the server was set up. The key can do nothing there but this. */
export interface Bridge {
  /** The name phones open, without https://. */
  address: string;
  host: string;
  user: string;
  /** A key file in the same folder. */
  key: string;
  /** This computer's own door on the server, when it is not the usual one. */
  port?: number;
  /** When a paid address ends. A server of one's own has no end. */
  until?: number;
}

const FIRST_WAIT = 2000;
const LONGEST_WAIT = 30_000;

export function tunnelArgs(
  { host, user, key, port: door }: Bridge,
  port: number,
  folder: string,
): string[] {
  const options = [
    "BatchMode=yes",
    "IdentitiesOnly=yes",
    "ExitOnForwardFailure=yes",
    "ServerAliveInterval=15",
    "ServerAliveCountMax=3",
    "ConnectTimeout=10",
    // The server was met when the bridge was set up; a stranger in its place is refused.
    "StrictHostKeyChecking=yes",
    `UserKnownHostsFile="${join(folder, "cau-noi.known_hosts")}"`,
  ];
  const way = `127.0.0.1:${door ?? port}:127.0.0.1:${port}`;
  const file = join(folder, key);
  return [
    "-N",
    "-T",
    "-i",
    file,
    ...options.flatMap((one) => ["-o", one]),
    "-R",
    way,
    `${user}@${host}`,
  ];
}

export function startTunnel(bridge: Bridge, port: number, folder: string): { stop: () => void } {
  const windows = join(process.env.SystemRoot ?? "", "System32/OpenSSH/ssh.exe");
  const program = existsSync(windows) ? windows : "ssh";
  let line: ChildProcess | undefined;
  let again: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let wait = FIRST_WAIT;
  const end = () => line?.kill();

  const connect = () => {
    const since = Date.now();
    let over = false;
    line = spawn(program, tunnelArgs(bridge, port, folder), { stdio: "ignore", windowsHide: true });
    const retry = () => {
      if (over || stopped) return;
      over = true;
      // A line that held for a while was a good one: its next try need not wait long.
      wait = Date.now() - since > 60_000 ? FIRST_WAIT : Math.min(wait * 2, LONGEST_WAIT);
      again = setTimeout(connect, wait);
    };
    line.on("error", retry);
    line.on("exit", retry);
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
