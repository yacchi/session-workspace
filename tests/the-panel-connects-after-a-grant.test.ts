import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createProviderStatusPanel } from "../src/application/provider-status-panel";
import { failureText, providerCopy } from "../src/application/provider-ui";
import {
  defaultProviderIntegrationSettings,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import { installFakeDocument, removeFakeDocument } from "./fake-dom";

const LOOPBACK_ID = "loopback-local";

const settings = (): ProviderIntegrationSettings =>
  ({
    ...defaultProviderIntegrationSettings(),
    providers: [
      {
        id: LOOPBACK_ID,
        name: "local",
        kind: "loopback",
        enabled: true,
        endpoint: "http://127.0.0.1:8765/config",
      },
    ],
  }) as ProviderIntegrationSettings;

const serveBackground = (): { sent: string[]; permissionCalls: string[] } => {
  const sent: string[] = [];
  const permissionCalls: string[] = [];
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
          settings: settings(),
          auths: [],
          refreshes: [],
          auth: null,
        });
      },
    },
    permissions: {
      contains: (_input: unknown, callback: (value: boolean) => void) => {
        permissionCalls.push("contains");
        callback(true);
      },
      request: (_input: unknown, callback: (value: boolean) => void) => {
        permissionCalls.push("request");
        callback(true);
      },
    },
  });
  return { sent, permissionCalls };
};

describe("connectGranted on the provider status panel", () => {
  const en = providerCopy("en");

  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
    vi.unstubAllGlobals();
  });

  it("connects the selected provider without asking for permissions again", async () => {
    const { sent, permissionCalls } = serveBackground();
    const panel = createProviderStatusPanel({ locale: "en" });

    await panel.load();
    panel.selectProvider(LOOPBACK_ID);
    sent.splice(0);
    await panel.connectGranted();

    expect(sent).toContain("CONNECT_CONFIGURATION_PROVIDER");
    expect(permissionCalls).toEqual([]);
  });

  it("reports that no provider is selected and sends nothing", async () => {
    const { sent, permissionCalls } = serveBackground();
    const reported: Array<[string, boolean]> = [];
    const panel = createProviderStatusPanel({
      locale: "en",
      onStatus: (text, alert) => reported.push([text, alert]),
    });

    await panel.connectGranted();

    expect(reported).toContainEqual([
      failureText(en, "PROVIDER_NOT_SELECTED"),
      true,
    ]);
    expect(sent).toEqual([]);
    expect(permissionCalls).toEqual([]);
  });
});
