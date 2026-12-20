import { afterEach, describe, expect, it, vi } from "vitest";
import { registerMessageRouter } from "../src/background/message-router";
import { ConfigurationService } from "../src/application/configuration-service";
import { SessionService } from "../src/application/session-service";
import type { ElevationCoordinator } from "../src/application/elevation-coordinator";
import type { SessionLifecycleCoordinator } from "../src/application/session-lifecycle-coordinator";
import type { ManualIniRepository } from "../src/infrastructure/manual-ini-repository";
import type { ProviderRuntimeController } from "../src/background/provider-runtime-controller";

const EXTENSION_ID = "test-extension";

const OPTIONS_SENDER = {
  id: EXTENSION_ID,
  url: `chrome-extension://${EXTENSION_ID}/options.html`,
} as chrome.runtime.MessageSender;

const PROFILE_INI =
  "[profile base]\naws_account_id = 000000000000\nrole_name = SanitizedRole\n";

type Listener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: unknown) => void,
) => boolean | undefined;

const listeners: Listener[] = [];
const events: string[] = [];
let sequence = 0;

const stubChrome = (): void => {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: EXTENSION_ID,
        onMessage: {
          addListener: (listener: Listener) => listeners.push(listener),
        },
        getURL: (path: string) => `chrome-extension://${EXTENSION_ID}/${path}`,
      },
      storage: {
        local: {
          get: async () => ({}),
          set: async () => undefined,
        },
        session: {
          get: async () => ({}),
          set: async () => undefined,
        },
      },
      tabs: {
        query: async () => [],
        update: async () => undefined,
        sendMessage: async () => undefined,
      },
    },
  });
};

const service = () => {
  const configuration = new ConfigurationService({
    read: async () => null,
    write: async () => undefined,
  } as never);
  const spy = vi.spyOn(configuration, "activateManual");
  return { configuration, spy };
};

const fakeManualIni = (
  options: { failWrite?: boolean; newerInSync?: boolean } = {},
) => {
  const repository: ManualIniRepository = {
    read: async () => null,
    write: async (rawIni: string) => {
      events.push(`write:${JSON.stringify(rawIni)}`);
      if (options.failWrite) throw new Error("storage refused");
    },
    writable: async () => !options.newerInSync,
  };
  return repository;
};

const fakeProvider = (recompose: () => Promise<boolean>) =>
  ({ recompose }) as unknown as ProviderRuntimeController;

const recomposeNow = async (): Promise<boolean> => {
  events.push("recompose");
  return true;
};

const register = (
  configuration: ConfigurationService,
  runtime: {
    manualIni?: ManualIniRepository;
    provider?: ProviderRuntimeController;
  },
): void => {
  registerMessageRouter(
    configuration,
    {},
    {
      sessions: new SessionService(),
      elevation: {} as ElevationCoordinator,
      lifecycle: {} as SessionLifecycleCoordinator,
      ...runtime,
    },
  );
};

const request = (rawIni: string) => {
  sequence += 1;
  return {
    protocolVersion: 1,
    requestId: `req-${sequence}`,
    type: "ACTIVATE_MANUAL_CONFIGURATION",
    payload: { rawIni },
  };
};

const ask = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
): Promise<unknown> =>
  new Promise((resolve) => {
    const listener = listeners[0];
    if (!listener) throw new Error("the router registered no listener");
    const handled = listener(message, sender, resolve);
    if (!handled) resolve(undefined);
  });

const codesOf = (answer: unknown): string[] =>
  (answer as { diagnostics: { code: string }[] }).diagnostics.map(
    (item) => item.code,
  );

afterEach(() => {
  listeners.length = 0;
  events.length = 0;
  vi.restoreAllMocks();
  Reflect.deleteProperty(globalThis, "chrome");
});

