import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

import { createScriptHost } from "../src/application/script-host";
import type { ProviderScriptBridgeResponse } from "../src/shared/provider-script-bridge";

// The offscreen document runs the installed script on behalf of the
// background, because a service worker has no DOM and the script needs a
// sandboxed frame. The sender check is the whole security boundary: anything
// that is not the background asking must be refused, or a content script on a
// page the user happens to have open could run the user's script and read its
// output.

const request = {
  protocolVersion: 1 as const,
  // 32 lowercase hex, which is what the validator requires: the nonce ties an
  // answer to the question the background asked.
  nonce: "0123456789abcdef0123456789abcdef",
  type: "SCRIPT_PROVIDER_SOURCE" as const,
  payload: {
    functionSource: "(sources) => sources[0].text",
    sources: [
      {
        providerId: "s3-config",
        providerName: "config",
        kind: "s3" as const,
        identity: { region: "us-east-1", bucket: "b", key: "k" },
        revision: "r1",
        text: "[p]\nrole_arn = arn:aws:iam::111111111111:role/R\n",
        profiles: null,
      },
    ],
    previousIni: "[old]\n",
  },
};

const background: chrome.runtime.MessageSender = {
  id: "test-extension",
  url: "chrome-extension://test-extension/service-worker.js",
};

const hostWith = (
  run: (input: {
    functionSource: string;
    previousIni: string;
  }) => Promise<{ ok: true; output: string } | { ok: false; code: string }>,
) =>
  createScriptHost({
    run: run as never,
    extensionId: () => "test-extension",
  });

const answerOf = async (
  host: ReturnType<typeof hostWith>,
  sender: chrome.runtime.MessageSender = background,
): Promise<ProviderScriptBridgeResponse | "not-handled"> => {
  let answer: ProviderScriptBridgeResponse | null = null;
  const handled = host.handle(
    request,
    sender,
    (response: ProviderScriptBridgeResponse) => {
      answer = response;
    },
  );
  if (!handled) return "not-handled";
  for (let tick = 0; tick < 8; tick += 1) await Promise.resolve();
  return answer ?? "not-handled";
};

describe("Running the installed script for the background", () => {
  it("answers the background with what the script produced", async () => {
    const answer = await answerOf(
      hostWith(async () => ({ ok: true, output: "[p]\n" })),
    );

    expect(answer).toMatchObject({
      nonce: "0123456789abcdef0123456789abcdef",
      ok: true,
      output: "[p]\n",
    });
  });

  // The page that runs the script cannot read it: an offscreen document is
  // allowed chrome.runtime and nothing else. So the script and the previous INI
  // come off the request, and a host that read storage instead would be running
  // whatever this profile's local copy happened to say.
  it("runs the script the request carries, not one it went looking for", async () => {
    let seen: { functionSource: string; previousIni: string } | null = null;
    await answerOf(
      hostWith(async (input) => {
        seen = input;
        return { ok: true, output: "[p]\n" };
      }),
    );

    expect(seen).toEqual({
      functionSource: "(sources) => sources[0].text",
      previousIni: "[old]\n",
      sources: request.payload.sources,
    });
  });

  it("reads nothing from storage, because an offscreen document has none", () => {
    const source = readFileSync(
      new URL("../src/application/script-host.ts", import.meta.url),
      "utf8",
    );

    expect(source).not.toMatch(/chrome\.storage/);
    expect(source).not.toMatch(/ChromeStorage/);
  });

  // The whole security boundary. A content script reports the HOST page as its
  // url and can never claim the service worker's, so the url is the real gate.
  it.each([
    {
      name: "a content script",
      sender: { id: "test-extension", tab: {} as chrome.tabs.Tab },
    },
    { name: "another extension", sender: { id: "someone-else" } },
    {
      name: "another page of this extension",
      sender: {
        id: "test-extension",
        url: "chrome-extension://test-extension/injected.html",
      },
    },
  ])("refuses $name outright", async ({ sender }) => {
    let ran = false;
    const host = hostWith(async () => {
      ran = true;
      return { ok: true, output: "" };
    });

    expect(await answerOf(host, sender)).toBe("not-handled");
    expect(ran).toBe(false);
  });

  // The background acts differently on these, so they survive the trip back.
  it.each([
    "SCRIPT_TIMEOUT",
    "SCRIPT_SANDBOX_UNAVAILABLE",
    "SCRIPT_NONDETERMINISTIC",
    "SCRIPT_CONTRACT_MISMATCH",
  ])("reports %s as itself", async (code) => {
    expect(
      await answerOf(hostWith(async () => ({ ok: false, code }))),
    ).toMatchObject({ ok: false, code });
  });

  // Everything else collapses to one code: a caller cannot act differently on a
  // distinction it was not given, and a code naming an internal step is a code
  // that changes when the internals do.
  it("collapses every other failure to one code", async () => {
    expect(
      await answerOf(
        hostWith(async () => ({ ok: false, code: "SOMETHING_ELSE" })),
      ),
    ).toMatchObject({ ok: false, code: "SCRIPT_RESULT_INVALID" });
  });

  it("answers even when the run throws, rather than leaving the background waiting", async () => {
    expect(
      await answerOf(
        hostWith(() => Promise.reject(new Error("the frame died"))),
      ),
    ).toMatchObject({ ok: false, code: "SCRIPT_MESSAGE_INVALID" });
  });
});
