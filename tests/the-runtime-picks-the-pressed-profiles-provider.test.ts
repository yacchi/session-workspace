import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ConfigurationService } from "../src/application/configuration-service";
import type {
  ActiveConfiguration,
  ConfigurationRepository,
} from "../src/application/configuration-service";
import type { ProviderSourceScriptGateway } from "../src/application/configuration-provider-coordinator";
import { ProviderRuntimeController } from "../src/background/provider-runtime-controller";
import type { ProviderAuthRuntime } from "../src/domain/configuration-provider";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import {
  defaultProviderIntegrationSettings,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import type { ScriptSource } from "../src/domain/script";

const NOW = 1_800_000_000_000;
const EXAMPLE = "https://example.awsapps.com/start";
const OTHER = "https://other.awsapps.com/start";
const UNSERVED = "https://unserved.awsapps.com/start";
const PORTAL = "https://ssoins-example000000000.portal.us-east-1.app.aws";

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const sink = (events: ProviderDiagnosticEvent[]) => ({
  read: async () => [...events],
  append: async (event: ProviderDiagnosticEvent) => {
    events.push(event);
  },
  clear: async () => {
    events.length = 0;
  },
});

type ProviderEntry = ProviderIntegrationSettings["providers"][number];

const entry = (
  id: string,
  startUrl: string,
  oidcRegion: string,
  overrides: Partial<ProviderEntry> = {},
): ProviderEntry =>
  ({
    id,
    name: id,
    kind: "s3",
    sources: ["identity-center"],
    enabled: true,
    region: "ap-northeast-1",
    bucket: "",
    key: "",
    awsDeployment: { kind: "identity-center", startUrl, oidcRegion },
    fetchIdentity: null,
    derivedFrom: null,
    ...overrides,
  }) as ProviderEntry;

const EXAMPLE_ENTRY = entry("example-config", EXAMPLE, "us-east-1");
const OTHER_ENTRY = entry("other-config", OTHER, "ap-northeast-1");
const PORTAL_ENTRY = entry("portal-config", PORTAL, "us-east-1", {
  awsDeployment: {
    kind: "identity-center",
    startUrl: PORTAL,
    oidcRegion: "us-east-1",
    method: "portal-session",
  },
});

const session = (name: string, url: string, region: string): string =>
  `[sso-session ${name}]\nsso_start_url = ${url}\nsso_region = ${region}\n`;
const admin = (name: string, extra = ""): string =>
  `[profile ${name}]\n${extra}sso_account_id = 111122223333\nsso_role_name = ExampleAdmin\n`;

const MANUAL =
  session("example", EXAMPLE, "us-east-1") +
  session("other", OTHER, "ap-northeast-1") +
  session("unserved", UNSERVED, "us-east-1") +
  "[profile manual-base]\nregion = us-east-1\n";
const PAYLOAD =
  session("payload", OTHER, "ap-northeast-1") +
  "[profile payload-base]\nregion = us-east-1\n";
const PAYLOAD_SOURCE: ScriptSource = {
  kind: "s3",
  providerId: "other-config",
  providerName: "other-config",
  revision: null,
  identity: {
    region: "ap-northeast-1",
    bucket: "example-bucket",
    key: "config",
  },
  text: PAYLOAD,
  profiles: null,
};
const ACTIVE =
  MANUAL +
  PAYLOAD +
  admin("example-admin", "sso_session = example\n") +
  admin("other-admin", "sso_session = other\n") +
  admin("unserved-admin", "sso_session = unserved\n") +
  admin("payload-admin", "sso_session = payload\nsws_source = other-config\n") +
  admin("listed-admin", "sws_source = example-config\n") +
  admin("manual-sourced", "sso_session = other\nsws_source = manual\n") +
  admin(
    "foreign-sourced",
    "sso_session = other\nsws_source = unknown-config\n",
  );

const settings = (providers: ProviderEntry[]): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers,
});

const memoryArea = () => {
  const items = new Map<string, unknown>();
  const area = {
    get: async (keys: string | string[] | null) => {
      const names =
        keys === null
          ? [...items.keys()]
          : typeof keys === "string"
            ? [keys]
            : keys;
      return Object.fromEntries(
        names
          .filter((key) => items.has(key))
          .map((key) => [key, structuredClone(items.get(key))]),
      );
    },
    set: async (values: Record<string, unknown>) => {
      for (const [key, value] of Object.entries(values)) {
        items.set(key, structuredClone(value));
      }
    },
    remove: async (keys: string | string[]) => {
      for (const key of typeof keys === "string" ? [keys] : keys) {
        items.delete(key);
      }
    },
  };
  return { items, area };
};

