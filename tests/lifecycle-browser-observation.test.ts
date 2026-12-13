import { afterEach, describe, expect, it, vi } from "vitest";
import { ChromeLifecycleBrowser } from "../src/background/message-router";
import type { AwsSessionRecord, IdentitySlotKey } from "../src/domain/session";

// THE ADAPTERS THAT ASK A CONSOLE PAGE WHAT IT SEES.
//
// `message-router.ts` is 2837 lines and half of them were never executed by a
// test. Two of 2026-08-22's three defects were in this file, and both were in
// exactly this shape: a request built here, an answer read here, and nothing in
// between that a test could see.
//
// These do not test the content script. They test the contract with it: what is
// asked, and what each possible answer is taken to mean — including the answers
// that arrive when a page is gone, silent, or lying.

const slot = "console.aws.amazon.com|111111111111-abcd" as IdentitySlotKey;
const url = (label: string): string =>
  `https://${label}.ap-northeast-1.console.aws.amazon.com/console/home`;

const record = (): AwsSessionRecord =>
  ({
    identitySlotKey: slot,
    identity: {
      accountId: "111111111111",
      accountName: null,
      principal: "arn:aws:sts::111111111111:assumed-role/Admin/somebody",
    },
  }) as AwsSessionRecord;

interface Sent {
  tabId: number;
  message: { requestId: string; type: string; payload: unknown };
}

const stubTabs = (options: {
  tabs?: { id: number; url: string }[];
  answer?: (sent: Sent) => unknown;
}): { sent: Sent[] } => {
  const sent: Sent[] = [];
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: { id: "test-extension", lastError: undefined },
      tabs: {
        query: async () =>
          (options.tabs ?? []).map((tab) => ({ ...tab, incognito: false })),
        get: async (id: number) => ({
          id,
          url: (options.tabs ?? []).find((tab) => tab.id === id)?.url,
        }),
        update: async () => undefined,
        create: async () => ({ id: 99 }),
        reload: async () => undefined,
        sendMessage: async (tabId: number, message: Sent["message"]) => {
          sent.push({ tabId, message });
          return options.answer?.({ tabId, message });
        },
      },
    },
  });
  return { sent };
};

afterEach(() => {
  Reflect.deleteProperty(globalThis, "chrome");
  vi.restoreAllMocks();
});

describe("asking a page to open the sign-out dialog", () => {
  it("asks a tab that is NOT the session being signed out", async () => {
    // The dialog is AWS's own, and it lists every session — so it has to be
    // opened from a page that survives the sign-out.
    const { sent } = stubTabs({
      tabs: [
        { id: 1, url: url("111111111111-abcd") },
        { id: 2, url: url("222222222222-zzzz") },
      ],
      answer: ({ message }) => ({
        protocolVersion: 1,
        requestId: message.requestId,
        ok: true,
        result: {
          kind: "dialog_verified",
          observedAt: 1_700_000_000_000,
          identitySlotKey: slot,
        },
      }),
    });

    const opened = await new ChromeLifecycleBrowser().openSignOutDialog(
      record(),
      "operation-1",
    );

    expect(sent.map((entry) => entry.tabId)).toEqual([2]);
    expect(sent[0]?.message.type).toBe("OPEN_EXACT_SIGN_OUT_DIALOG");
    expect(opened).toEqual({ tabId: 2, verifiedAt: 1_700_000_000_000 });
  });

  it("declines when the only tab open is the one being signed out", async () => {
    stubTabs({ tabs: [{ id: 1, url: url("111111111111-abcd") }] });

    expect(
      await new ChromeLifecycleBrowser().openSignOutDialog(
        record(),
        "operation-1",
      ),
    ).toBeNull();
  });

  // A page that verified some OTHER slot has not verified this one. Taking it
  // as agreement would sign out a session nobody named.
  it("refuses an answer about a different slot", async () => {
    stubTabs({
      tabs: [
        { id: 1, url: url("111111111111-abcd") },
        { id: 2, url: url("222222222222-zzzz") },
      ],
      answer: ({ message }) => ({
        protocolVersion: 1,
        requestId: message.requestId,
        ok: true,
        result: {
          kind: "dialog_verified",
          observedAt: 1,
          identitySlotKey: "console.aws.amazon.com|999999999999-yyyy",
        },
      }),
    });

    expect(
      await new ChromeLifecycleBrowser().openSignOutDialog(
        record(),
        "operation-1",
      ),
    ).toBeNull();
  });

  // A tab whose content script is gone throws rather than answers.
  it("declines when the page cannot be reached", async () => {
    Object.defineProperty(globalThis, "chrome", {
      configurable: true,
      value: {
        runtime: { id: "test-extension" },
        tabs: {
          query: async () => [
            { id: 1, url: url("111111111111-abcd"), incognito: false },
            { id: 2, url: url("222222222222-zzzz"), incognito: false },
          ],
          update: async () => undefined,
          sendMessage: async () => {
            throw new Error("Receiving end does not exist");
          },
        },
      },
    });

    expect(
      await new ChromeLifecycleBrowser().openSignOutDialog(
        record(),
        "operation-1",
      ),
    ).toBeNull();
  });
});

describe("asking a page whether its session has expired", () => {
  const observe = async (answer: unknown) => {
    stubTabs({
      tabs: [{ id: 5, url: url("111111111111-abcd") }],
      answer: () => answer,
    });
    return new ChromeLifecycleBrowser().observeExpired(5);
  };

  it("reads an expiry as one, with the slot it belongs to", async () => {
    const { sent } = stubTabs({
      tabs: [{ id: 5, url: url("111111111111-abcd") }],
      answer: ({ message }) => ({
        protocolVersion: 1,
        requestId: message.requestId,
        ok: true,
        result: {
          kind: "expired",
          observedAt: 1_700_000_000_000,
          identitySlotKey: slot,

          cause: "signed-out",
        },
      }),
    });

    expect(await new ChromeLifecycleBrowser().observeExpired(5)).toEqual({
      expired: true,
      observedAt: 1_700_000_000_000,
      identitySlotKey: slot,
      cause: "signed-out",
    });
    expect(sent[0]?.message.type).toBe("OBSERVE_EXPIRED_STATE");
  });

  it("reads a live session as not expired", async () => {
    const { sent } = stubTabs({
      tabs: [{ id: 5, url: url("111111111111-abcd") }],
      answer: ({ message }) => ({
        protocolVersion: 1,
        requestId: message.requestId,
        ok: true,
        result: { kind: "not_expired" },
      }),
    });
    void sent;

    expect(await new ChromeLifecycleBrowser().observeExpired(5)).toEqual({
      expired: false,
    });
  });

  // "I could not tell" is not "it is alive". The difference decides whether a
  // reader's tab is left alone or written off.
  it("answers null when the page refuses, and when the answer is malformed", async () => {
    expect(await observe({ protocolVersion: 1, ok: false })).toBeNull();
    expect(await observe({ nonsense: true })).toBeNull();
    expect(await observe(undefined)).toBeNull();
  });
});

describe("the tab urls a renewal carries", () => {
  it("keeps only the tabs that still have one", async () => {
    stubTabs({
      tabs: [
        { id: 1, url: url("a") },
        { id: 2, url: "" },
      ],
    });

    const captured = await new ChromeLifecycleBrowser().captureTabUrls([
      1, 2, 3,
    ]);

    expect([...captured.entries()]).toEqual([[1, url("a")]]);
  });
});
