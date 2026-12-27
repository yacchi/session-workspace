import { afterEach, describe, expect, it, vi } from "vitest";
import { SessionService } from "../src/application/session-service";
import { ConfigurationService } from "../src/application/configuration-service";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";

const OPT_IN_URL =
  "https://us-east-1.signin.aws.amazon.com/sessions/v1/opt-in?redirect_uri=https%3A%2F%2Fus-east-1.console.aws.amazon.com%2Fconsole%2Fhome%3Fregion%3Dus-east-1";

const rawIni = `[sandbox]
aws_account_id = 111122223333
role_name = ReadOnlyAccess
`;
const graph = resolveConfiguration(parseIni(rawIni));
const configuration = () =>
  new ConfigurationService({
    read: async () => ({
      schemaVersion: 1 as const,
      rawIni,
      revision: 3,
      graph,
      diagnostics: graph.diagnostics,
    }),
    write: async () => undefined,
  });

const stubChrome = (): void => {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: { tabs: { query: async () => [] } },
  });
};

type Call = { url: string; init: RequestInit | undefined };

const fakeAws = (
  options: {
    enabled?: boolean;
    optIn?: () => Promise<Response>;
  } = {},
): Call[] => {
  let enabled = options.enabled ?? false;
  const calls: Call[] = [];
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    if (String(input) === OPT_IN_URL) {
      if (options.optIn) return options.optIn();
      enabled = true;
      return new Response(null, { status: 200 });
    }
    return enabled
      ? new Response(JSON.stringify({ sessions: [] }), { status: 200 })
      : new Response(null, { status: 404 });
  });
  return calls;
};

const enable = async (): Promise<boolean> => {
  stubChrome();
  const { enableMultiSession } = await import(
    "../src/background/message-router"
  );
  return enableMultiSession(new SessionService(), configuration());
};

describe("turning multi-session on from the extension", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends the opt-in request with credentials and no redirect, then reads the list", async () => {
    const calls = fakeAws();

    expect(await enable()).toBe(true);

    const optIn = calls.filter((call) => call.url === OPT_IN_URL);
    expect(optIn).toHaveLength(1);
    expect(optIn[0].init?.credentials).toBe("include");
    expect(optIn[0].init?.redirect).toBe("manual");
    expect(calls.at(-1)?.url).not.toBe(OPT_IN_URL);
  });

  it("is not enabled when the list still answers 404 after the request, and sends no second request", async () => {
    const calls = fakeAws({
      optIn: async () => new Response(null, { status: 200 }),
    });

    expect(await enable()).toBe(false);

    expect(calls.filter((call) => call.url === OPT_IN_URL)).toHaveLength(1);
  });

  it("is not enabled, and does not throw, when the request fails", async () => {
    fakeAws({
      optIn: async () => {
        throw new TypeError("network");
      },
    });

    await expect(enable()).resolves.toBe(false);
  });

  it("sends no opt-in request when the list already answers", async () => {
    const calls = fakeAws({ enabled: true });

    expect(await enable()).toBe(true);

    expect(calls.some((call) => call.url === OPT_IN_URL)).toBe(false);
  });

  it("loads the stored sessions before it records the list, and saves after", async () => {
    fakeAws();
    stubChrome();
    const { enableMultiSession } = await import(
      "../src/background/message-router"
    );
    const steps: string[] = [];
    const sessions = new SessionService(undefined, {
      read: async () => {
        steps.push("read");
        return [];
      },
      commit: async (change: (current: never[]) => unknown[]) => {
        steps.push("commit");
        return change([]);
      },
    } as never);

    expect(await enableMultiSession(sessions, configuration())).toBe(true);

    expect(steps[0]).toBe("read");
    expect(steps.at(-1)).toBe("commit");
  });
});
