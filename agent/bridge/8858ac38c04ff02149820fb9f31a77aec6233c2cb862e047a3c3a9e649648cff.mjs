import http from "node:http";
import { readFileSync, statSync } from "node:fs";
import { createHmac, randomBytes } from "node:crypto";

let PORT = 0;
let SECRET = "";
let PROOF = "";
let ORIGIN = "";
const KINDS = ["context", "inspect", "preview", "refresh", "apply"];
const USAGE = "usage: node arw-bridge.mjs serve | node arw-bridge.mjs stop | node arw-bridge.mjs context | node arw-bridge.mjs wait | node arw-bridge.mjs refresh [--provider <id>] | node arw-bridge.mjs inspect --script <file> | node arw-bridge.mjs <preview|apply> [--manual-ini <file>] [--script <file>] (at least one of them)";
const FLAGS = new Map([
  ["--manual-ini", { field: "manualIni", maxBytes: 2000000 }],
  ["--script", { field: "script", maxBytes: 262144 }],
]);
const LONG_POLL_MS = 25000;
const RESULT_WAIT_MS = 180000;
const EVENT_WAIT_MS = 120000;
const MAX_EVENTS = 200;
const SESSION_TTL_MS = 1800000;
const MAX_BODY_BYTES = 4194304;
const NO_SERVE = "serve is not running. Start it again with the tool's run-in-background feature: node arw-bridge.mjs serve. If you cannot keep a process running in the background, tell the user to use the 'Copy message' (メッセージをコピー) button on the options page instead.";
const NO_PAGE = "The options page did not pick up the request within 180 s. Ask the user to press 'Resume listening' (待ち受けを再開) on the options page, then run the same command again. The page offers that button after the listening expired, after it was stopped and after the page was reloaded. If there is no such button (the browser or the extension was restarted, or the user pressed 'Ask an AI agent' again), ask the user to paste the new request, save its Connection line as arw-connection.json again and start serve again.";
const NO_RESULT = "The options page did not return a result within 180 s. Ask the user to press 'Resume listening' (待ち受けを再開) on the options page, then run the same command again; if that command was apply, first run node arw-bridge.mjs context to see whether the change already took effect. The page offers that button after the listening expired, after it was stopped and after the page was reloaded. If there is no such button (the browser or the extension was restarted, or the user pressed 'Ask an AI agent' again), ask the user to paste the new request, save its Connection line as arw-connection.json again and start serve again.";
const SANDBOX_REFUSED = "The sandbox refused listening on localhost. Ask the user for approval to run this command outside the sandbox.";
const NO_CONNECTION = "arw-connection.json is missing or not valid. Save the JSON of the request's Connection line, unchanged, as arw-connection.json in the same directory as arw-bridge.mjs, then run the command again.";
const PORT_IN_USE = "The port is in use. Ask the user to press the button again to get a new request.";

const exitWith = (stream, text, code) => {
  stream.write(text + "\n", () => process.exit(code));
};

const loadConnection = () => {
  try {
    const bytes = readFileSync(new URL("arw-connection.json", import.meta.url));
    const text = bytes.toString(bytes[0] === 0xff && bytes[1] === 0xfe ? "utf16le" : "utf8");
    const { port, secret, proof, origin } = JSON.parse(text.replace(/^\uFEFF/, ""));
    if (!Number.isInteger(port) || port < 49152 || port > 65535) return false;
    if ([secret, proof, origin].some((value) => typeof value !== "string" || value === "")) return false;
    PORT = port;
    SECRET = secret;
    PROOF = proof;
    ORIGIN = origin;
    return true;
  } catch {
    return false;
  }
};

