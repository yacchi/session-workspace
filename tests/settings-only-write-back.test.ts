import { afterEach, describe, expect, it, vi } from "vitest";
import { registerMessageRouter } from "../src/background/message-router";
import {
  ConfigurationService,
  type ActiveConfiguration,
} from "../src/application/configuration-service";
import { SessionService } from "../src/application/session-service";
import type { ElevationCoordinator } from "../src/application/elevation-coordinator";
import type { SessionLifecycleCoordinator } from "../src/application/session-lifecycle-coordinator";
import type { ManualIniRepository } from "../src/infrastructure/manual-ini-repository";
import type { ProviderRuntimeController } from "../src/background/provider-runtime-controller";
import { changesOnlySettings } from "../src/domain/settings-only-change";

const EXTENSION_ID = "test-extension";
const OPTIONS_SENDER = {
  id: EXTENSION_ID,
  url: `chrome-extension://${EXTENSION_ID}/options.html`,
} as chrome.runtime.MessageSender;

const PROFILES =
  "[profile base]\naws_account_id = 000000000000\nrole_name = SanitizedRole\n";
const WITH_COLUMNS = `[sws-settings]\neffective_columns = profile,account\n\n${PROFILES}`;
const WITH_OTHER_COLUMNS = `[sws-settings]\neffective_columns = profile,role\n\n${PROFILES}`;
const WITH_TAG = `${WITH_COLUMNS}\n[sws-tag prod]\ncolor = #aa0000\n`;
const CHANGED_PROFILE = WITH_COLUMNS.replace(
  "SanitizedRole",
  "OtherSanitizedRole",
);
const COMPOSED =
  "[profile base]\naws_account_id = 000000000000\nrole_name = SanitizedRole\n\n[profile composed]\naws_account_id = 000000000000\nrole_name = SanitizedRole\n";

describe("a change that touches only the settings sections", () => {
  it("is told apart from one that changes what the configuration resolves to", () => {
    expect(changesOnlySettings(WITH_COLUMNS, WITH_OTHER_COLUMNS)).toBe(true);
    expect(changesOnlySettings(PROFILES, WITH_COLUMNS)).toBe(true);
    expect(changesOnlySettings(WITH_COLUMNS, WITH_TAG)).toBe(true);

    expect(changesOnlySettings(WITH_COLUMNS, CHANGED_PROFILE)).toBe(false);
    expect(
      changesOnlySettings(
        WITH_COLUMNS,
        `${WITH_COLUMNS}\n[sso-session corp]\nsso_start_url = https://example.awsapps.com/start\nsso_region = us-east-1\n`,
      ),
    ).toBe(false);
    expect(
      changesOnlySettings(
        WITH_COLUMNS,
        WITH_COLUMNS.replace(
          "effective_columns",
          "aws_projects = true\neffective_columns",
        ),
      ),
    ).toBe(false);
    expect(changesOnlySettings("[profile", WITH_COLUMNS)).toBe(false);
  });
});

type Listener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: unknown) => void,
) => boolean | undefined;

const listeners: Listener[] = [];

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
        local: { get: async () => ({}), set: async () => undefined },
        session: { get: async () => ({}), set: async () => undefined },
      },
      tabs: {
        query: async () => [],
        update: async () => undefined,
        sendMessage: async () => undefined,
      },
    },
  });
};

afterEach(() => {
  listeners.length = 0;
  vi.restoreAllMocks();
  Reflect.deleteProperty(globalThis, "chrome");
});

const setUp = async (storedIni: string) => {
  stubChrome();
  let stored: ActiveConfiguration | null = null;
  const published: ActiveConfiguration[] = [];
  const configuration = new ConfigurationService({
    read: async () => stored,
    write: async (value) => {
      stored = value;
      published.push(value);
    },
  });
  let manual: string | null = storedIni;
  const manualIni: ManualIniRepository = {
    read: async () => manual,
    write: async (rawIni) => {
      manual = rawIni;
    },
    writable: async () => true,
  };
  const recompose = vi.fn(async () => {
    const result = await configuration.activateProvided(COMPOSED);
    return result.ok;
  });
  await configuration.activateProvided(COMPOSED);
  published.length = 0;
  registerMessageRouter(
    configuration,
    {},
    {
      sessions: new SessionService(),
      elevation: {} as ElevationCoordinator,
      lifecycle: {} as SessionLifecycleCoordinator,
      manualIni,
      provider: { recompose } as unknown as ProviderRuntimeController,
    },
  );
  const activate = (rawIni: string): Promise<unknown> =>
    new Promise((resolve) => {
      listeners[0](
        {
          protocolVersion: 1,
          requestId: crypto.randomUUID(),
          type: "ACTIVATE_MANUAL_CONFIGURATION",
          payload: { rawIni },
        },
        OPTIONS_SENDER,
        resolve,
      );
    });
  return {
    activate,
    recompose,
    published,
    manual: () => manual,
    revision: () => stored?.revision ?? null,
  };
};

describe("activating the manual configuration", () => {
  it("saves a settings-only write-back without rebuilding the configuration", async () => {
    const world = await setUp(WITH_COLUMNS);
    const before = world.revision();

    const answer = await world.activate(WITH_OTHER_COLUMNS);

    expect(answer).toMatchObject({ ok: true, active: { revision: before } });
    expect(world.manual()).toBe(WITH_OTHER_COLUMNS);
    expect(world.recompose).not.toHaveBeenCalled();
    expect(world.published).toEqual([]);
    expect(world.revision()).toBe(before);
  });

  it("rebuilds when a profile changes, publishing only the composed result", async () => {
    const world = await setUp(WITH_COLUMNS);
    const before = world.revision() ?? 0;

    const answer = await world.activate(CHANGED_PROFILE);

    expect(answer).toMatchObject({ ok: true });
    expect(world.manual()).toBe(CHANGED_PROFILE);
    expect(world.recompose).toHaveBeenCalledTimes(1);
    expect(world.published.map((active) => active.rawIni)).toEqual([COMPOSED]);
    expect(world.revision()).toBe(before + 1);
  });

  it("still rejects an invalid text without saving or rebuilding", async () => {
    const world = await setUp(WITH_COLUMNS);

    const answer = await world.activate("[profile a]\nregion = us-east-1\n");

    expect(answer).toMatchObject({ ok: false });
    expect(world.manual()).toBe(WITH_COLUMNS);
    expect(world.recompose).not.toHaveBeenCalled();
    expect(world.published).toEqual([]);
  });
});
