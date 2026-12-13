import { afterEach, describe, expect, it, vi } from "vitest";
import { registerMessageRouter } from "../src/background/message-router";
import { ConfigurationService } from "../src/application/configuration-service";
import { SessionService } from "../src/application/session-service";
import type { ElevationCoordinator } from "../src/application/elevation-coordinator";
import type { SessionLifecycleCoordinator } from "../src/application/session-lifecycle-coordinator";

type Listener = (
  message: unknown,
  sender: unknown,
  respond: () => void,
) => unknown;

const warm = {
  protocolVersion: 1,
  requestId: "warm-1",
  type: "WARM_ISSUING_TOKEN",
  payload: {},
};
const popup = {
  id: "test-extension",
  url: "chrome-extension://test-extension/popup.html",
};

const router = (provider: unknown, hold = vi.fn(() => true)) => {
  const listeners: Listener[] = [];
  vi.stubGlobal("chrome", {
    runtime: {
      id: "test-extension",
      onMessage: {
        addListener: (listener: Listener) => listeners.push(listener),
      },
    },
    tabs: { query: async () => [] },
    storage: {
      local: { get: async () => ({}), set: async () => undefined },
      session: { get: async () => ({}), set: async () => undefined },
    },
  });
  registerMessageRouter(
    new ConfigurationService({
      read: async () => null,
      write: async () => undefined,
    }),
    {},
    {
      sessions: new SessionService(),
      elevation: {} as ElevationCoordinator,
      lifecycle: {} as SessionLifecycleCoordinator,
      provider,
      pressesAwaitingSignIn: { hold },
    } as never,
  );
  return (sender: unknown) => listeners[0]?.(warm, sender, () => undefined);
};

const providerWith = () => {
  const issue = vi.fn(async () => ({ ok: false, aborted: true }));
  const hold = vi.fn(() => true);
  return {
    issue,
    hold,
    provider: {
      consoleSessionIssuers: () => [{ issue }],
    },
  };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the warm-up message", () => {
  it("asks the issuer once for its token, without starting a sign-in", async () => {
    const { issue, hold, provider } = providerWith();

    router(provider, hold)(popup);

    expect(issue).toHaveBeenCalledTimes(1);
    // Nothing to issue: only the token step runs.
    await expect(
      (issue.mock.calls[0] as unknown as [Promise<unknown>])[0],
    ).resolves.toBeNull();
    expect(hold).not.toHaveBeenCalled();
  });

  it("is ignored from a tab, whatever page it claims to be", () => {
    const { issue, provider } = providerWith();
    const send = router(provider);

    send({ ...popup, tab: { id: 7, incognito: false } });
    send({
      id: "test-extension",
      url: "https://signin.aws.amazon.com/",
      tab: { id: 7, incognito: false, url: "https://signin.aws.amazon.com/" },
    });
    send({ id: "another-extension", url: popup.url });

    expect(issue).not.toHaveBeenCalled();
  });

  it("does nothing when no connection issues sessions", () => {
    expect(() => router(undefined)(popup)).not.toThrow();
    expect(() =>
      router({ consoleSessionIssuers: () => [] })(popup),
    ).not.toThrow();
  });

  it("asks every issuer once for its token and holds no sign-in", async () => {
    const issueA = vi.fn(async () => ({ ok: false, aborted: true }));
    const issueB = vi.fn(async () => ({ ok: false, aborted: true }));
    const hold = vi.fn(() => true);

    router(
      { consoleSessionIssuers: () => [{ issue: issueA }, { issue: issueB }] },
      hold,
    )(popup);

    expect(issueA).toHaveBeenCalledTimes(1);
    expect(issueB).toHaveBeenCalledTimes(1);
    await expect(
      (issueA.mock.calls[0] as unknown as [Promise<unknown>])[0],
    ).resolves.toBeNull();
    await expect(
      (issueB.mock.calls[0] as unknown as [Promise<unknown>])[0],
    ).resolves.toBeNull();
    expect(hold).not.toHaveBeenCalled();
  });
});
