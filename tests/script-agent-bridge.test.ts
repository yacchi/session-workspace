import { spawn, type ChildProcess } from "node:child_process";
import { createHmac, randomInt } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, request as httpRequest, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  AGENT_CHALLENGE_HEADER,
  AGENT_JOB_HEADER,
  AGENT_PORT_MAX,
  AGENT_PORT_MIN,
  AGENT_PROOF_HEADER,
  AGENT_SECRET_HEADER,
  AGENT_SESSION_TTL_MS,
  AGENT_BRIDGE_SOURCE,
  type AgentBridgeConfig,
} from "../src/application/script-agent-bridge";
import { MAX_MANUAL_INI_CHARS } from "../src/domain/configuration";
import { MAX_SCRIPT_SOURCE_BYTES } from "../src/domain/script";

const MARKER = "const pipeline = []; // MARKER-7f3a";
const INI_MARKER = "[profile marker-7f3a]";

const freePort = (): Promise<number> =>
  new Promise((resolve) => {
    const port = randomInt(AGENT_PORT_MIN, AGENT_PORT_MAX + 1);
    const server = createServer();
    server.on("error", () => resolve(freePort()));
    server.listen(port, "127.0.0.1", () => server.close(() => resolve(port)));
  });

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

const waitUntil = async (
  condition: () => boolean,
  what: string,
): Promise<void> => {
  for (let attempt = 0; !condition(); attempt += 1) {
    if (attempt >= 200) throw new Error(`timed out waiting for ${what}`);
    await sleep(25);
  }
};

interface Reply {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}

const call = (
  port: number,
  method: string,
  path: string,
  headers: Record<string, string>,
  body?: string | Buffer,
): Promise<Reply> =>
  new Promise((resolve, reject) => {
    const request = httpRequest(
      { host: "127.0.0.1", port, method, path, headers },
      (response) => {
        let text = "";
        response.setEncoding("utf8");
        response.on("data", (chunk: string) => {
          text += chunk;
        });
        response.on("end", () =>
          resolve({
            status: response.statusCode ?? 0,
            headers: response.headers,
            body: text,
          }),
        );
      },
    );
    request.on("error", reject);
    request.end(body);
  });

