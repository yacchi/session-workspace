import { describe, expect, it, vi } from "vitest";
import { guard, guardAsync } from "../src/content/report-failure";
import { validateContentFailureRequest } from "../src/shared/messages";

// A CONTENT SCRIPT'S EXCEPTIONS LAND IN THE PAGE'S CONSOLE AND NOWHERE ELSE.
//
// From the extension's side that is silence. 2026-08-25: a reader asked whether
// a stack trace they were looking at had been recorded, and there was no path
// by which it could have been — two of the defects fixed that day had been
// diagnosed by guessing at symptoms while the thing that threw said nothing.

const sent: Array<Record<string, unknown>> = [];
const stubChrome = (id: string | undefined) => {
  vi.stubGlobal("chrome", {
    runtime: {
      id,
      sendMessage: async (message: Record<string, unknown>) => {
        sent.push(message);
      },
    },
  });
  vi.stubGlobal("crypto", { randomUUID: () => "req-1" });
};

describe("what threw inside the page", () => {
  it("names the seam and swallows the throw", () => {
    sent.length = 0;
    stubChrome("test-extension");

    const answer = guard("console-message", () => {
      throw new Error("boom");
    });

    expect(answer).toBeUndefined();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      type: "CONTENT_SCRIPT_FAILED",
      // A plain `Error` says nothing beyond its message, and its message is the
      // one thing that cannot be carried.
      payload: { where: "console-message", category: "unknown" },
    });
    // And the worker will take it: the shape is the one the router validates.
    expect(validateContentFailureRequest(sent[0])).not.toBeNull();
  });

  // WHAT THE PLATFORM ITSELF SAID, which is the part nobody wrote by hand.
  it("names the kinds it can tell apart", () => {
    sent.length = 0;
    stubChrome("test-extension");

    for (const thrown of [
      new TypeError("x"),
      new SyntaxError("x"),
      new DOMException("x", "AbortError"),
    ])
      guard("console-decorate", () => {
        throw thrown;
      });

    expect(
      sent.map((message) => (message.payload as { category: string }).category),
    ).toEqual(["type", "syntax", "aborted"]);
  });

  it("says nothing when nothing went wrong", () => {
    sent.length = 0;
    stubChrome("test-extension");

    expect(guard("console-message", () => 42)).toBe(42);
    expect(sent).toEqual([]);
  });

  // A CATEGORY, NEVER THE MESSAGE. This code runs inside AWS's own page: the
  // message it catches was written there, it can carry an account number or a
  // token, and it crosses into a ring that persists and gets pasted into state
  // reports. The old shape carried the message and this test only checked that
  // a PROPERTY hung off the error did not travel — which it never could, being
  // dropped by the serialiser. The message went through untouched.
  it("carries nothing the page wrote", () => {
    sent.length = 0;
    stubChrome("test-extension");

    guard("console-decorate", () => {
      throw new Error(
        `assume-role 999999999999 failed: eyJhbGciOiJub25lIn0.nOtAreAlToKeN.x`,
      );
    });

    const serialised = JSON.stringify(sent[0]);
    for (const secret of [
      "999999999999",
      "nOtAreAlToKeN",
      "eyJhbGciOiJub25lIn0",
      "assume-role",
    ])
      expect(serialised).not.toContain(secret);
    // And the seam is still named: what the record was for has not changed.
    expect(sent[0].payload).toEqual({
      where: "console-decorate",
      category: "unknown",
    });
  });

  // AN ORPHANED SCRIPT CANNOT REPORT ANYTHING, and must not throw while
  // trying: after a reload every `chrome.*` from the page's leftover script
  // throws `Extension context invalidated` synchronously, so reporting a
  // failure would raise the same failure inside the handler that exists to
  // swallow it.
  it("stays quiet when the extension it belonged to is gone", () => {
    sent.length = 0;
    stubChrome(undefined);

    expect(() =>
      guard("console-resume-press", () => {
        throw new Error("boom");
      }),
    ).not.toThrow();
    expect(sent).toEqual([]);
  });

  it("does the same for a seam whose work is asynchronous", async () => {
    sent.length = 0;
    stubChrome("test-extension");

    await expect(
      guardAsync("console-decorate", async () => {
        throw new Error("late");
      }),
    ).resolves.toBeUndefined();
    expect(sent[0]).toMatchObject({
      payload: { where: "console-decorate", category: "unknown" },
    });
  });
});

// `window.onerror` would look like the complete answer and is the wrong one: a
// content script shares the PAGE's window, so it would collect every exception
// AWS's own scripts throw. A ring that reports other people's problems is worse
// than one that reports none — it is read as evidence about this extension.
describe("whose exceptions these are", () => {
  it("hooks nothing global", () => {
    const source = [
      "src/content/report-failure.ts",
      "src/content/console/console-content-script.ts",
      "src/content/console/session-list-decorator.ts",
    ]
      .map((path) =>
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        (require("node:fs") as typeof import("node:fs")).readFileSync(
          new URL(`../${path}`, import.meta.url),
          "utf8",
        ),
      )
      .join("\n");

    // The CODE, not the prose: `report-failure.ts` explains at length why it
    // does not do this, and an explanation is not an installation.
    for (const hook of [
      'addEventListener("error"',
      'addEventListener("unhandledrejection"',
      "onerror =",
    ])
      expect(source).not.toContain(hook);
  });
});