const harness = async (
  options: {
    providers?: ProviderEntry[];
    active?: string | null;
    manual?: string | null;
    contributors?: ScriptSource[];
    initialize?: boolean;
  } = {},
) => {
  const windowCreate = vi.fn<
    (options: {
      url?: string;
      type?: string;
      focused?: boolean;
    }) => Promise<{ id: number }>
  >(async () => ({ id: 7 }));
  const windowRemove = vi.fn<(windowId: number) => Promise<void>>(
    async () => undefined,
  );
  const contains = vi.fn<(o: { origins: string[] }) => Promise<boolean>>(
    async () => true,
  );
  const request = vi.fn<(o: { origins: string[] }) => Promise<boolean>>(
    async () => true,
  );
  const updateDynamicRules = vi.fn(async () => undefined);
  const local = memoryArea();
  const sessionArea = memoryArea();
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: "test-extension",
        getURL: (path: string) => "chrome-extension://test-extension/" + path,
      },
      permissions: { contains, request },
      declarativeNetRequest: { updateDynamicRules },
      windows: {
        getCurrent: async () => ({}),
        create: windowCreate,
        remove: windowRemove,
        onRemoved: { addListener: () => undefined },
        onBoundsChanged: { addListener: () => undefined },
      },
      storage: {
        local: local.area,
        session: sessionArea.area,
      },
    },
  });

  let registrationCount = 0;
  const fetchMock = vi.fn((input: RequestInfo | URL): Promise<Response> => {
    const url = String(input);
    if (url.includes("/client/register")) {
      registrationCount += 1;
      return Promise.resolve(
        json({
          clientId: `client-id-${registrationCount}`,
          clientSecret: `client-secret-${registrationCount}`,
          clientIdIssuedAt: 1_800_000_000,
          clientSecretExpiresAt: 1_900_000_000,
        }),
      );
    }
    return Promise.reject(new Error("network disabled in tests"));
  });
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: fetchMock,
  });

  const runtimes = new Map<string, ProviderAuthRuntime>();
  const slotFor = (id: string) => ({
    read: async () => runtimes.get(id) ?? null,
    write: async (value: ProviderAuthRuntime) => {
      runtimes.set(id, value);
    },
    clear: async () => {
      runtimes.delete(id);
    },
    readLastFailure: async () => null,
    writeLastFailure: async () => undefined,
  });
  const authRuntime = {
    for: (id: string) => slotFor(id),
    clear: async (id: string) => {
      runtimes.delete(id);
    },
  };

  let active: ActiveConfiguration | null = null;
  let activeReadFails = false;
  const failActiveRead = (): void => {
    activeReadFails = true;
  };
  const configuration: ConfigurationRepository = {
    read: async () => {
      if (activeReadFails) {
        throw new Error("storage");
      }
      return active;
    },
    write: async (value) => {
      active = value;
    },
  };
  const contributors = vi.fn(
    async (): Promise<ScriptSource[]> => options.contributors ?? [],
  );
  const script: ProviderSourceScriptGateway = {
    compose: async (candidates) => ({
      ok: true,
      rawIni: candidates.map((candidate) => candidate.sourceText).join("\n"),
    }),
    contributors,
  };
  const manualIni = {
    read: vi.fn(
      async (): Promise<string | null> =>
        options.manual === undefined ? MANUAL : options.manual,
    ),
    write: async () => undefined,
  };
  const history = {
    signedInBefore: vi.fn<(providerId: string) => Promise<boolean>>(
      async () => false,
    ),
    remember: vi.fn<(providerId: string, at: number) => Promise<void>>(
      async () => undefined,
    ),
    forget: vi.fn<(providerId: string) => Promise<void>>(async () => undefined),
  };
  const events: ProviderDiagnosticEvent[] = [];

  const controller = new ProviderRuntimeController(
    new ConfigurationService(configuration),
    {
      read: async () =>
        settings(options.providers ?? [EXAMPLE_ENTRY, OTHER_ENTRY]),
      write: async () => undefined,
    },
    {
      read: async () => ({ schemaVersion: 1, selectedProviderId: null }),
      write: async () => undefined,
    },
    authRuntime,
    script,
    manualIni,
    undefined,
    sink(events),
    {
      read: async () => [],
      write: async () => undefined,
      clear: async () => undefined,
    },
    () => NOW,
    {
      recordFetch: async () => undefined,
      applySettings: async () => undefined,
      authorized: async () => undefined,
    },
    undefined,
    undefined,
    history,
  );

  const activate = (text: string) =>
    new ConfigurationService(configuration).activateProvided(text);
  if (options.active !== null) {
    expect((await activate(options.active ?? ACTIVE)).ok).toBe(true);
  }
  if (options.initialize !== false) {
    await controller.initialize();
  }

  return {
    controller,
    windowCreate,
    history,
    manualIni,
    contributors,
    activate,
    failActiveRead,
  };
};

