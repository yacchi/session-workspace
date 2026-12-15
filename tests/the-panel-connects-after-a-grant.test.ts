import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createProviderStatusPanel } from "../src/application/provider-status-panel";
import { failureText, providerCopy } from "../src/application/provider-ui";
import {
  defaultProviderIntegrationSettings,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import type { ProviderIntegrationResponse } from "../src/shared/provider-integration-messages";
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

    const attempt = await panel.connectGranted();

    expect(reported).toContainEqual([
      failureText(en, "PROVIDER_NOT_SELECTED"),
      true,
    ]);
    expect(attempt).toEqual({
      ok: false,
      text: failureText(en, "PROVIDER_NOT_SELECTED"),
      alert: true,
    });
    expect(sent).toEqual([]);
    expect(permissionCalls).toEqual([]);
  });
});

const S3_ID = "s3-oidc";

type Status = NonNullable<ProviderIntegrationResponse["status"]>;

const s3Settings = (): ProviderIntegrationSettings =>
  ({
    ...defaultProviderIntegrationSettings(),
    providers: [
      {
        id: S3_ID,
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

const statusOf = (
  phase: "success" | "failure" | "cancelled",
  failureCode: string | null = null,
): Status =>
  ({
    schemaVersion: 1,
    providerId: S3_ID,
    operation: phase === "cancelled" ? "cancel" : "connect",
    candidate: null,
    phase,
    failureCode,
  }) as Status;

const answerOf = (
  requestId: string,
  ok: boolean,
  status: Status | null,
  code: string | null = null,
): ProviderIntegrationResponse =>
  ({
    protocolVersion: 1,
    requestId,
    ok,
    code,
    status,
    settings: s3Settings(),
    auths: [],
    refreshes: [],
    auth: null,
  }) as ProviderIntegrationResponse;

type Answers = {
  connect: (requestId: string) => ProviderIntegrationResponse | undefined;
  poll: Status | null;
};

const serveAnswers = (answers: Answers): { sent: string[] } => {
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
        if (message.type === "CONNECT_CONFIGURATION_PROVIDER") {
          callback(answers.connect(message.requestId));
          return;
        }
        callback(answerOf(message.requestId, true, answers.poll));
      },
    },
  });
  return { sent };
};

