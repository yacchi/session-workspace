import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CONNECT_RESPONSE_DEADLINE_MS,
  createProviderStatusPanel,
  type ProviderStatusPanel,
} from "../src/application/provider-status-panel";
import type { ConnectAttempt } from "../src/application/pending-provider-connect";
import { failureText, providerCopy } from "../src/application/provider-ui";
import {
  defaultProviderIntegrationSettings,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import type { ProviderIntegrationResponse } from "../src/shared/provider-integration-messages";
import { installFakeDocument, removeFakeDocument } from "./fake-dom";

const S3_ID = "s3-oidc";
const CONNECT = "CONNECT_CONFIGURATION_PROVIDER";
const STATUS = "GET_PROVIDER_STATUS";

type Status = NonNullable<ProviderIntegrationResponse["status"]>;

interface Call {
  type: string;
  requestId: string;
  index: number;
  callback: (raw: unknown) => void;
}

interface Reply {
  ok?: boolean;
  code?: string | null;
  status?: Status | null;
}

const HOLD = "hold" as const;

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
    ],
  }) as ProviderIntegrationSettings;

const phaseStatus = (
  phase: "success" | "failure",
  failureCode: string | null = null,
): Status =>
  ({
    schemaVersion: 1,
    providerId: S3_ID,
    operation: "connect",
    candidate: null,
    phase,
    failureCode,
  }) as Status;

const responseOf = (call: Call, answer: Reply): ProviderIntegrationResponse =>
  ({
    protocolVersion: 1,
    requestId: call.requestId,
    ok: answer.ok ?? true,
    code: answer.code ?? null,
    status: answer.status ?? null,
    settings: s3Settings(),
    auths: [],
    refreshes: [],
    auth: null,
  }) as ProviderIntegrationResponse;

const serveBackground = (answer: (call: Call) => Reply | typeof HOLD) => {
  const sent: Call[] = [];
  const held: Call[] = [];
  const counts = new Map<string, number>();
  vi.stubGlobal("chrome", {
    runtime: {
      id: "test-extension",
      lastError: undefined,
      sendMessage: (
        message: { requestId: string; type: string },
        callback: (raw: unknown) => void,
      ) => {
        const index = counts.get(message.type) ?? 0;
        counts.set(message.type, index + 1);
        const call: Call = {
          type: message.type,
          requestId: message.requestId,
          index,
          callback,
        };
        sent.push(call);
        const next = answer(call);
        if (next === HOLD) {
          held.push(call);
          return;
        }
        callback(responseOf(call, next));
      },
    },
    permissions: {
      contains: (_input: unknown, callback: (value: boolean) => void) =>
        callback(true),
    },
  });
  return { sent, held };
};

const sentOf = (sent: Call[], type: string): Call[] =>
  sent.filter((call) => call.type === type);

const reply = (call: Call, answer: Reply): void => {
  call.callback(responseOf(call, answer));
};

describe("an unanswered sign-in from the status panel ends at one deadline", () => {
  const en = providerCopy("en");
  const TIMEOUT = failureText(en, "TIMEOUT");
  const D = CONNECT_RESPONSE_DEADLINE_MS;

  beforeEach(() => {
    installFakeDocument();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    removeFakeDocument();
    vi.unstubAllGlobals();
  });

  const startSignIn = async (answer: (call: Call) => Reply | typeof HOLD) => {
    const statuses: Array<[string, boolean]> = [];
    const signInFailures: Array<[string, string]> = [];
    const busy: boolean[] = [];
    const background = serveBackground((call) =>
      call.type === STATUS && call.index === 0 ? {} : answer(call),
    );
    const panel: ProviderStatusPanel = createProviderStatusPanel({
      locale: "en",
      onStatus: (text, alert) => statuses.push([text, alert]),
      onSignInFailed: (providerId, code) =>
        signInFailures.push([providerId, code]),
      onBusy: (value) => busy.push(value),
    });
    await panel.load();
    panel.selectProvider(S3_ID);
    const state: { attempt?: ConnectAttempt } = {};
    void panel.connectGranted().then((value) => {
      state.attempt = value;
    });
    await vi.advanceTimersByTimeAsync(0);
    return { panel, background, statuses, signInFailures, busy, state };
  };

  it("times out at the deadline when CONNECT is held and the polls are answered", async () => {
    const { panel, background, statuses, signInFailures, busy, state } =
      await startSignIn((call) => (call.type === CONNECT ? HOLD : {}));

    await vi.advanceTimersByTimeAsync(D - 1);
    expect(state.attempt).toBeUndefined();

    await vi.advanceTimersByTimeAsync(1);
    expect(state.attempt).toEqual({ ok: false, text: TIMEOUT, alert: true });
    expect(signInFailures).toEqual([[S3_ID, "TIMEOUT"]]);
    expect(busy.at(-1)).toBe(false);

    const statusCount = statuses.length;
    const failureCount = signInFailures.length;
    reply(sentOf(background.held, CONNECT)[0], {
      ok: false,
      code: "ACCESS_DENIED",
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(statuses).toHaveLength(statusCount);
    expect(signInFailures).toHaveLength(failureCount);

    void panel.connectGranted();
    await vi.advanceTimersByTimeAsync(0);
    expect(sentOf(background.sent, CONNECT)).toHaveLength(2);
  });

  it("times out at the deadline when a status poll is held and the CONNECT is unanswered", async () => {
    const { background, statuses, signInFailures, state } = await startSignIn(
      () => HOLD,
    );

    await vi.advanceTimersByTimeAsync(D - 1);
    expect(state.attempt).toBeUndefined();

    await vi.advanceTimersByTimeAsync(1);
    expect(state.attempt).toEqual({ ok: false, text: TIMEOUT, alert: true });
    expect(signInFailures).toEqual([[S3_ID, "TIMEOUT"]]);

    const statusCount = statuses.length;
    const pollCount = sentOf(background.sent, STATUS).length;
    reply(sentOf(background.held, STATUS)[0], {
      status: phaseStatus("failure", "ACCESS_DENIED"),
    });
    await vi.advanceTimersByTimeAsync(3_000);
    expect(statuses).toHaveLength(statusCount);
    expect(sentOf(background.sent, STATUS)).toHaveLength(pollCount);
  });

  it("keeps a CONNECT success and does not time out while the closing status request is held", async () => {
    const { statuses, signInFailures, state } = await startSignIn((call) => {
      if (call.type === CONNECT) return { status: phaseStatus("success") };
      if (call.type === STATUS && call.index === 1)
        return { status: phaseStatus("success") };
      return call.type === STATUS && call.index >= 2 ? HOLD : {};
    });

    await vi.advanceTimersByTimeAsync(D - 1);
    expect(state.attempt).toBeUndefined();

    await vi.advanceTimersByTimeAsync(1);
    expect(state.attempt).toEqual({
      ok: true,
      text: en.success,
      alert: false,
    });
    expect(statuses).not.toContainEqual([TIMEOUT, true]);
    expect(signInFailures).toEqual([]);
  });
});
