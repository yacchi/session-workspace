import { describe, expect, it } from "vitest";

import { ChromeOffscreenScriptRunner } from "../src/infrastructure/chrome-offscreen-script-runner";
import { ChromeOffscreenDocument } from "../src/infrastructure/offscreen-document";
import { readSourceProfiles, type ScriptSource } from "../src/domain/script";

// THE bug this exists for.
//
// The script used to run on the popup, and the background asked for it
// with chrome.runtime.sendMessage. With no popup open there is no receiver, so
// every scheduled refresh — and every Fetch pressed on the options page, which
// is never open at the same time as the popup — came back
// SCRIPT_MESSAGE_INVALID: "the exchange with the sandbox was not valid",
// about a sandbox that had never been asked anything. Two days of a provider
// showing a failure whose message named the wrong thing entirely.
//
// The run now goes to an offscreen document the background creates for itself,
// so it no longer depends on a window being open.

const sourceText = "[p]\nrole_arn = arn:aws:iam::111111111111:role/R\n";

const sources: ScriptSource[] = [
  {
    providerId: "s3-config",
    providerName: "config",
    kind: "s3",
    identity: { region: "us-east-1", bucket: "b", key: "k" },
    revision: "r1",
    text: sourceText,
    // The payload read as an INI, so the profiles travel with it — the same
    // entry the fetch would have handed the runner.
    profiles: readSourceProfiles(sourceText).profiles,
  },
];

const inputs = {
  functionSource: async () => "(s) => s[0].text",
  previousIni: async () => "[old]\n",
};

const documentPort = (options: { failsToOpen?: boolean } = {}) => {
  const log: string[] = [];
  return {
    log,
    port: {
      acquire: async () => {
        if (options.failsToOpen) throw new Error("no offscreen document");
        log.push("acquire");
      },
      release: async () => {
        log.push("release");
      },
    },
  };
};

const messenger = (options: { answer?: unknown; lastError?: unknown }) => {
  const sent: unknown[] = [];
  return {
    sent,
    port: {
      send: (request: unknown, callback: (raw: unknown) => void) => {
        sent.push(request);
        const nonce = (request as { nonce: string }).nonce;
        const answer =
          typeof options.answer === "function"
            ? (options.answer as (nonce: string) => unknown)(nonce)
            : options.answer;
        callback(answer);
      },
      lastError: () => options.lastError,
    },
  };
};

const answerFor = (nonce: string, output: string) => ({
  protocolVersion: 1,
  nonce,
  type: "PROVIDER_SCRIPT_RESULT",
  ok: true,
  output,
});

describe("Handing a script run to the offscreen document", () => {
  it("opens the document, runs, and closes it again", async () => {
    const doc = documentPort();
    const bridge = messenger({
      answer: (nonce: string) => answerFor(nonce, "[p]\n"),
    });
    const runner = new ChromeOffscreenScriptRunner(
      inputs,
      doc.port,
      bridge.port,
    );

    await expect(runner.run({ sources })).resolves.toEqual({
      ok: true,
      rawIni: "[p]\n",
    });
    expect(doc.log).toEqual(["acquire", "release"]);
  });

  // The page cannot read the script — an offscreen document is allowed
  // chrome.runtime and nothing else — so the background reads it and sends it.
  it("carries the script and the active INI with the request", async () => {
    const bridge = messenger({
      answer: (nonce: string) => answerFor(nonce, "[p]\n"),
    });
    await new ChromeOffscreenScriptRunner(
      inputs,
      documentPort().port,
      bridge.port,
    ).run({ sources });

    expect(bridge.sent[0]).toMatchObject({
      type: "SCRIPT_PROVIDER_SOURCE",
      payload: {
        functionSource: "(s) => s[0].text",
        previousIni: "[old]\n",
        sources,
      },
    });
  });

  // The regression, named: nothing ran, and the reader is told that rather
  // than being told the sandbox misbehaved.
  it("reports a page that could not be opened as its own failure", async () => {
    const runner = new ChromeOffscreenScriptRunner(
      inputs,
      documentPort({ failsToOpen: true }).port,
      messenger({}).port,
    );

    await expect(runner.run({ sources })).resolves.toEqual({
      ok: false,
      code: "SCRIPT_HOST_UNAVAILABLE",
    });
  });

  it("reports an undelivered message the same way, and still closes the page", async () => {
    const doc = documentPort();
    const runner = new ChromeOffscreenScriptRunner(
      inputs,
      doc.port,
      messenger({
        answer: undefined,
        lastError: { message: "no receiver" },
      }).port,
    );

    await expect(runner.run({ sources })).resolves.toEqual({
      ok: false,
      code: "SCRIPT_HOST_UNAVAILABLE",
    });
    expect(doc.log).toEqual(["acquire", "release"]);
  });

  // An answer that arrived but was not ours is a different fault with a
  // different remedy, and it keeps its own code.
  it("still reports a malformed answer as a malformed exchange", async () => {
    const runner = new ChromeOffscreenScriptRunner(
      inputs,
      documentPort().port,
      messenger({ answer: { nonce: "someone-else" } }).port,
    );

    await expect(runner.run({ sources })).resolves.toEqual({
      ok: false,
      code: "SCRIPT_MESSAGE_INVALID",
    });
  });
});

describe("The offscreen document itself", () => {
  const fakeApi = () => {
    const calls: string[] = [];
    let exists = false;
    return {
      calls,
      api: {
        hasDocument: async () => exists,
        createDocument: async () => {
          // Chrome allows exactly one, and says so by throwing.
          if (exists) throw new Error("Only a single offscreen document");
          exists = true;
          calls.push("create");
        },
        closeDocument: async () => {
          exists = false;
          calls.push("close");
        },
      },
    };
  };

  it("creates it once and closes it when the last run is done", async () => {
    const fake = fakeApi();
    const document = new ChromeOffscreenDocument(fake.api);

    await document.acquire();
    await document.release();

    expect(fake.calls).toEqual(["create", "close"]);
  });

  // Two refreshes can overlap — a Console tab opening while a scheduled
  // wake-up is already running. Neither may close the page the other is using,
  // and neither may try to create a second one.
  it("survives overlapping runs without creating or closing twice", async () => {
    const fake = fakeApi();
    const document = new ChromeOffscreenDocument(fake.api);

    await Promise.all([document.acquire(), document.acquire()]);
    await document.release();
    expect(fake.calls).toEqual(["create"]);

    await document.release();
    expect(fake.calls).toEqual(["create", "close"]);
  });
});
