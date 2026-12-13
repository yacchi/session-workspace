import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createProviderStatusPanel } from "../src/application/provider-status-panel";
import { failureText, providerCopy } from "../src/application/provider-ui";
import {
  defaultProviderIntegrationSettings,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import type {
  ProviderAuthSummary,
  ProviderIntegrationResponse,
} from "../src/shared/provider-integration-messages";
import { installFakeDocument, removeFakeDocument } from "./fake-dom";

type Status = ProviderIntegrationResponse["status"];

interface Snapshot {
  auth: ProviderAuthSummary | null;
  status: Status;
}

const PORTAL_ID = "s3-portal";
const OIDC_ID = "s3-oidc";
const LOOPBACK_ID = "loopback-local";

const settings = (): ProviderIntegrationSettings =>
  ({
    ...defaultProviderIntegrationSettings(),
    providers: [
      {
        id: PORTAL_ID,
        name: "portal",
        kind: "s3",
        enabled: true,
        sources: ["identity-center"],
        region: "",
        bucket: "",
        key: "",
        awsDeployment: {
          kind: "identity-center",
          startUrl: "https://ssoins-example000000000.portal.us-east-1.app.aws",
          oidcRegion: "us-east-1",
          method: "portal-session",
        },
        fetchIdentity: null,
        derivedFrom: null,
      },
      {
        id: OIDC_ID,
        name: "oidc",
        kind: "s3",
        enabled: true,
        sources: ["identity-center"],
        region: "",
        bucket: "",
        key: "",
        awsDeployment: {
          kind: "identity-center",
          startUrl: "https://example.awsapps.com/start",
          oidcRegion: "us-east-1",
        },
        fetchIdentity: null,
        derivedFrom: null,
      },
      {
        id: LOOPBACK_ID,
        name: "local",
        kind: "loopback",
        enabled: true,
        endpoint: "http://127.0.0.1:8765/config",
      },
    ],
  }) as ProviderIntegrationSettings;

const awaiting = (providerId: string | null): ProviderAuthSummary => ({
  schemaVersion: 1,
  providerId,
  method: "identity-center",
  phase: "awaiting-approval",
  approval: { deadline: Date.now() + 600_000 },
  authState: "not-connected",
  expiresAt: null,
  failureCode: null,
});

const phaseStatus = (
  phase: "loading" | "success" | "failure",
  providerId: string,
  failureCode: string | null = null,
): Status =>
  ({
    schemaVersion: 1,
    providerId,
    operation: "connect",
    candidate: null,
    phase,
    failureCode,
  }) as Status;

const serveBackground = (answers: Snapshot[]): string[] => {
  const sent: string[] = [];
  let index = 0;
  vi.stubGlobal("chrome", {
    runtime: {
      id: "test-extension",
      lastError: undefined,
      sendMessage: (
        message: { requestId: string; type: string },
        callback: (raw: unknown) => void,
      ) => {
        sent.push(message.type);
        const snapshot = answers[Math.min(index, answers.length - 1)];
        index += 1;
        callback({
          protocolVersion: 1,
          requestId: message.requestId,
          ok: true,
          code: null,
          status: snapshot?.status ?? null,
          settings: settings(),
          auths: [],
          refreshes: [],
          auth: snapshot?.auth ?? null,
        });
      },
    },
    permissions: {
      contains: (_input: unknown, callback: (value: boolean) => void) =>
        callback(true),
    },
  });
  return sent;
};

describe("Portal sign-in status on the options page", () => {
  const en = providerCopy("en");
  const portalAwaitingText = en.portalAwaitingSignIn;

  beforeEach(() => {
    installFakeDocument();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    removeFakeDocument();
    vi.unstubAllGlobals();
  });

  it("says the portal window is waiting while a portal sign-in is pending", async () => {
    serveBackground([
      { auth: awaiting(PORTAL_ID), status: null },
      { auth: awaiting(PORTAL_ID), status: null },
    ]);
    const reported: Array<[string, boolean]> = [];
    const panel = createProviderStatusPanel({
      locale: "en",
      onStatus: (text, alert) => reported.push([text, alert]),
    });

    await panel.load();
    await vi.advanceTimersByTimeAsync(1_000);

    expect(reported).toContainEqual([portalAwaitingText, false]);
  });

  it("keeps the portal waiting text over a loading phase", async () => {
    serveBackground([
      {
        auth: awaiting(PORTAL_ID),
        status: phaseStatus("loading", PORTAL_ID),
      },
    ]);
    const reported: Array<[string, boolean]> = [];
    const panel = createProviderStatusPanel({
      locale: "en",
      onStatus: (text, alert) => reported.push([text, alert]),
    });

    await panel.load();
    await vi.advanceTimersByTimeAsync(1_000);

    expect(reported).toContainEqual([portalAwaitingText, false]);
    expect(reported).not.toContainEqual([en.loading, false]);
  });

  it("ends on success and stops polling once the sign-in succeeds", async () => {
    const sent = serveBackground([
      { auth: awaiting(PORTAL_ID), status: null },
      {
        auth: awaiting(PORTAL_ID),
        status: phaseStatus("success", PORTAL_ID),
      },
    ]);
    const reported: Array<[string, boolean]> = [];
    const panel = createProviderStatusPanel({
      locale: "en",
      onStatus: (text, alert) => reported.push([text, alert]),
    });

    await panel.load();
    await vi.advanceTimersByTimeAsync(1_000);

    expect(reported.at(-1)).toEqual([en.success, false]);
    await vi.advanceTimersByTimeAsync(3_000);
    const settled = sent.length;
    await vi.advanceTimersByTimeAsync(3_000);
    expect(sent.length).toBe(settled);
    expect(reported.at(-1)).toEqual([en.success, false]);
  });

  it("ends on the failure text, as an alert, when the sign-in fails", async () => {
    serveBackground([
      { auth: awaiting(PORTAL_ID), status: null },
      {
        auth: awaiting(PORTAL_ID),
        status: phaseStatus("failure", PORTAL_ID, "PORTAL_SIGN_IN_TIMEOUT"),
      },
    ]);
    const reported: Array<[string, boolean]> = [];
    const panel = createProviderStatusPanel({
      locale: "en",
      onStatus: (text, alert) => reported.push([text, alert]),
    });

    await panel.load();
    await vi.advanceTimersByTimeAsync(1_000);

    expect(reported.at(-1)).toEqual([
      failureText(en, "PORTAL_SIGN_IN_TIMEOUT"),
      true,
    ]);
  });

  it("keeps the OIDC method's own phase text while its sign-in is pending", async () => {
    serveBackground([
      {
        auth: awaiting(OIDC_ID),
        status: phaseStatus("loading", OIDC_ID),
      },
    ]);
    const reported: Array<[string, boolean]> = [];
    const panel = createProviderStatusPanel({
      locale: "en",
      onStatus: (text, alert) => reported.push([text, alert]),
    });

    await panel.load();
    await vi.advanceTimersByTimeAsync(1_000);

    expect(reported).toContainEqual([en.loading, false]);
    expect(reported.map(([text]) => text)).not.toContain(portalAwaitingText);
  });

  it("does not fail on a pending sign-in whose provider is unknown", async () => {
    serveBackground([
      {
        auth: awaiting(null),
        status: phaseStatus("loading", PORTAL_ID),
      },
    ]);
    const reported: Array<[string, boolean]> = [];
    const panel = createProviderStatusPanel({
      locale: "en",
      onStatus: (text, alert) => reported.push([text, alert]),
    });

    await panel.load();
    await vi.advanceTimersByTimeAsync(1_000);

    expect(reported.map(([text]) => text)).not.toContain(portalAwaitingText);
  });

  it("does not treat a loopback provider as a portal sign-in", async () => {
    serveBackground([
      {
        auth: awaiting(LOOPBACK_ID),
        status: phaseStatus("loading", LOOPBACK_ID),
      },
    ]);
    const reported: Array<[string, boolean]> = [];
    const panel = createProviderStatusPanel({
      locale: "en",
      onStatus: (text, alert) => reported.push([text, alert]),
    });

    await panel.load();
    await vi.advanceTimersByTimeAsync(1_000);

    expect(reported.map(([text]) => text)).not.toContain(portalAwaitingText);
  });

  it("replaces the waiting text with the next phase once the sign-in leaves approval", async () => {
    serveBackground([
      { auth: awaiting(PORTAL_ID), status: null },
      { auth: awaiting(PORTAL_ID), status: null },
      { auth: null, status: phaseStatus("loading", PORTAL_ID) },
      { auth: null, status: phaseStatus("success", PORTAL_ID) },
    ]);
    const reported: Array<[string, boolean]> = [];
    const panel = createProviderStatusPanel({
      locale: "en",
      onStatus: (text, alert) => reported.push([text, alert]),
    });

    await panel.load();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(reported.at(-1)).toEqual([portalAwaitingText, false]);

    await vi.advanceTimersByTimeAsync(1_000);
    expect(reported.at(-1)).toEqual([en.loading, false]);

    await vi.advanceTimersByTimeAsync(1_000);
    expect(reported.at(-1)).toEqual([en.success, false]);
  });
});
