/**
 * Signing up for an address of one's own for remote control, paid by a Vietnamese bank transfer.
 * The money is taken and watched on the author's server; this side only holds the order and the key.
 */
import { execFile } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import type { Bridge } from "./vite.agent.tunnel";

const SERVICE = "https://dangky.103-178-234-129.sslip.io";
const KEY = "khach";
const ORDER = "dang-ky.json";
const PLAIN = /^[\w.-]+$/;

export interface Order {
  /** What the bank app scans. */
  qr: string;
  amount: number;
  days: number;
  /** When this code stops being good. */
  until: number;
}
interface Kept extends Order {
  order: number;
  secret: string;
}

/** Makes the key this computer is known by, once. The private half never leaves the folder. */
async function publicKey(folder: string): Promise<string> {
  const file = join(folder, KEY);
  if (!existsSync(`${file}.pub`)) {
    await mkdir(folder, { recursive: true });
    const windows = join(process.env.SystemRoot ?? "", "System32/OpenSSH/ssh-keygen.exe");
    const program = existsSync(windows) ? windows : "ssh-keygen";
    const options = ["-q", "-t", "ed25519", "-N", "", "-C", "youtube-create", "-f", file];
    await promisify(execFile)(program, options, { windowsHide: true });
  }
  return (await readFile(`${file}.pub`, "utf8")).split(" ").slice(0, 2).join(" ").trim();
}

async function ask(service: string, path: string, body: object) {
  const answer = await fetch(`${service}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);
  if (!answer) throw new Error("Không nối được tới chỗ đăng ký. Kiểm tra mạng rồi thử lại.");
  const said = await answer.json().catch(() => ({}));
  if (!answer.ok) throw new Error(said.error ?? "Chỗ đăng ký đang trục trặc.");
  return said;
}

/** What goes into ssh's command line and files, so it has to look like what it should be. */
function bridgeFrom(said: Record<string, unknown>): Bridge & { hostKey: string } {
  const { address, host, user, port, until, hostKey } = said;
  const good =
    [address, host, user].every((one) => typeof one === "string" && PLAIN.test(one)) &&
    Number.isInteger(port) &&
    typeof until === "number" &&
    typeof hostKey === "string" &&
    /^ssh-ed25519 [A-Za-z0-9+/=]+$/.test(hostKey);
  if (!good) throw new Error("Chỗ đăng ký trả lời lạ.");
  return {
    address: String(address),
    host: String(host),
    user: String(user),
    key: KEY,
    port: Number(port),
    until: Number(until),
    hostKey: String(hostKey),
  };
}

export function createSignup(folder: string, service = SERVICE) {
  const file = join(folder, ORDER);
  let kept: Kept | null = null;
  try {
    kept = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    // Nothing ordered.
  }
  const forget = () => {
    kept = null;
    rmSync(file, { force: true });
  };
  const shown = (): Order | null =>
    kept && { qr: kept.qr, amount: kept.amount, days: kept.days, until: kept.until };
  return {
    shown,
    async order(): Promise<Order | null> {
      if (kept && kept.until - Date.now() > 60_000) return shown();
      kept = await ask(service, "/don", { key: await publicKey(folder) });
      // Kept, so money sent just before the app closed is still found.
      await writeFile(file, JSON.stringify(kept), { mode: 0o600 });
      return shown();
    },
    /** The way out, once the money has come. */
    async paid(): Promise<Bridge | null> {
      if (!kept) return null;
      const { order, secret } = kept;
      const said = await ask(service, "/don/xem", { order, secret });
      if (said.state === "over") forget();
      if (said.state !== "paid") return null;
      const { hostKey, ...bridge } = bridgeFrom(said.bridge ?? {});
      const mode = 0o600;
      await writeFile(join(folder, "cau-noi.known_hosts"), `${bridge.host} ${hostKey}\n`, { mode });
      await writeFile(join(folder, "cau-noi.json"), JSON.stringify(bridge), { mode });
      forget();
      return bridge;
    },
  };
}
