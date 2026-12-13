import { afterEach, describe, expect, it, vi } from "vitest";
import { ChromeLifecycleBrowser } from "../src/background/message-router";
import {
  DEFAULT_CONSOLE_ENHANCEMENTS,
  type ConsoleEnhancements,
} from "../src/domain/console-enhancements";
import type { IdentitySlotKey } from "../src/domain/session";

const slot = "console.aws.amazon.com|111111111111-abcd" as IdentitySlotKey;
const tab = {
  id: 1,
  url: "https://111111111111-abcd.ap-northeast-1.console.aws.amazon.com/console/home",
};

const stubTabs = (): {
  sent: Array<{ tabId: number; type: string }>;
  messages: Array<{ tabId: number; message: unknown }>;
} => {
  const sent: Array<{ tabId: number; type: string }> = [];
  const messages: Array<{ tabId: number; message: unknown }> = [];
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: { id: "test-extension", lastError: undefined },
      tabs: {
        query: async () => [{ ...tab, incognito: false }],
        sendMessage: async (tabId: number, message: { type: string }) => {
          sent.push({ tabId, type: message.type });
          messages.push({ tabId, message });
          return undefined;
        },
      },
    },
  });
  return { sent, messages };
};

const browserWith = (
  enhancements?: () => Promise<ConsoleEnhancements>,
): ChromeLifecycleBrowser =>
  new ChromeLifecycleBrowser(
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    enhancements,
  );

afterEach(() => {
  Reflect.deleteProperty(globalThis, "chrome");
  vi.restoreAllMocks();
});

describe("offering the resume button on an expired page", () => {
  it("sends no offer when the resume prompt switch is off", async () => {
    const { sent } = stubTabs();
    await browserWith(async () => ({
      ...DEFAULT_CONSOLE_ENHANCEMENTS,
      resumePrompt: false,
    })).offerResume(slot, "staging-admin", "en");
    expect(sent).toEqual([]);
  });

  it("sends the offer to the expired slot's tab when the switch is on", async () => {
    const { sent } = stubTabs();
    await browserWith(async () => DEFAULT_CONSOLE_ENHANCEMENTS).offerResume(
      slot,
      "staging-admin",
      "en",
    );
    expect(sent).toEqual([{ tabId: 1, type: "SHOW_CONSOLE_RESUME_PROMPT" }]);
  });

  it("sends the offer when no settings are wired, as the default is on", async () => {
    const { sent } = stubTabs();
    await browserWith().offerResume(slot, "staging-admin", "en");
    expect(sent).toEqual([{ tabId: 1, type: "SHOW_CONSOLE_RESUME_PROMPT" }]);
  });
});

describe("telling the reader which session to reopen", () => {
  it("sends the source profile name and locale to the lapsed slot's tab", async () => {
    const { messages } = stubTabs();
    await browserWith().announceSourceLapsed(slot, "hop-one", "ja");
    expect(messages).toEqual([
      {
        tabId: 1,
        message: {
          protocolVersion: 1,
          requestId: expect.any(String),
          type: "SHOW_CONSOLE_SOURCE_LAPSED",
          payload: { sourceProfileName: "hop-one", locale: "ja" },
        },
      },
    ]);
  });

  it("sends no message when the resume prompt switch is off", async () => {
    const { messages } = stubTabs();
    await browserWith(async () => ({
      ...DEFAULT_CONSOLE_ENHANCEMENTS,
      resumePrompt: false,
    })).announceSourceLapsed(slot, "hop-one", "en");
    expect(messages).toEqual([]);
  });

  it("sends a null profile name when the name is longer than 120 characters", async () => {
    const { messages } = stubTabs();
    await browserWith().announceSourceLapsed(slot, "a".repeat(121), "en");
    expect(messages).toEqual([
      {
        tabId: 1,
        message: {
          protocolVersion: 1,
          requestId: expect.any(String),
          type: "SHOW_CONSOLE_SOURCE_LAPSED",
          payload: { sourceProfileName: null, locale: "en" },
        },
      },
    ]);
  });

  it("sends a profile name of exactly 120 characters unchanged", async () => {
    const { messages } = stubTabs();
    await browserWith().announceSourceLapsed(slot, "a".repeat(120), "en");
    expect(messages).toEqual([
      {
        tabId: 1,
        message: {
          protocolVersion: 1,
          requestId: expect.any(String),
          type: "SHOW_CONSOLE_SOURCE_LAPSED",
          payload: { sourceProfileName: "a".repeat(120), locale: "en" },
        },
      },
    ]);
  });

  it("sends no message to a tab of another session slot", async () => {
    const { messages } = stubTabs();
    await browserWith().announceSourceLapsed(
      "console.aws.amazon.com|999999999999-zzzz" as IdentitySlotKey,
      "hop-one",
      "en",
    );
    expect(messages).toEqual([]);
  });

  it("sends the message when no settings are wired, as the default is on", async () => {
    const { sent } = stubTabs();
    await browserWith().announceSourceLapsed(slot, "hop-one", "en");
    expect(sent).toEqual([{ tabId: 1, type: "SHOW_CONSOLE_SOURCE_LAPSED" }]);
  });
});