const parseArgs = (args) => {
  const [kind, ...rest] = args;
  if (kind === "serve" || kind === "stop" || kind === "wait") return rest.length === 0 ? { kind, files: [] } : null;
  if (!KINDS.includes(kind)) return null;
  if (kind === "context") return rest.length === 0 ? { kind, files: [] } : null;
  if (kind === "inspect") return rest.length === 2 && rest[0] === "--script" && !rest[1].startsWith("--") ? { kind, files: [{ field: "script", maxBytes: 262144, file: rest[1] }] } : null;
  if (kind === "refresh") {
    if (rest.length === 0) return { kind, files: [], providerId: "" };
    return rest.length === 2 && rest[0] === "--provider" && !rest[1].startsWith("--") ? { kind, files: [], providerId: rest[1] } : null;
  }
  const files = [];
  for (let index = 0; index < rest.length; index += 2) {
    const flag = FLAGS.get(rest[index]);
    const file = rest[index + 1];
    if (!flag || file === undefined || file.startsWith("--")) return null;
    if (files.some((entry) => entry.field === flag.field)) return null;
    files.push({ ...flag, file });
  }
  return files.length > 0 ? { kind, files } : null;
};

const readPayload = (files) => {
  if (files.length === 0) return "";
  const proposal = {};
  for (const { field, maxBytes, file } of files) {
    try {
      if (statSync(file).size > maxBytes) {
        exitWith(process.stderr, "file is larger than " + maxBytes + " bytes: " + file, 1);
        return null;
      }
      proposal[field] = readFileSync(file, "utf8");
    } catch (error) {
      exitWith(process.stderr, "cannot read " + file + ": " + (error.code ?? error.message), 1);
      return null;
    }
  }
  return JSON.stringify(proposal);
};

const sameText = (given, expected) => {
  if (typeof given !== "string" || given.length !== expected.length) return false;
  let difference = 0;
  for (let index = 0; index < expected.length; index += 1)
    difference |= given.charCodeAt(index) ^ expected.charCodeAt(index);
  return difference === 0;
};

const readBody = (req, res, onBody) => {
  const chunks = [];
  let size = 0;
  let tooLarge = false;
  req.on("data", (chunk) => {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      tooLarge = true;
      chunks.length = 0;
    } else chunks.push(chunk);
  });
  req.on("end", () => {
    if (tooLarge) {
      res.statusCode = 413;
      res.end("body too large");
      return;
    }
    onBody(Buffer.concat(chunks).toString("utf8"));
  });
};

const parseJob = (text) => {
  try {
    const { kind, payload } = JSON.parse(text);
    return KINDS.includes(kind) && typeof payload === "string" ? { kind, payload } : null;
  } catch {
    return null;
  }
};