describe("what connectGranted answers", () => {
  const en = providerCopy("en");

  beforeEach(() => {
    installFakeDocument();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    removeFakeDocument();
    vi.unstubAllGlobals();
  });

  it("answers the cancelled sign-in as not connected, without an alert", async () => {
    serveAnswers({
      connect: (requestId) => answerOf(requestId, true, statusOf("cancelled")),
      poll: statusOf("cancelled"),
    });
    const panel = createProviderStatusPanel({ locale: "en" });
    await panel.load();
    panel.selectProvider(S3_ID);

    const attempt = panel.connectGranted();
    await vi.advanceTimersByTimeAsync(1_000);

    expect(await attempt).toEqual({
      ok: false,
      text: en.cancelled,
      alert: false,
    });
  });

  it("answers a failed sign-in with its failure and reports it once", async () => {
    serveAnswers({
      connect: (requestId) =>
        answerOf(
          requestId,
          false,
          statusOf("failure", "PORTAL_SIGN_IN_TIMEOUT"),
          "PORTAL_SIGN_IN_TIMEOUT",
        ),
      poll: statusOf("failure", "PORTAL_SIGN_IN_TIMEOUT"),
    });
    const onSignInFailed = vi.fn();
    const panel = createProviderStatusPanel({ locale: "en", onSignInFailed });
    await panel.load();
    panel.selectProvider(S3_ID);

    const attempt = panel.connectGranted();
    await vi.advanceTimersByTimeAsync(1_000);

    expect(await attempt).toEqual({
      ok: false,
      text: failureText(en, "PORTAL_SIGN_IN_TIMEOUT"),
      alert: true,
    });
    expect(onSignInFailed).toHaveBeenCalledTimes(1);
    expect(onSignInFailed).toHaveBeenCalledWith(
      S3_ID,
      "PORTAL_SIGN_IN_TIMEOUT",
    );
  });

  it("answers a successful sign-in as connected", async () => {
    serveAnswers({
      connect: (requestId) => answerOf(requestId, true, statusOf("success")),
      poll: statusOf("success"),
    });
    const onSignInFailed = vi.fn();
    const panel = createProviderStatusPanel({ locale: "en", onSignInFailed });
    await panel.load();
    panel.selectProvider(S3_ID);

    const attempt = panel.connectGranted();
    await vi.advanceTimersByTimeAsync(1_000);

    expect(await attempt).toEqual({ ok: true, text: en.success, alert: false });
    expect(onSignInFailed).not.toHaveBeenCalled();
  });

  it("answers a rejected sign-in start with the unavailable alert", async () => {
    serveAnswers({
      connect: () => undefined,
      poll: statusOf("cancelled"),
    });
    const onSignInFailed = vi.fn();
    const panel = createProviderStatusPanel({ locale: "en", onSignInFailed });
    await panel.load();
    panel.selectProvider(S3_ID);

    const attempt = panel.connectGranted();
    await vi.advanceTimersByTimeAsync(1_000);

    expect(await attempt).toEqual({
      ok: false,
      text: failureText(en, "TEMPORARILY_UNAVAILABLE"),
      alert: true,
    });
    expect(onSignInFailed).not.toHaveBeenCalled();
  });

  it("answers a successful loopback connection as connected", async () => {
    serveAnswers({
      connect: (requestId) => answerOf(requestId, true, statusOf("success")),
      poll: null,
    });
    const panel = createProviderStatusPanel({ locale: "en" });
    await panel.load();
    panel.selectProvider(LOOPBACK_ID);

    expect(await panel.connectGranted()).toEqual({
      ok: true,
      text: en.success,
      alert: false,
    });
  });

  it("answers a rejected loopback connection with the unavailable alert and reports it", async () => {
    serveAnswers({ connect: () => undefined, poll: null });
    const reported: Array<[string, boolean]> = [];
    const panel = createProviderStatusPanel({
      locale: "en",
      onStatus: (text, alert) => reported.push([text, alert]),
    });
    await panel.load();
    panel.selectProvider(LOOPBACK_ID);

    expect(await panel.connectGranted()).toEqual({
      ok: false,
      text: failureText(en, "TEMPORARILY_UNAVAILABLE"),
      alert: true,
    });
    expect(reported).toContainEqual([
      failureText(en, "TEMPORARILY_UNAVAILABLE"),
      true,
    ]);
  });

  it("answers a second grant during a running sign-in with an empty, silent attempt", async () => {
    const { sent } = serveAnswers({
      connect: (requestId) => answerOf(requestId, true, statusOf("success")),
      poll: statusOf("success"),
    });
    const panel = createProviderStatusPanel({ locale: "en" });
    await panel.load();
    panel.selectProvider(S3_ID);

    const first = panel.connectGranted();
    expect(await panel.connectGranted()).toEqual({
      ok: false,
      text: "",
      alert: false,
    });
    expect(
      sent.filter((type) => type === "CONNECT_CONFIGURATION_PROVIDER"),
    ).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(1_000);
    expect(await first).toEqual({ ok: true, text: en.success, alert: false });
  });

  it("resolves the attempt after the panel has settled", async () => {
    serveAnswers({
      connect: (requestId) => answerOf(requestId, true, statusOf("cancelled")),
      poll: statusOf("cancelled"),
    });
    const log: string[] = [];
    const panel = createProviderStatusPanel({
      locale: "en",
      onOperationSettled: () => {
        log.push("settled");
      },
    });
    await panel.load();
    panel.selectProvider(S3_ID);

    const done = panel.connectGranted().then(() => {
      log.push("resolved");
    });
    await vi.advanceTimersByTimeAsync(1_000);
    await done;

    expect(log).toEqual(["settled", "resolved"]);
  });
});
