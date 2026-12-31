// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import { createServer, request } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { createAgentMiddleware } from "./vite.agent";
import { createJob } from "./vite.agent.job";

it("still follows and stops an assistant that was at work before the server started anew", async () => {
  const folder = mkdtempSync(join(tmpdir(), "restart-"));
  vi.stubEnv("STUDIO_LOCK_DIR", folder);
  createAgentMiddleware(folder);
  const kept = globalThis as { studioWork?: { jobs: { main?: ReturnType<typeof createJob> } } };
  const job = createJob({ mode: "film", film: "a", provider: "claude", since: 1 });
  if (kept.studioWork) kept.studioWork.jobs.main = job;

  const again = createAgentMiddleware(folder);
  const server = createServer((req, res) => void again(req, res, () => res.end()));
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  const { port } = server.address() as AddressInfo;
  const call = (method: string, path: string) =>
    new Promise<string>((done, fail) => {
      const headers = { "x-hyperframes-agent": "1", origin: `http://127.0.0.1:${port}` };
      request({ port, host: "127.0.0.1", method, path, headers }, (res) => {
        let text = "";
        res.on("data", (part) => (text += part));
        res.on("end", () => done(text));
      })
        .on("error", fail)
        .end();
    });
  try {
    expect(JSON.parse(await call("GET", "/api/agent/job"))).toMatchObject({ running: true });
    await call("POST", "/api/agent/job/stop");
    expect(job.signal.aborted).toBe(true);
  } finally {
    server.close();
    vi.unstubAllEnvs();
    rmSync(folder, { recursive: true, force: true });
  }
});