const serve = () => {
  let job = null;
  let waiter = null;
  let eventWaiter = null;
  let events = [];
  let dropped = 0;
  let lastActivity = Date.now();

  const markWaiting = (res) => {
    if (eventWaiter !== null) res.setHeader("x-arw-ai-waiting", "1");
  };

  const takeEvents = () => {
    const taken = { events, dropped };
    events = [];
    dropped = 0;
    return taken;
  };

  const flushEventWaiter = () => {
    if (eventWaiter === null || (events.length === 0 && dropped === 0)) return;
    const { res, timer } = eventWaiter;
    clearTimeout(timer);
    eventWaiter = null;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(takeEvents()));
  };

  const holdEvents = (res) => {
    lastActivity = Date.now();
    if (eventWaiter !== null) {
      res.statusCode = 409;
      res.end("Another wait is already in progress. Run commands one at a time.");
      return;
    }
    const entry = {
      res,
      timer: setTimeout(() => {
        if (eventWaiter !== entry) return;
        eventWaiter = null;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ events: [], dropped: 0 }));
      }, EVENT_WAIT_MS),
    };
    eventWaiter = entry;
    res.on("close", () => {
      if (eventWaiter !== entry) return;
      clearTimeout(entry.timer);
      eventWaiter = null;
    });
    flushEventWaiter();
  };

  const acceptEvent = (req, res) => {
    readBody(req, res, (text) => {
      let event = null;
      try {
        event = JSON.parse(text);
      } catch {
        event = null;
      }
      if (typeof event !== "object" || event === null || Array.isArray(event)) {
        res.statusCode = 400;
        res.end("bad event");
        return;
      }
      lastActivity = Date.now();
      events.push(event);
      while (events.length > MAX_EVENTS) {
        events.shift();
        dropped += 1;
      }
      res.statusCode = 200;
      res.end("ok\n");
      flushEventWaiter();
    });
  };

  const withEvents = (text) => {
    if (events.length === 0 && dropped === 0) return text;
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      return text;
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return text;
    const taken = takeEvents();
    parsed.events = taken.events;
    if (taken.dropped > 0) parsed.droppedEvents = taken.dropped;
    return JSON.stringify(parsed);
  };

  const deliver = () => {
    if (waiter === null || job === null || job.delivered) return;
    const { res, timer } = waiter;
    clearTimeout(timer);
    waiter = null;
    if (res.destroyed) return;
    const current = job;
    current.delivered = true;
    current.everDelivered = true;
    markWaiting(res);
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ id: current.id, kind: current.kind, payload: current.payload }));
  };

  const release = (status) => {
    if (waiter === null) return;
    const { res, timer } = waiter;
    clearTimeout(timer);
    waiter = null;
    if (res.destroyed) return;
    markWaiting(res);
    res.statusCode = status;
    res.end();
  };

  const hold = (res) => {
    release(204);
    const entry = {
      res,
      timer: setTimeout(() => {
        if (waiter === entry) release(204);
      }, LONG_POLL_MS),
    };
    waiter = entry;
    res.on("close", () => {
      if (waiter !== entry) return;
      clearTimeout(entry.timer);
      waiter = null;
    });
    deliver();
  };

  const accept = (req, res) => {
    readBody(req, res, (text) => {
      const requested = parseJob(text);
      if (requested === null) {
        res.statusCode = 400;
        res.end("bad job");
        return;
      }
      if (job !== null) {
        res.statusCode = 409;
        res.end("Another command is already waiting for the options page. Run commands one at a time.");
        return;
      }
      lastActivity = Date.now();
      const current = {
        ...requested,
        id: randomBytes(16).toString("base64url"),
        delivered: false,
        everDelivered: false,
        client: res,
        timer: null,
      };
      current.timer = setTimeout(() => {
        if (job !== current) return;
        job = null;
        res.statusCode = 504;
        res.end(current.everDelivered ? NO_RESULT : NO_PAGE);
      }, RESULT_WAIT_MS);
      res.on("close", () => {
        if (job !== current || res.writableEnded) return;
        clearTimeout(current.timer);
        job = null;
      });
      job = current;
      deliver();
    });
  };

  const acceptResult = (req, res) => {
    readBody(req, res, (text) => {
      if (job === null || !job.everDelivered || !sameText(req.headers["x-arw-job"], job.id)) {
        res.statusCode = 409;
        res.end("no request with this id is waiting for a result");
        return;
      }
      const done = job;
      job = null;
      clearTimeout(done.timer);
      lastActivity = Date.now();
      res.statusCode = 200;
      res.end("ok\n");
      done.client.statusCode = 200;
      done.client.end(withEvents(text));
    });
  };

  const hello = (req, res) => {
    const challenge = req.headers["x-arw-challenge"];
    if (typeof challenge !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(challenge)) {
      res.statusCode = 400;
      res.end("bad challenge");
      return;
    }
    res.setHeader("x-arw-proof", createHmac("sha256", PROOF).update(challenge, "utf8").digest("base64url"));
    res.statusCode = 204;
    res.end();
  };

  const handle = (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (req.headers.host !== "127.0.0.1:" + PORT) {
      res.statusCode = 403;
      res.end("forbidden\n");
      return;
    }
    res.setHeader("Access-Control-Allow-Origin", ORIGIN);
    res.setHeader("Access-Control-Allow-Headers", "x-arw-secret, x-arw-challenge, x-arw-job, content-type");
    res.setHeader("Access-Control-Expose-Headers", "x-arw-ai-waiting, x-arw-proof");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    if (req.method === "OPTIONS") {
      res.statusCode = 204;
      res.end();
      return;
    }
    const path = req.url.split("?")[0];
    const fromClient = path === "/job" || path === "/stop" || path === "/wait";
    const refusedOrigin = fromClient ? req.headers.origin !== undefined : req.headers.origin !== undefined && req.headers.origin !== ORIGIN;
    if (refusedOrigin) {
      res.statusCode = 403;
      res.end("forbidden\n");
      return;
    }
    if (req.method === "GET" && path === "/hello") {
      hello(req, res);
      return;
    }
    if (!sameText(req.headers["x-arw-secret"], SECRET)) {
      res.statusCode = 403;
      res.end("forbidden\n");
      return;
    }
    if (req.method === "GET" && path === "/next") {
      hold(res);
      return;
    }
    if (req.method === "POST" && path === "/result") {
      acceptResult(req, res);
      return;
    }
    if (req.method === "POST" && path === "/job") {
      accept(req, res);
      return;
    }
    if (req.method === "POST" && path === "/event") {
      acceptEvent(req, res);
      return;
    }
    if (req.method === "POST" && path === "/wait") {
      holdEvents(res);
      return;
    }
    if (req.method === "POST" && path === "/stop") {
      release(410);
      if (eventWaiter !== null) {
        eventWaiter.res.end(JSON.stringify({ events: [], dropped: 0 }));
        eventWaiter = null;
      }
      res.end("stopped\n", () => process.exit(0));
      return;
    }
    res.statusCode = 404;
    res.end();
  };

  const server = http.createServer(handle);
  server.on("error", (error) => {
    if (error.code === "EPERM" || error.code === "EACCES") exitWith(process.stdout, SANDBOX_REFUSED, 3);
    else if (error.code === "EADDRINUSE") exitWith(process.stdout, PORT_IN_USE, 4);
    else exitWith(process.stdout, "could not listen on localhost: " + (error.code ?? "unknown error"), 5);
  });
  server.listen(PORT, "127.0.0.1", () => {
    process.stdout.write("listening on 127.0.0.1:" + PORT + "\n");
  });
  setInterval(() => {
    if (Date.now() - lastActivity >= SESSION_TTL_MS)
      exitWith(process.stdout, "no activity for " + SESSION_TTL_MS / 60000 + " minutes, serve ended", 0);
  }, 1000);
};