describe("an emptied manual configuration is cleared", () => {
  it("refuses activation without activating or writing while sync holds newer settings", async () => {
    stubChrome();
    const { configuration, spy } = service();
    register(configuration, {
      manualIni: fakeManualIni({ newerInSync: true }),
      provider: fakeProvider(recomposeNow),
    });

    for (const rawIni of ["", PROFILE_INI]) {
      const answer = await ask(request(rawIni), OPTIONS_SENDER);
      expect(answer).toMatchObject({ ok: false, active: null });
      expect(codesOf(answer)).toEqual(["SYNC_UPDATE_REQUIRED"]);
    }
    expect(spy).not.toHaveBeenCalled();
    expect(events).toEqual([]);
  });

  it("writes an empty text and recomposes when the text is blank", async () => {
    stubChrome();
    const { configuration, spy } = service();
    register(configuration, {
      manualIni: fakeManualIni(),
      provider: fakeProvider(recomposeNow),
    });

    const message = request("");
    const answer = await ask(message, OPTIONS_SENDER);

    expect(answer).toEqual({
      protocolVersion: 1,
      requestId: message.requestId,
      ok: true,
      active: null,
    });
    expect(events).toEqual(['write:""', "recompose"]);
    expect(spy).not.toHaveBeenCalled();
  });

  it("stores the empty string, never the whitespace of a blank text", async () => {
    stubChrome();
    const { configuration } = service();
    register(configuration, {
      manualIni: fakeManualIni(),
      provider: fakeProvider(recomposeNow),
    });

    const answer = await ask(request("  \n\t\n"), OPTIONS_SENDER);

    expect(answer).toMatchObject({ ok: true, active: null });
    expect(events).toEqual(['write:""', "recompose"]);
  });

  it("answers a failure and does not recompose when the write is refused", async () => {
    stubChrome();
    const { configuration } = service();
    register(configuration, {
      manualIni: fakeManualIni({ failWrite: true }),
      provider: fakeProvider(recomposeNow),
    });

    const message = request("");
    const answer = await ask(message, OPTIONS_SENDER);

    expect(answer).toEqual({
      protocolVersion: 1,
      requestId: message.requestId,
      ok: false,
      diagnostics: [],
      active: null,
    });
    expect(events).toEqual(['write:""']);
  });

  it("still answers ok when recomposing fails after the write", async () => {
    stubChrome();
    const { configuration } = service();
    register(configuration, {
      manualIni: fakeManualIni(),
      provider: fakeProvider(async () => {
        events.push("recompose");
        throw new Error("provider unavailable");
      }),
    });

    const answer = await ask(request(""), OPTIONS_SENDER);

    expect(answer).toMatchObject({ ok: true, active: null });
    expect(events).toEqual(['write:""', "recompose"]);
  });

  it("answers only once recompose has settled", async () => {
    stubChrome();
    const { configuration } = service();
    let release: () => void = () => undefined;
    register(configuration, {
      manualIni: fakeManualIni(),
      provider: fakeProvider(
        () =>
          new Promise<boolean>((resolve) => {
            release = () => {
              events.push("recompose");
              resolve(true);
            };
          }),
      ),
    });

    let answered = false;
    const answer = ask(request(""), OPTIONS_SENDER).then((result) => {
      answered = true;
      return result;
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(answered).toBe(false);

    release();
    expect(await answer).toMatchObject({ ok: true, active: null });
    expect(events).toEqual(['write:""', "recompose"]);
  });

  it("keeps a comment-only text rejected and leaves the stored text alone", async () => {
    stubChrome();
    const { configuration, spy } = service();
    register(configuration, {
      manualIni: fakeManualIni(),
      provider: fakeProvider(recomposeNow),
    });

    const answer = await ask(request("# only a comment\n"), OPTIONS_SENDER);

    expect(answer).toMatchObject({ ok: false });
    expect(codesOf(answer)).toContain("CONFIG_PARSE_FAILED");
    expect(spy).toHaveBeenCalledTimes(1);
    expect(events).toEqual([]);
  });

  it("keeps a text without a usable profile rejected and unwritten", async () => {
    stubChrome();
    const { configuration } = service();
    register(configuration, {
      manualIni: fakeManualIni(),
      provider: fakeProvider(recomposeNow),
    });

    const answer = await ask(
      request("[profile a]\nregion = us-east-1\n"),
      OPTIONS_SENDER,
    );

    expect(answer).toMatchObject({ ok: false });
    expect(codesOf(answer)).toContain("NO_USABLE_PROFILE");
    expect(events).toEqual([]);
  });

  it("writes and recomposes a text with a usable profile as before", async () => {
    stubChrome();
    const { configuration } = service();
    register(configuration, {
      manualIni: fakeManualIni(),
      provider: fakeProvider(recomposeNow),
    });

    const answer = await ask(request(PROFILE_INI), OPTIONS_SENDER);

    expect(answer).toMatchObject({ ok: true });
    expect((answer as { active: unknown }).active).not.toBeNull();
    expect(events).toEqual([
      `write:${JSON.stringify(PROFILE_INI)}`,
      "recompose",
    ]);
  });

  it("refuses a blank text from a sender that is not the options page", async () => {
    stubChrome();
    const { configuration, spy } = service();
    register(configuration, {
      manualIni: fakeManualIni(),
      provider: fakeProvider(recomposeNow),
    });

    const message = request("");
    const answer = await ask(message, {
      id: EXTENSION_ID,
      url: "https://example.com/",
    } as chrome.runtime.MessageSender);

    expect(answer).toMatchObject({ ok: false });
    expect(codesOf(answer)).toContain("MESSAGE_INVALID");
    expect(events).toEqual([]);
    expect(spy).not.toHaveBeenCalled();
  });

  it("keeps the strict rejection of a blank text when no manual store is registered", async () => {
    stubChrome();
    const { configuration, spy } = service();
    register(configuration, { provider: fakeProvider(recomposeNow) });

    const answer = await ask(request(""), OPTIONS_SENDER);

    expect(answer).toMatchObject({ ok: false });
    expect(codesOf(answer)).toContain("CONFIG_PARSE_FAILED");
    expect(spy).toHaveBeenCalledTimes(1);
    expect(events).toEqual([]);
  });
});