type Harness = Awaited<ReturnType<typeof harness>>;

const press = ({ controller }: Harness, name: string) =>
  controller.authorizeIssuing({
    profileName: name,
    roleName: "ExampleAdmin",
    account: "example-dev",
  });

const issuerProviderOf = async (
  { controller }: Harness,
  name: string,
): Promise<string | null> => {
  const choice = await controller.issuingFor(name);
  return choice.kind === "issuer" ? choice.providerId : null;
};

describe("The provider runtime picks the pressed profile's Provider", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["Date", "setTimeout", "clearTimeout"],
      now: NOW,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(globalThis, "chrome");
    Reflect.deleteProperty(globalThis, "fetch");
    vi.restoreAllMocks();
  });

  it("answers the issuer of the Provider serving each profile's sso-session", async () => {
    const h = await harness();
    const issuers = h.controller.consoleSessionIssuers();

    const other = await h.controller.issuingFor("other-admin");
    const example = await h.controller.issuingFor("example-admin");

    expect(other).toMatchObject({ kind: "issuer", providerId: "other-config" });
    expect(other.kind === "issuer" ? other.issuer : null).toBe(issuers[1]);
    expect(example).toMatchObject({
      kind: "issuer",
      providerId: "example-config",
    });
    expect(example.kind === "issuer" ? example.issuer : null).toBe(issuers[0]);
  });

  it("declines with no-connection and starts no sign-in when no Provider serves the profile", async () => {
    const h = await harness();

    expect(await h.controller.issuingFor("unserved-admin")).toEqual({
      kind: "no-connection",
    });
    expect(await h.controller.issuingFor("missing")).toEqual({
      kind: "no-connection",
    });
    expect(await press(h, "unserved-admin")).toEqual({
      ok: false,
      code: "SESSION_ISSUE_NO_CONNECTION",
    });
    expect(h.windowCreate).not.toHaveBeenCalled();
    expect(h.history.signedInBefore).not.toHaveBeenCalled();

    const empty = await harness({ active: null });
    expect(await empty.controller.issuingFor("other-admin")).toEqual({
      kind: "no-connection",
    });
  });

  it("reads the sso-session from the payload of the Provider that listed the profile", async () => {
    const listed = await harness({ contributors: [PAYLOAD_SOURCE] });
    expect(await issuerProviderOf(listed, "payload-admin")).toBe(
      "other-config",
    );

    const none = await harness({ contributors: [] });
    expect(await none.controller.issuingFor("payload-admin")).toEqual({
      kind: "no-connection",
    });

    const foreign = await harness({
      contributors: [{ ...PAYLOAD_SOURCE, providerId: "example-config" }],
    });
    expect(await foreign.controller.issuingFor("payload-admin")).toEqual({
      kind: "no-connection",
    });
  });

  it("answers the chosen Provider's OIDC region and null without a connection", async () => {
    const h = await harness();

    expect(await h.controller.identityCenterRegionFor("example-admin")).toBe(
      "us-east-1",
    );
    expect(await h.controller.identityCenterRegionFor("other-admin")).toBe(
      "ap-northeast-1",
    );
    expect(
      await h.controller.identityCenterRegionFor("unserved-admin"),
    ).toBeNull();
    expect(await h.controller.identityCenterRegionFor("missing")).toBeNull();
  });

  it("lists only enabled Providers' issuers in settings order", async () => {
    const h = await harness({
      providers: [
        OTHER_ENTRY,
        entry("disabled-config", EXAMPLE, "us-east-1", { enabled: false }),
        EXAMPLE_ENTRY,
      ],
    });
    const issuers = h.controller.consoleSessionIssuers();
    const other = await h.controller.issuingFor("other-admin");
    const example = await h.controller.issuingFor("example-admin");

    expect(issuers).toHaveLength(2);
    expect(other.kind === "issuer" ? other.issuer : null).toBe(issuers[0]);
    expect(example.kind === "issuer" ? example.issuer : null).toBe(issuers[1]);
    expect(example).toMatchObject({ providerId: "example-config" });
  });

  it("drops a disabled Provider's issuer after settings change", async () => {
    const h = await harness({
      providers: [PORTAL_ENTRY, EXAMPLE_ENTRY, OTHER_ENTRY],
    });

    await h.controller.saveSettings(
      settings([
        { ...PORTAL_ENTRY, enabled: false },
        { ...EXAMPLE_ENTRY, enabled: false },
        OTHER_ENTRY,
      ]),
    );
    const other = await h.controller.issuingFor("other-admin");

    expect(h.controller.consoleSessionIssuers()).toEqual([
      other.kind === "issuer" ? other.issuer : null,
    ]);
    expect(await h.controller.issuingFor("example-admin")).toEqual({
      kind: "no-connection",
    });
  });

  it("answers unready and no press before initialize", async () => {
    const h = await harness({ initialize: false });

    expect(await h.controller.issuingFor("other-admin")).toEqual({
      kind: "unready",
    });
    expect(
      await h.controller.identityCenterRegionFor("other-admin"),
    ).toBeNull();
    expect(press(h, "other-admin")).toBeNull();
    expect(h.controller.consoleSessionIssuers()).toEqual([]);
  });

  it("never rejects and does not memoise a failed read", async () => {
    const failing = await harness();
    failing.failActiveRead();
    expect(await failing.controller.issuingFor("other-admin")).toEqual({
      kind: "unready",
    });
    expect(await press(failing, "other-admin")).toEqual({
      ok: false,
      code: "PROVIDER_UNAVAILABLE",
    });
    expect(failing.windowCreate).not.toHaveBeenCalled();

    const manual = await harness();
    manual.manualIni.read.mockRejectedValueOnce(new Error("storage"));
    expect(await manual.controller.issuingFor("other-admin")).toEqual({
      kind: "no-connection",
    });
    expect(await issuerProviderOf(manual, "other-admin")).toBe("other-config");

    const payload = await harness({ contributors: [PAYLOAD_SOURCE] });
    payload.contributors.mockRejectedValueOnce(new Error("storage"));
    expect(await payload.controller.issuingFor("payload-admin")).toEqual({
      kind: "no-connection",
    });

    const unparsable = await harness({
      manual: session("other", OTHER, "ap-northeast-1"),
    });
    expect(await unparsable.controller.issuingFor("other-admin")).toEqual({
      kind: "no-connection",
    });
  });

  it("reads each source once per revision and only for its own connection", async () => {
    const h = await harness({ contributors: [PAYLOAD_SOURCE] });

    expect(await issuerProviderOf(h, "other-admin")).toBe("other-config");
    expect(await issuerProviderOf(h, "other-admin")).toBe("other-config");
    expect(h.manualIni.read).toHaveBeenCalledTimes(1);
    expect(h.contributors).not.toHaveBeenCalled();

    expect(await issuerProviderOf(h, "payload-admin")).toBe("other-config");
    expect(await issuerProviderOf(h, "payload-admin")).toBe("other-config");
    expect(h.contributors).toHaveBeenCalledTimes(1);

    expect(await issuerProviderOf(h, "listed-admin")).toBe("example-config");
    expect(await issuerProviderOf(h, "manual-sourced")).toBe("other-config");
    expect(await issuerProviderOf(h, "foreign-sourced")).toBe("other-config");
    expect(h.manualIni.read).toHaveBeenCalledTimes(1);
    expect(h.contributors).toHaveBeenCalledTimes(1);

    expect((await h.activate(ACTIVE)).ok).toBe(true);
    expect(await issuerProviderOf(h, "other-admin")).toBe("other-config");
    expect(h.manualIni.read).toHaveBeenCalledTimes(2);
  });

  it("joins concurrent presses into one sign-in on the chosen Provider", async () => {
    const h = await harness();

    const first = press(h, "other-admin");
    const second = press(h, "other-admin");

    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    await vi.waitFor(() => expect(h.windowCreate).toHaveBeenCalledTimes(1));
    expect(h.history.signedInBefore.mock.calls).toEqual([["other-config"]]);
  });
});
