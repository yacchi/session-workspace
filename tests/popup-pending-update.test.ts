import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createPopupStatusLine,
  describePopupStatus,
  type ProviderStatusRead,
} from "../src/application/popup-status-line";
import { updateNoticeCopy } from "../src/application/update-notice";
import { EMPTY_ORGANIZATION_RECORD } from "../src/domain/organization-record";
import { defaultProviderIntegrationSettings } from "../src/domain/provider-integration";
import { loaded } from "../src/domain/read-state";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const s3 = (id: string) => ({
  id,
  name: `Provider ${id}`,
  kind: "s3" as const,
  enabled: true,
  sources: ["s3"],
});

const readWith = (providers: ReturnType<typeof s3>[]) =>
  loaded({
    settings: { ...defaultProviderIntegrationSettings(), providers },
    auths: [],
    refreshes: [],
  } as unknown as ProviderStatusRead);

const runtime = {
  getContexts: vi.fn(),
  openOptionsPage: vi.fn(),
  reload: vi.fn(),
};

const tabs = { update: vi.fn() };
const windows = { update: vi.fn() };

const buttonOf = (element: FakeElement): FakeElement =>
  element.children.find((child) => child.tagName === "button") as FakeElement;

const connectedAuth = (providerId: string) => ({
  providerId,
  authState: "connected",
  expiresAt: null,
});

const pendingLine = async (
  input: {
    providers?: ReturnType<typeof s3>[];
    auths?: ReturnType<typeof connectedAuth>[];
    updateRequired?: boolean;
  } = {},
): Promise<FakeElement> => {
  const line = createPopupStatusLine({
    document: globalThis.document,
    locale: () => "en",
    send: async () =>
      ({
        protocolVersion: 1,
        requestId: "r",
        ok: true,
        code: null,
        status: null,
        settings: {
          ...defaultProviderIntegrationSettings(),
          providers: input.providers ?? [],
        },
        auths: input.auths ?? [],
        refreshes: [],
      }) as never,
    readOrganization: async () => EMPTY_ORGANIZATION_RECORD,
    readUpdateRequired: async () => input.updateRequired ?? false,
    readPendingUpdate: async () => null,
  });
  await line.load();
  line.setPendingUpdate("0.4.4");
  return line.element as unknown as FakeElement;
};

beforeEach(() => {
  installFakeDocument();
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: { runtime, tabs, windows },
  });
  runtime.getContexts.mockReset();
  runtime.openOptionsPage.mockReset();
  runtime.reload.mockReset();
  tabs.update.mockReset().mockResolvedValue(undefined);
  windows.update.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  removeFakeDocument();
  Reflect.deleteProperty(globalThis, "chrome");
});

describe("popup status line with a pending update", () => {
  it("shows the pending version as an update line that is not a problem", () => {
    const status = describePopupStatus({
      locale: "en",
      read: readWith([]),
      pendingUpdate: "0.4.4",
    });

    expect(status.update).toBe(true);
    expect(status.problem).toBe(false);
    expect(status.text).toBe(updateNoticeCopy("en").ready("0.4.4"));
  });

  it("does not hide a provider that is not connected behind the pending update", () => {
    const status = describePopupStatus({
      locale: "en",
      read: readWith([s3("a")]),
      pendingUpdate: "0.4.4",
    });

    expect(status.update).toBeUndefined();
    expect(status.problem).toBe(true);
  });

  it("does not offer the update while a sign-in is in progress", () => {
    const read = loaded({
      settings: {
        ...defaultProviderIntegrationSettings(),
        providers: [s3("a")],
      },
      auths: [{ providerId: "a", phase: "awaiting-approval" }],
      refreshes: [],
    } as unknown as ProviderStatusRead);

    const status = describePopupStatus({
      locale: "en",
      read,
      pendingUpdate: "0.4.4",
    });

    expect(status.update).toBeUndefined();
    expect(status.text).not.toBe("");
  });

  it("shows the pending update in place of the update-required line", () => {
    const status = describePopupStatus({
      locale: "en",
      read: readWith([]),
      updateRequired: true,
      pendingUpdate: "0.4.4",
    });

    expect(status.update).toBe(true);
  });

  it("shows the update that arrives while the popup is open", async () => {
    const element = await pendingLine();

    expect(element.hidden).toBe(false);
    expect(buttonOf(element).textContent).toBe(updateNoticeCopy("en").update);
  });

  it.each([false, true])(
    "shows the Update button over a connected provider (updateRequired: %s)",
    async (updateRequired) => {
      const element = await pendingLine({
        providers: [s3("a")],
        auths: [connectedAuth("a")],
        updateRequired,
      });

      expect(element.hidden).toBe(false);
      expect(buttonOf(element).textContent).toBe(updateNoticeCopy("en").update);
    },
  );

  it("reloads the extension when no page with work in progress is open", async () => {
    runtime.getContexts.mockResolvedValue([
      { documentUrl: "chrome-extension://id/popup.html" },
    ]);
    const element = await pendingLine();

    buttonOf(element).dispatch("click");

    await vi.waitFor(() => expect(runtime.reload).toHaveBeenCalledTimes(1));
    expect(runtime.openOptionsPage).not.toHaveBeenCalled();
  });

  it.each(["options.html", "setup.html"])(
    "brings an open %s forward instead of reloading",
    async (name) => {
      runtime.getContexts.mockResolvedValue([
        { documentUrl: "chrome-extension://id/popup.html" },
        {
          documentUrl: `chrome-extension://id/${name}?from=link`,
          tabId: 7,
          windowId: 3,
        },
      ]);
      const element = await pendingLine();

      buttonOf(element).dispatch("click");

      await vi.waitFor(() =>
        expect(windows.update).toHaveBeenCalledWith(3, { focused: true }),
      );
      expect(tabs.update).toHaveBeenCalledWith(7, { active: true });
      expect(runtime.reload).not.toHaveBeenCalled();
    },
  );

  it("opens the options page when the open pages cannot be listed", async () => {
    runtime.getContexts.mockRejectedValue(new Error("unavailable"));
    const element = await pendingLine();

    buttonOf(element).dispatch("click");

    await vi.waitFor(() =>
      expect(runtime.openOptionsPage).toHaveBeenCalledTimes(1),
    );
    expect(runtime.reload).not.toHaveBeenCalled();
  });

  it("disables the Update button once it is pressed", async () => {
    runtime.getContexts.mockResolvedValue([]);
    const element = await pendingLine();

    buttonOf(element).dispatch("click");

    expect(buttonOf(element).disabled).toBe(true);
    await vi.waitFor(() => expect(runtime.reload).toHaveBeenCalledTimes(1));
  });
});