describe(
  "The resident bridge run as real Node processes",
  { timeout: 20_000 },
  () => {
    let dir: string;
    let children: ChildProcess[];
    let servers: Server[];
    let config: AgentBridgeConfig;
    let scriptFile: string;
    let iniFile: string;

    const pageHeaders = (
      overrides: Record<string, string> = {},
    ): Record<string, string> => ({
      origin: config.origin,
      [AGENT_SECRET_HEADER]: config.secret,
      ...overrides,
    });
    const clientHeaders = (
      overrides: Record<string, string> = {},
    ): Record<string, string> => ({
      [AGENT_SECRET_HEADER]: config.secret,
      "content-type": "application/json",
      ...overrides,
    });
    const resultHeaders = (jobId?: string) =>
      pageHeaders({
        "content-type": "application/json",
        ...(jobId === undefined ? {} : { [AGENT_JOB_HEADER]: jobId }),
      });
    const idOf = (reply: Reply) =>
      (JSON.parse(reply.body) as { id: string }).id;

    const writeBridge = (
      name: string,
      constants: Record<string, number> = {},
    ): string => {
      let source = AGENT_BRIDGE_SOURCE;
      for (const [constant, value] of Object.entries(constants)) {
        const pattern = new RegExp(`^const ${constant} = .*$`, "m");
        expect(source).toMatch(pattern);
        source = source.replace(pattern, `const ${constant} = ${value};`);
      }
      const file = join(dir, name);
      writeFileSync(file, source);
      return file;
    };

    const spawnBridge = (
      args: string[],
      file = join(dir, "arw-bridge.mjs"),
    ) => {
      const child = spawn(process.execPath, [file, ...args], {
        stdio: ["ignore", "pipe", "pipe"],
      });
      children.push(child);
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (chunk: Buffer) => {
        stdout += chunk.toString("utf8");
      });
      child.stderr.on("data", (chunk: Buffer) => {
        stderr += chunk.toString("utf8");
      });
      const closed = new Promise<number | null>((resolve) => {
        child.on("close", (code) => resolve(code));
      });
      return {
        child,
        closed,
        stdout: () => stdout,
        stderr: () => stderr,
      };
    };

    const startServe = async (file?: string) => {
      const serve = spawnBridge(["serve"], file);
      await waitUntil(
        () => serve.stdout().includes(`listening on 127.0.0.1:${config.port}`),
        "the listening line",
      );
      return serve;
    };

    const take = (headers = pageHeaders()) =>
      call(config.port, "GET", "/next", headers);

    const post = (path: string, headers: Record<string, string>, body = "") =>
      call(config.port, "POST", path, headers, body);

    const jobOf = (kind: string, payload: unknown) =>
      JSON.stringify({ kind, payload: JSON.stringify(payload) });

    const handle = async (args: string[], result: string) => {
      const client = spawnBridge(args);
      const taken = await take();
      expect(taken.status).toBe(200);
      const { id, ...job } = JSON.parse(taken.body) as {
        id: string;
        kind: string;
        payload: string;
      };
      await post("/result", resultHeaders(id), result);
      expect(await client.closed).toBe(0);
      return { job, client };
    };

    beforeEach(async () => {
      dir = mkdtempSync(join(tmpdir(), "arw-bridge-test-"));
      children = [];
      servers = [];
      config = {
        port: await freePort(),
        secret: "test-secret-0123456789abcdefghijklmnopq",
        proof: "test-proof-0123456789abcdefghijklmnopqrstuv",
        origin: "chrome-extension://testextensionid",
      };
      writeBridge("arw-bridge.mjs");
      writeFileSync(join(dir, "arw-connection.json"), JSON.stringify(config));
      scriptFile = join(dir, "script.js");
      iniFile = join(dir, "manual.ini");
      writeFileSync(scriptFile, `${MARKER}\n`);
      writeFileSync(iniFile, `${INI_MARKER}\n`);
    });

    afterEach(() => {
      for (const child of children) if (child.exitCode === null) child.kill();
      for (const server of servers) server.close();
      rmSync(dir, { recursive: true, force: true });
    });

    it.each(["utf8", "utf16le"] as const)(
      "reads the connection beside the program, wherever that is and wherever it is run from (%s with a BOM)",
      async (encoding) => {
        const home = join(dir, "a b %20 設定");
        mkdirSync(home);
        const file = join(home, "arw-bridge.mjs");
        writeFileSync(file, AGENT_BRIDGE_SOURCE);
        writeFileSync(
          join(home, "arw-connection.json"),
          `\uFEFF${JSON.stringify(config)}\r\n`,
          encoding,
        );
        rmSync(join(dir, "arw-connection.json"));

        await startServe(file);
        expect(
          (await take(pageHeaders({ [AGENT_SECRET_HEADER]: "x" }))).status,
        ).toBe(403);
      },
    );

    it.each([
      ["no file", null],
      ["broken JSON", (c: AgentBridgeConfig) => `${JSON.stringify(c)}}`],
      ["not an object", () => "null"],
      [
        "a port out of range",
        (c: AgentBridgeConfig) => JSON.stringify({ ...c, port: 80 }),
      ],
      [
        "an empty proof",
        (c: AgentBridgeConfig) => JSON.stringify({ ...c, proof: "" }),
      ],
      [
        "no origin",
        (c: AgentBridgeConfig) => JSON.stringify({ ...c, origin: undefined }),
      ],
    ] as const)(
      "stops before listening and says what to save, without the secrets: %s",
      async (_, content) => {
        const file = join(dir, "arw-connection.json");
        if (content === null) rmSync(file);
        else writeFileSync(file, content(config));

        const serve = spawnBridge(["serve"]);
        expect(await serve.closed).toBe(1);
        expect(serve.stdout()).toBe("");
        expect(serve.stderr()).toContain("Connection line");
        expect(serve.stderr()).not.toContain(config.secret);
        expect(serve.stderr()).not.toContain(config.proof);
      },
    );

    it("carries a command to the page and the page's result back to stdout, while serve keeps running", async () => {
      const serve = await startServe();

      const preflight = await call(config.port, "OPTIONS", "/next", {
        origin: config.origin,
        "access-control-request-method": "GET",
      });
      expect(preflight.status).toBe(204);
      expect(preflight.headers["access-control-allow-origin"]).toBe(
        config.origin,
      );
      expect(preflight.headers["access-control-allow-headers"]).toBe(
        "x-arw-secret, x-arw-challenge, x-arw-job, content-type",
      );

      const heldRequest = take();
      await sleep(100);
      const client = spawnBridge(["preview", "--script", scriptFile]);
      const job = await heldRequest;
      expect(job.status).toBe(200);
      expect(JSON.parse(job.body)).toEqual({
        id: expect.stringMatching(/^[A-Za-z0-9_-]{22}$/),
        kind: "preview",
        payload: JSON.stringify({ script: `${MARKER}\n` }),
      });

      const result = JSON.stringify({ kind: "preview", ok: true });
      expect(
        (await post("/result", resultHeaders(idOf(job)), result)).status,
      ).toBe(200);
      expect(await client.closed).toBe(0);
      expect(client.stdout()).toBe(`${result}\n`);
      expect(serve.child.exitCode).toBeNull();

      const second = await handle(["context"], "{}");
      expect(second.job).toEqual({ kind: "context", payload: "" });
      expect(second.client.stdout()).toBe("{}\n");
    });

    it("queues a command until the page asks, and gathers manual configuration and script into one proposal", async () => {
      await startServe();

      const first = await handle(
        ["apply", "--script", scriptFile, "--manual-ini", iniFile],
        "{}",
      );
      expect(first.job.kind).toBe("apply");
      expect(JSON.parse(first.job.payload)).toEqual({
        manualIni: `${INI_MARKER}\n`,
        script: `${MARKER}\n`,
      });
      const second = await handle(["preview", "--manual-ini", iniFile], "{}");
      expect(JSON.parse(second.job.payload)).toEqual({
        manualIni: `${INI_MARKER}\n`,
      });
    });

    it("holds /next for the long-poll time and then answers 204, and the job still arrives on the next ask", async () => {
      expect(AGENT_BRIDGE_SOURCE).toContain("const LONG_POLL_MS = 25000;");
      await startServe(writeBridge("short-poll.mjs", { LONG_POLL_MS: 300 }));

      const started = Date.now();
      const idle = await take();
      expect(idle.status).toBe(204);
      expect(idle.body).toBe("");
      expect(Date.now() - started).toBeGreaterThanOrEqual(250);

      const client = spawnBridge(["context"]);
      const job = await take();
      expect(job.status).toBe(200);
      await post("/result", resultHeaders(idOf(job)), "{}");
      expect(await client.closed).toBe(0);
    });

    it("refuses a /job that carries an Origin, even with the secret, and hands the page nothing", async () => {
      await startServe(writeBridge("short-poll.mjs", { LONG_POLL_MS: 300 }));

      const withOrigin = await post(
        "/job",
        clientHeaders({ origin: config.origin }),
        jobOf("preview", { script: MARKER }),
      );
      expect(withOrigin.status).toBe(403);
      const foreign = await post(
        "/job",
        clientHeaders({ origin: "https://example.com" }),
        jobOf("preview", { script: MARKER }),
      );
      expect(foreign.status).toBe(403);
      expect((await take()).status).toBe(204);

      const stopWithOrigin = await post(
        "/stop",
        clientHeaders({ origin: config.origin }),
      );
      expect(stopWithOrigin.status).toBe(403);
      expect((await take()).status).toBe(204);
    });

    it("refuses a wrong or missing secret on every route, and a page with another Origin", async () => {
      const serve = await startServe(
        writeBridge("short-poll.mjs", { LONG_POLL_MS: 300 }),
      );
      const client = spawnBridge(["preview", "--script", scriptFile]);
      await sleep(150);

      const wrong = { [AGENT_SECRET_HEADER]: "not-the-secret" };
      for (const [method, path] of [
        ["GET", "/next"],
        ["POST", "/result"],
        ["POST", "/job"],
        ["POST", "/stop"],
      ]) {
        const body = method === "POST" ? "{}" : undefined;
        const refused = await call(config.port, method, path, wrong, body);
        const missing = await call(config.port, method, path, {}, body);
        for (const reply of [refused, missing]) {
          expect(reply.status).toBe(403);
          expect(reply.body).not.toContain(MARKER);
        }
      }
      const wrongOrigin = await take(
        pageHeaders({ origin: "chrome-extension://someoneelse" }),
      );
      expect(wrongOrigin.status).toBe(403);
      expect(wrongOrigin.body).not.toContain(MARKER);
      expect(serve.child.exitCode).toBeNull();

      const withoutOrigin = await take({
        [AGENT_SECRET_HEADER]: config.secret,
      });
      expect(withoutOrigin.status).toBe(200);
      await post("/result", resultHeaders(idOf(withoutOrigin)), "done");
      expect(await client.closed).toBe(0);
    });

    it("refuses a second command with 409 while one is waiting, and the first one still completes", async () => {
      await startServe();
      const first = spawnBridge(["preview", "--script", scriptFile]);
      await sleep(200);

      const second = spawnBridge(["context"]);
      expect(await second.closed).toBe(6);
      expect(second.stdout()).toContain("one at a time");
      expect(first.child.exitCode).toBeNull();

      const job = await take();
      expect(JSON.parse(job.body).kind).toBe("preview");
      await post("/result", resultHeaders(idOf(job)), "first-result");
      expect(await first.closed).toBe(0);
      expect(first.stdout()).toBe("first-result\n");
    });

    it("frees the slot when the waiting command is interrupted", async () => {
      await startServe();
      const abandoned = spawnBridge(["context"]);
      await sleep(200);
      abandoned.child.kill();
      await abandoned.closed;
      await sleep(100);

      const next = spawnBridge(["context"]);
      const job = await take();
      expect(JSON.parse(job.body).kind).toBe("context");
      await post("/result", resultHeaders(idOf(job)), "{}");
      expect(await next.closed).toBe(0);
    });

    it("says how to start serve again when it is not running, and stop is not an error then", async () => {
      const client = spawnBridge(["context"]);

      expect(await client.closed).toBe(2);
      expect(client.stdout()).toContain("serve is not running");
      expect(client.stdout()).toContain("node arw-bridge.mjs serve");
      expect(client.stdout()).toContain("run-in-background");
      expect(client.stdout()).toContain("'Copy message' (メッセージをコピー)");

      const stop = spawnBridge(["stop"]);
      expect(await stop.closed).toBe(0);
      expect(stop.stdout()).toContain("serve is not running");
    });

    it("ends serve on stop, tells a held page it is over with 410, and stops listening", async () => {
      const serve = await startServe();
      const held = take();
      await sleep(100);

      const stop = spawnBridge(["stop"]);
      expect(await stop.closed).toBe(0);
      const gone = await held;
      expect(gone.status).toBe(410);
      expect(gone.headers["cache-control"]).toBe("no-store");
      expect(await serve.closed).toBe(0);
      await expect(take()).rejects.toThrow();
    });

    it("ends serve by itself after the time limit without a command or a result, and a result extends it", async () => {
      const serve = await startServe(
        writeBridge("short-ttl.mjs", { SESSION_TTL_MS: 1500 }),
      );
      expect(AGENT_BRIDGE_SOURCE).toContain(
        `const SESSION_TTL_MS = ${AGENT_SESSION_TTL_MS};`,
      );

      await sleep(900);
      const client = spawnBridge(["context"]);
      const taken = await take();
      await post("/result", resultHeaders(idOf(taken)), "{}");
      expect(await client.closed).toBe(0);

      await sleep(900);
      expect(serve.child.exitCode).toBeNull();
      expect(await serve.closed).toBe(0);
      expect(serve.stdout()).toContain("serve ended");
    });

    it("tells the agent which side is missing when no result comes within the limit", async () => {
      await startServe(writeBridge("short-wait.mjs", { RESULT_WAIT_MS: 400 }));
      expect(AGENT_BRIDGE_SOURCE).toContain("const RESULT_WAIT_MS = 180000;");

      const unpicked = spawnBridge(["context"]);
      expect(await unpicked.closed).toBe(2);
      expect(unpicked.stdout()).toContain("did not pick up the request");
      expect(unpicked.stdout()).toContain(
        "'Resume listening' (待ち受けを再開)",
      );
      expect(unpicked.stdout()).toContain("run the same command again");

      const unanswered = spawnBridge(["context"]);
      expect((await take()).status).toBe(200);
      expect(await unanswered.closed).toBe(2);
      expect(unanswered.stdout()).toContain("did not return a result");
      expect(unanswered.stdout()).toContain(
        "'Resume listening' (待ち受けを再開)",
      );
      expect(unanswered.stdout()).toContain("run the same command again");

      const again = spawnBridge(["context"]);
      const taken = await take();
      expect(taken.status).toBe(200);
      await post("/result", resultHeaders(idOf(taken)), "{}");
      expect(await again.closed).toBe(0);
    });

    it("answers a result nobody asked for with 409", async () => {
      await startServe();

      expect((await post("/result", resultHeaders(), "{}")).status).toBe(409);
    });

    it("tells the agent to ask again when the port is already in use", async () => {
      const occupier = createServer();
      servers.push(occupier);
      await new Promise<void>((resolve) => {
        occupier.listen(config.port, "127.0.0.1", () => resolve());
      });

      const serve = spawnBridge(["serve"]);

      expect(await serve.closed).toBe(4);
      expect(serve.stdout()).toContain("press the button again");
    });

    it("answers an oversized result with 413 and keeps waiting for a proper one", async () => {
      await startServe();
      const client = spawnBridge(["preview", "--script", scriptFile]);
      const taken = await take();

      const oversized = Buffer.alloc(4 * 1024 * 1024 + 1, "a");
      const refused = await post(
        "/result",
        resultHeaders(idOf(taken)),
        oversized.toString(),
      );
      expect(refused.status).toBe(413);
      expect(client.child.exitCode).toBeNull();

      await post("/result", resultHeaders(idOf(taken)), "accepted");
      expect(await client.closed).toBe(0);
      expect(client.stdout()).toBe("accepted\n");
    });

    it("exits 1 without contacting serve when a file cannot be read", async () => {
      const serve = await startServe(
        writeBridge("short-poll.mjs", { LONG_POLL_MS: 300 }),
      );
      const client = spawnBridge([
        "preview",
        "--script",
        scriptFile,
        "--manual-ini",
        join(dir, "missing.ini"),
      ]);

      expect(await client.closed).toBe(1);
      expect(client.stderr()).toContain("cannot read");
      expect(serve.child.exitCode).toBeNull();
      expect((await take()).status).toBe(204);
    });

    it("limits each item by its own size", async () => {
      const bigScript = join(dir, "big.js");
      writeFileSync(bigScript, "a".repeat(MAX_SCRIPT_SOURCE_BYTES + 1));
      const script = spawnBridge(["apply", "--script", bigScript]);
      expect(await script.closed).toBe(1);
      expect(script.stderr()).toContain(
        `larger than ${MAX_SCRIPT_SOURCE_BYTES} bytes`,
      );

      const bigIni = join(dir, "big.ini");
      writeFileSync(bigIni, "a".repeat(MAX_MANUAL_INI_CHARS + 1));
      const ini = spawnBridge(["apply", "--manual-ini", bigIni]);
      expect(await ini.closed).toBe(1);
      expect(ini.stderr()).toContain(
        `larger than ${MAX_MANUAL_INI_CHARS} bytes`,
      );

      await startServe();
      const fits = join(dir, "fits.ini");
      writeFileSync(fits, "a".repeat(MAX_SCRIPT_SOURCE_BYTES + 1));
      const { job } = await handle(["preview", "--manual-ini", fits], "{}");
      expect(JSON.parse(job.payload)).toEqual({
        manualIni: "a".repeat(MAX_SCRIPT_SOURCE_BYTES + 1),
      });
    });

    it("prints usage and exits 1 for arguments it does not take, without listening", async () => {
      for (const args of [
        [],
        ["bogus"],
        ["serve", "extra"],
        ["stop", "extra"],
        ["preview"],
        ["apply", scriptFile],
        ["propose", "--script", scriptFile],
        ["preview", "--script"],
        ["preview", "--manual-ini", "--script", scriptFile],
        ["preview", "--settings", scriptFile],
        ["apply", "--providers", scriptFile],
        ["preview", "--script", scriptFile, "--script", scriptFile],
        ["context", "--script", scriptFile],
        ["context", scriptFile],
      ]) {
        const run = spawnBridge(args);

        expect(await run.closed).toBe(1);
        expect(run.stderr()).toContain("usage:");
      }
      await expect(take()).rejects.toThrow();
    });

    it("carries inspect's script file as JSON with a script key, and refuses any other flags", async () => {
      await startServe();
      const { job } = await handle(["inspect", "--script", scriptFile], "{}");
      expect(job.kind).toBe("inspect");
      expect(JSON.parse(job.payload)).toEqual({ script: `${MARKER}\n` });

      for (const args of [
        ["inspect"],
        ["inspect", "--script"],
        ["inspect", scriptFile],
        ["inspect", "--manual-ini", scriptFile],
        ["inspect", "--script", "--manual-ini"],
        ["inspect", "--script", scriptFile, "--script", scriptFile],
        ["inspect", "--script", scriptFile, "--manual-ini", iniFile],
      ]) {
        const run = spawnBridge(args);
        expect(await run.closed).toBe(1);
        expect(run.stderr()).toContain("usage:");
        expect(run.stderr()).toContain("inspect --script <file>");
      }
    });

    it("refuses every Host other than 127.0.0.1 with the port, before CORS and before anything else", async () => {
      await startServe(
        writeBridge("short-poll-host.mjs", { LONG_POLL_MS: 300 }),
      );

      for (const host of [`localhost:${config.port}`, "127.0.0.1"]) {
        const headers = pageHeaders({ host });
        const replies = [
          await call(config.port, "OPTIONS", "/next", headers),
          await call(config.port, "GET", "/next", headers),
        ];
        for (const reply of replies) {
          expect(reply.status).toBe(403);
          expect(reply.body).toBe("forbidden\n");
          expect(reply.headers["access-control-allow-origin"]).toBeUndefined();
          expect(reply.headers[AGENT_PROOF_HEADER]).toBeUndefined();
        }
      }
    });

    it("answers /hello with a proof for the challenge and never shows the proof key", async () => {
      await startServe();
      const challenge = "c".repeat(43);
      const replies: Reply[] = [];

      const good = await call(config.port, "GET", "/hello", {
        [AGENT_CHALLENGE_HEADER]: challenge,
      });
      expect(good.status).toBe(204);
      expect(good.body).toBe("");
      expect(good.headers[AGENT_PROOF_HEADER]).toBe(
        createHmac("sha256", config.proof)
          .update(challenge, "utf8")
          .digest("base64url"),
      );
      replies.push(good);

      const badChallenges: Record<string, string>[] = [
        { [AGENT_CHALLENGE_HEADER]: "c".repeat(42) },
        { [AGENT_CHALLENGE_HEADER]: `${"c".repeat(42)}=` },
        {},
      ];
      for (const headers of badChallenges) {
        const reply = await call(config.port, "GET", "/hello", headers);
        expect(reply.status).toBe(400);
        expect(reply.body).toBe("bad challenge");
        replies.push(reply);
      }

      const foreign = await call(config.port, "GET", "/hello", {
        origin: "https://example.com",
        [AGENT_CHALLENGE_HEADER]: challenge,
      });
      expect(foreign.status).toBe(403);
      replies.push(foreign);

      const noSecret = await call(config.port, "GET", "/next", {
        origin: config.origin,
      });
      expect(noSecret.status).toBe(403);
      expect(noSecret.headers[AGENT_PROOF_HEADER]).toBeUndefined();
      replies.push(noSecret);

      const unknown = await call(config.port, "GET", "/nowhere", pageHeaders());
      expect(unknown.status).toBe(404);
      expect(unknown.headers[AGENT_PROOF_HEADER]).toBeUndefined();
      replies.push(unknown);

      for (const reply of replies) {
        expect(JSON.stringify(reply.headers)).not.toContain(config.proof);
        expect(reply.body).not.toContain(config.proof);
      }
    });

    it("does not count /hello as activity for the time limit", async () => {
      const serve = await startServe(
        writeBridge("short-ttl-hello.mjs", { SESSION_TTL_MS: 1500 }),
      );

      for (
        let round = 0;
        round < 16 && serve.child.exitCode === null;
        round += 1
      ) {
        await call(config.port, "GET", "/hello", {
          [AGENT_CHALLENGE_HEADER]: "c".repeat(43),
        }).catch(() => null);
        await sleep(250);
      }

      expect(await serve.closed).toBe(0);
      expect(serve.stdout()).toContain("serve ended");
    });

    it("ties each result to the id of the job it answers", async () => {
      await startServe();

      const first = spawnBridge(["context"]);
      const firstJob = await take();
      const firstId = idOf(firstJob);
      await post("/result", resultHeaders(firstId), "{}");
      expect(await first.closed).toBe(0);

      const second = spawnBridge(["context"]);
      const secondJob = await take();
      const secondId = idOf(secondJob);
      expect(secondId).toMatch(/^[A-Za-z0-9_-]{22}$/);
      expect(secondId).not.toBe(firstId);

      expect((await post("/result", resultHeaders(), "{}")).status).toBe(409);
      expect((await post("/result", resultHeaders(firstId), "{}")).status).toBe(
        409,
      );
      expect(second.child.exitCode).toBeNull();

      expect(
        (await post("/result", resultHeaders(secondId), "{}")).status,
      ).toBe(200);
      expect(await second.closed).toBe(0);
    });

    describe("events from the page", () => {
      const eventOf = (item: string) => ({ type: "saved", item });
      const send = (event: unknown) =>
        post("/event", resultHeaders(), JSON.stringify(event));
      const waitOutput = async (file?: string) => {
        const client = spawnBridge(["wait"], file);
        expect(await client.closed).toBe(0);
        return JSON.parse(client.stdout()) as unknown[];
      };

      it("queues events and hands them to wait at once, in order, and never twice", async () => {
        const file = writeBridge("short-wait-events.mjs", {
          EVENT_WAIT_MS: 300,
        });
        await startServe(file);

        expect((await send(eventOf("settings"))).status).toBe(200);
        expect((await send(eventOf("providers"))).status).toBe(200);

        expect(await waitOutput(file)).toEqual([
          eventOf("settings"),
          eventOf("providers"),
        ]);
        expect(await waitOutput(file)).toEqual([]);
      });

      it("holds wait until an event arrives", async () => {
        await startServe();
        const client = spawnBridge(["wait"]);
        await sleep(150);
        expect(client.child.exitCode).toBeNull();

        await send(eventOf("script"));

        expect(await client.closed).toBe(0);
        expect(JSON.parse(client.stdout())).toEqual([eventOf("script")]);
      });

      it("answers an empty array with exit 0 when nothing happens within the limit", async () => {
        const file = writeBridge("short-wait-empty.mjs", {
          EVENT_WAIT_MS: 300,
        });
        await startServe(file);
        const client = spawnBridge(["wait"], file);

        expect(await client.closed).toBe(0);
        expect(client.stdout()).toBe("[]\n");
        expect(AGENT_BRIDGE_SOURCE).toMatch(/const EVENT_WAIT_MS = \d+;/);
      });

      it("keeps the newest events when the queue overflows and says how many were dropped", async () => {
        const file = writeBridge("small-queue.mjs", {
          MAX_EVENTS: 3,
          EVENT_WAIT_MS: 300,
        });
        await startServe(file);
        for (const item of ["a", "b", "c", "d", "e"]) await send(eventOf(item));

        expect(await waitOutput(file)).toEqual([
          { type: "events-dropped", count: 2 },
          eventOf("c"),
          eventOf("d"),
          eventOf("e"),
        ]);
        expect(await waitOutput(file)).toEqual([]);
      });

      it("attaches unread events to a job's result once, and wait then has nothing", async () => {
        const file = writeBridge("short-wait-piggyback.mjs", {
          EVENT_WAIT_MS: 300,
        });
        await startServe(file);
        await send(eventOf("settings"));

        const first = await handle(["context"], '{"kind":"context","ok":true}');
        expect(JSON.parse(first.client.stdout())).toEqual({
          kind: "context",
          ok: true,
          events: [eventOf("settings")],
        });
        expect(await waitOutput(file)).toEqual([]);

        const second = await handle(
          ["context"],
          '{"kind":"context","ok":true}',
        );
        expect(JSON.parse(second.client.stdout())).toEqual({
          kind: "context",
          ok: true,
        });
      });

      it("attaches events to preview and apply results, and reports drops there", async () => {
        await startServe(writeBridge("small-queue-2.mjs", { MAX_EVENTS: 1 }));
        await send(eventOf("a"));
        await send(eventOf("b"));

        const run = await handle(
          ["apply", "--script", scriptFile],
          '{"kind":"apply","ok":true}',
        );

        expect(JSON.parse(run.client.stdout())).toEqual({
          kind: "apply",
          ok: true,
          events: [eventOf("b")],
          droppedEvents: 1,
        });
      });

      it("leaves a result that is not a JSON object alone and keeps the events for wait", async () => {
        const file = writeBridge("short-wait-plain.mjs", {
          EVENT_WAIT_MS: 300,
        });
        await startServe(file);
        await send(eventOf("settings"));

        const plain = await handle(["context"], "plain text");
        expect(plain.client.stdout()).toBe("plain text\n");
        const list = await handle(["context"], "[1,2]");
        expect(list.client.stdout()).toBe("[1,2]\n");

        expect(await waitOutput(file)).toEqual([eventOf("settings")]);
      });

      it("refuses /event and /wait without the secret or from the wrong side", async () => {
        await startServe();
        const body = JSON.stringify(eventOf("settings"));

        expect(
          (
            await post(
              "/event",
              {
                origin: config.origin,
                "content-type": "application/json",
              },
              body,
            )
          ).status,
        ).toBe(403);
        expect(
          (
            await post(
              "/event",
              pageHeaders({
                origin: "https://example.com",
                "content-type": "application/json",
              }),
              body,
            )
          ).status,
        ).toBe(403);
        expect(
          (await post("/wait", clientHeaders({ origin: config.origin })))
            .status,
        ).toBe(403);
        expect(
          (
            await post("/wait", {
              "content-type": "application/json",
            })
          ).status,
        ).toBe(403);
        expect((await post("/event", resultHeaders(), "not json")).status).toBe(
          400,
        );
        expect((await post("/event", resultHeaders(), "[1]")).status).toBe(400);
      });

      it("allows one wait at a time", async () => {
        await startServe();
        const first = spawnBridge(["wait"]);
        await sleep(150);

        const second = await post("/wait", clientHeaders());
        expect(second.status).toBe(409);

        await send(eventOf("settings"));
        expect(await first.closed).toBe(0);
      });

      it("frees the wait slot when the waiting command is interrupted", async () => {
        const file = writeBridge("short-wait-free.mjs", { EVENT_WAIT_MS: 300 });
        await startServe(file);
        const first = spawnBridge(["wait"], file);
        await sleep(150);
        first.child.kill();
        await first.closed;

        expect(await waitOutput(file)).toEqual([]);
      });

      it("says how to start serve when it is not running", async () => {
        const client = spawnBridge(["wait"]);

        expect(await client.closed).toBe(2);
        expect(client.stdout()).toContain("serve is not running");
      });

      it("passes refresh with or without a provider, and apply with the proposal flags", async () => {
        await startServe();

        expect((await handle(["refresh"], "{}")).job).toEqual({
          kind: "refresh",
          payload: "",
        });
        expect(
          (await handle(["refresh", "--provider", "provider-1"], "{}")).job,
        ).toEqual({ kind: "refresh", payload: "provider-1" });
        expect(
          (await handle(["apply", "--manual-ini", iniFile], "{}")).job,
        ).toEqual({
          kind: "apply",
          payload: JSON.stringify({ manualIni: `${INI_MARKER}\n` }),
        });
      });

      it("prints usage for arguments wait and refresh do not take", async () => {
        for (const args of [
          ["wait", "extra"],
          ["refresh", "--provider"],
          ["refresh", "extra"],
          ["refresh", "--provider", "a", "b"],
          ["apply"],
        ]) {
          const run = spawnBridge(args);
          expect(await run.closed).toBe(1);
          expect(run.stderr()).toContain("usage:");
          expect(run.stderr()).toContain("wait");
        }
      });
    });

    describe("activity and the AI-waiting signal", () => {
      const send = (event: unknown) =>
        post("/event", resultHeaders(), JSON.stringify(event));

      it("keeps serve alive while the agent keeps waiting, past the time limit counted from the start", async () => {
        const file = writeBridge("ttl-wait.mjs", {
          SESSION_TTL_MS: 1500,
          EVENT_WAIT_MS: 800,
        });
        const serve = await startServe(file);

        for (let round = 0; round < 3; round += 1) {
          const client = spawnBridge(["wait"], file);
          expect(await client.closed).toBe(0);
        }

        expect(serve.child.exitCode).toBeNull();
        expect(await serve.closed).toBe(0);
        expect(serve.stdout()).toContain("serve ended");
      });

      it("counts an accepted event as activity", async () => {
        const serve = await startServe(
          writeBridge("ttl-event.mjs", { SESSION_TTL_MS: 1500 }),
        );

        await sleep(900);
        await send({ type: "saved", item: "settings" });
        await sleep(900);

        expect(serve.child.exitCode).toBeNull();
        expect(await serve.closed).toBe(0);
      });

      it("tells the page about a held wait on /next, both for a timeout and for a job, and only then", async () => {
        const file = writeBridge("waiting-header.mjs", {
          LONG_POLL_MS: 300,
          EVENT_WAIT_MS: 5000,
        });
        await startServe(file);

        const before = await take();
        expect(before.status).toBe(204);
        expect(before.headers["x-arw-ai-waiting"]).toBeUndefined();

        const wait = spawnBridge(["wait"], file);
        await sleep(150);
        const during = await take();
        expect(during.status).toBe(204);
        expect(during.headers["x-arw-ai-waiting"]).toBe("1");

        const held = take();
        await sleep(100);
        const context = spawnBridge(["context"], file);
        const job = await held;
        expect(job.status).toBe(200);
        expect(job.headers["x-arw-ai-waiting"]).toBe("1");
        await post("/result", resultHeaders(idOf(job)), "{}");
        await context.closed;

        await send({ type: "saved", item: "settings" });
        expect(await wait.closed).toBe(0);
        const after = await take();
        expect(after.headers["x-arw-ai-waiting"]).toBeUndefined();
      });

      it("lets the page read the header across origins", async () => {
        await startServe();
        const preflight = await call(config.port, "OPTIONS", "/next", {
          origin: config.origin,
        });

        expect(preflight.headers["access-control-expose-headers"]).toBe(
          "x-arw-ai-waiting, x-arw-proof",
        );
      });
    });
  },
);