const callServe = (path, body) =>
  new Promise((resolve, reject) => {
    const request = http.request(
      {
        host: "127.0.0.1",
        port: PORT,
        method: "POST",
        path,
        headers: { "x-arw-secret": SECRET, "content-type": "application/json", "content-length": Buffer.byteLength(body) },
      },
      (response) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => resolve({ status: response.statusCode, text: Buffer.concat(chunks).toString("utf8") }));
      },
    );
    request.on("error", reject);
    request.end(body);
  });

const unreachable = (error, whenRefused, refusedCode) => {
  if (error.code === "ECONNREFUSED") exitWith(process.stdout, whenRefused, refusedCode);
  else if (error.code === "EPERM" || error.code === "EACCES") exitWith(process.stdout, SANDBOX_REFUSED, 3);
  else exitWith(process.stdout, "could not reach the bridge: " + (error.code ?? error.message), 5);
};

const runJob = async (kind, payload) => {
  try {
    const { status, text } = await callServe("/job", JSON.stringify({ kind, payload }));
    exitWith(process.stdout, text, status === 200 ? 0 : status === 504 ? 2 : 6);
  } catch (error) {
    unreachable(error, NO_SERVE, 2);
  }
};

const runWait = async () => {
  try {
    const { status, text } = await callServe("/wait", "");
    if (status !== 200) {
      exitWith(process.stdout, text, 6);
      return;
    }
    const { events, dropped } = JSON.parse(text);
    const list = dropped > 0 ? [{ type: "events-dropped", count: dropped }, ...events] : events;
    exitWith(process.stdout, JSON.stringify(list), 0);
  } catch (error) {
    unreachable(error, NO_SERVE, 2);
  }
};

const runStop = async () => {
  try {
    const { text } = await callServe("/stop", "");
    exitWith(process.stdout, text.trim(), 0);
  } catch (error) {
    unreachable(error, "serve is not running", 0);
  }
};

const main = () => {
  const parsed = parseArgs(process.argv.slice(2));
  if (parsed === null) {
    exitWith(process.stderr, USAGE, 1);
    return;
  }
  if (!loadConnection()) {
    exitWith(process.stderr, NO_CONNECTION, 1);
    return;
  }
  if (parsed.kind === "serve") {
    serve();
    return;
  }
  if (parsed.kind === "stop") {
    runStop();
    return;
  }
  if (parsed.kind === "wait") {
    runWait();
    return;
  }
  const payload = parsed.kind === "refresh" ? parsed.providerId : readPayload(parsed.files);
  if (payload === null) return;
  runJob(parsed.kind, payload);
};

main();
