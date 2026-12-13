import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createProviderStatusPanel } from "../src/application/provider-status-panel";
import { providerCopy } from "../src/application/provider-ui";
import { defaultProviderIntegrationSettings } from "../src/domain/provider-integration";
import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";

// How the provider panel REPORTS, checked by making it report.
//
// These assertions used to read the panel's source for the fragment
// `options.onStatus?.(text, alert)`.
// That is the shape of the implementation, not its effect: the call could be
// made with the wrong arguments, or the element appended somewhere the page
// never shows, and every one of those assertions would still hold.

const asFake = (element: unknown): FakeElement => element as FakeElement;

const collect = (
  element: FakeElement,
  into: FakeElement[] = [],
): FakeElement[] => {
  into.push(element);
  for (const child of element.children) collect(child, into);
  return into;
};

const byId = (element: FakeElement, id: string): FakeElement | null =>
  collect(element).find((node) => node.id === id) ?? null;

// The background's answer to GET_PROVIDER_STATUS, so load() can complete.
const stubBackground = (
  answer: Record<string, unknown> | null = null,
): void => {
  vi.stubGlobal("chrome", {
    runtime: {
      id: "test-extension",
      lastError: undefined,
      sendMessage: (
        message: { requestId: string },
        callback: (raw: unknown) => void,
      ) => {
        callback(
          answer ?? {
            protocolVersion: 1,
            requestId: message.requestId,
            ok: true,
            code: null,
            status: null,
            settings: defaultProviderIntegrationSettings(),
            auths: [],
            refreshes: [],
            auth: null,
          },
        );
      },
    },
    permissions: {
      contains: (_input: unknown, callback: (value: boolean) => void) =>
        callback(true),
    },
  });
};

describe("Where the panel says things", () => {
  beforeEach(() => {
    installFakeDocument();
    stubBackground();
  });
  afterEach(() => {
    removeFakeDocument();
    vi.unstubAllGlobals();
  });

  // Embedded in the options page, the table is the status view: a line floating
  // under it says something completed without saying which provider it was.
  it("hands its status to the page instead of rendering a line of its own", () => {
    const reported: Array<[string, boolean]> = [];
    const panel = createProviderStatusPanel({
      locale: "en",
      onStatus: (text, alert) => reported.push([text, alert]),
    });

    panel.setStatus("something happened", true);

    // The page was told, with both the words and the severity...
    expect(reported).toEqual([["something happened", true]]);
    // ...and the panel rendered no status line for the page to show twice.
    expect(byId(asFake(panel.element), "provider-status")).toBeNull();
  });

  // Arriving on the page is not an operation. Reporting the stored terminal
  // status on load is what put a bare "Completed." under the table, naming no
  // provider and no action anyone had taken.
  it("says nothing at all when a page load succeeds", async () => {
    const reported: string[] = [];
    const panel = createProviderStatusPanel({
      locale: "en",
      onStatus: (text) => reported.push(text),
    });

    await panel.load();

    // "Loading…" while it runs is fine; what must not survive the load is any
    // claim that something completed.
    expect(reported.at(-1)).toBe("");
    expect(reported).not.toContain(providerCopy("en").success);
  });

  // A sign-in already running belongs to the authorization AWS is waiting on;
  // starting a second one would open a second window and supersede the pending
  // state the first one is waiting for.
  it("adopts a sign-in that is already pending instead of starting another", async () => {
    const sent: string[] = [];
    vi.stubGlobal("chrome", {
      runtime: {
        id: "test-extension",
        lastError: undefined,
        sendMessage: (
          message: { requestId: string; type: string },
          callback: (raw: unknown) => void,
        ) => {
          sent.push(message.type);
          callback({
            protocolVersion: 1,
            requestId: message.requestId,
            ok: true,
            code: null,
            status: null,
            settings: defaultProviderIntegrationSettings(),
            auths: [],
            refreshes: [],
            auth: {
              schemaVersion: 1,
              providerId: "s3-config",
              method: "identity-center",
              phase: "awaiting-approval",
              approval: {
                deadline: Date.now() + 600_000,
              },
              authState: "not-connected",
              expiresAt: null,
              failureCode: null,
            },
          });
        },
      },
      permissions: {
        contains: (_input: unknown, callback: (value: boolean) => void) =>
          callback(true),
      },
    });
    const panel = createProviderStatusPanel({ locale: "en" });

    await panel.load();

    // Adopting it started no new sign-in.
    expect(sent).not.toContain("CONNECT_CONFIGURATION_PROVIDER");
  });

  // A load that failed is the opposite case: it has to say so, with a code.
  it("names the failure when a page load does not succeed", async () => {
    // An answer that is not ours at all: the panel has to name that, not fall
    // through to a bare sentence.
    stubBackground({ protocolVersion: 1, requestId: "mismatched", ok: false });
    const reported: string[] = [];
    const panel = createProviderStatusPanel({
      locale: "en",
      onStatus: (text) => reported.push(text),
    });

    await panel.load();

    expect(reported.at(-1)).toContain(providerCopy("en").failure);
    expect(reported.at(-1)).toMatch(/\([A-Z_]+\)/);
  });
});

describe("What the panel reports about a fetch", () => {
  const stubFetchAnswer = (answer: Record<string, unknown>): void => {
    vi.stubGlobal("chrome", {
      runtime: {
        id: "test-extension",
        lastError: undefined,
        sendMessage: (
          message: { requestId: string },
          callback: (raw: unknown) => void,
        ) => {
          callback({
            protocolVersion: 1,
            requestId: message.requestId,
            ok: true,
            code: null,
            status: null,
            settings: defaultProviderIntegrationSettings(),
            auths: [],
            refreshes: [],
            auth: null,
            ...answer,
          });
        },
      },
      permissions: {
        contains: (_input: unknown, callback: (value: boolean) => void) =>
          callback(true),
      },
    });
  };

  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
    vi.unstubAllGlobals();
  });

  it("returns the failure code of a refresh and none for a success", async () => {
    stubFetchAnswer({ ok: false, code: "AUTH_FAILED" });
    const panel = createProviderStatusPanel({ locale: "en" });
    expect(await panel.refreshProvider("provider-1")).toMatchObject({
      ok: false,
      code: "AUTH_FAILED",
    });

    stubFetchAnswer({ ok: true });
    expect(await panel.refreshProvider("provider-1")).toMatchObject({
      ok: true,
      code: null,
    });
  });
});
