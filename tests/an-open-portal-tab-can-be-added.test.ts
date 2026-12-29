import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
import { providerCopy } from "../src/application/provider-ui";
import { offeredPortalOf } from "../src/application/portal-offer";
import { parseIni } from "../src/domain/ini";
import {
  ChromeStorageDismissedPortalRepository,
  MAX_DISMISSED_PORTALS,
} from "../src/infrastructure/dismissed-portal-repository";
import {
  offeredPortals,
  portalOfferLink,
  portalSessionName,
  requestedPortalOf,
} from "../src/domain/portal-tab-session";
import {
  defaultProviderIntegrationSettings,
  MAX_PROVIDER_ENTRIES,
  type ProviderEntry,
} from "../src/domain/provider-integration";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const copy = providerCopy("en");

const PORTAL = "https://ssoins-example000000000.portal.us-east-1.app.aws";
const OTHER_PORTAL = "https://ssoins-example111111111.portal.eu-west-1.app.aws";

const CONFIG = [
  "[profile default]",
  "region = us-east-1",
  "",
  "[sso-session known]",
  `sso_start_url = ${OTHER_PORTAL}`,
].join("\n");

const read = (raw: string) =>
  parseIni(raw, "tolerant", { allowNoProfiles: true });

const PROVIDER: ProviderEntry = {
  id: "s3-other00000",
  name: "other",
  kind: "s3",
  enabled: true,
  sources: ["identity-center"],
  region: "",
  bucket: "",
  key: "",
  awsDeployment: {
    kind: "identity-center",
    startUrl: `${PORTAL}/`,
    oidcRegion: "us-east-1",
  },
  fetchIdentity: null,
  derivedFrom: null,
};

const asFake = (element: unknown): FakeElement => element as FakeElement;

const all = (node: FakeElement): FakeElement[] => [
  node,
  ...node.children.flatMap(all),
];

const byId = (element: FakeElement, id: string): FakeElement => {
  const found = all(element).find((node) => node.id === id);
  if (!found) throw new Error(`missing element #${id}`);
  return found;
};

const settled = async (): Promise<void> => {
  for (let i = 0; i < 3; i++)
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
};

beforeEach(() => {
  installFakeDocument();
});

afterEach(() => {
  removeFakeDocument();
});

describe("finding an IAM Identity Center portal open in a tab", () => {
  it("offers a portal no sso-session names, once, with no session", () => {
    expect(
      offeredPortals(
        [`${PORTAL}/start/#/?tab=accounts`, `${PORTAL}/`],
        [],
        read(CONFIG),
        [],
      ),
    ).toEqual([{ startUrl: PORTAL, sessionName: null }]);
  });

  it("offers a portal whose sso-session has no provider, with that session", () => {
    expect(
      offeredPortals([`${OTHER_PORTAL}/start`], [], read(CONFIG), []),
    ).toEqual([{ startUrl: OTHER_PORTAL, sessionName: "known" }]);
  });

  it("leaves a session waiting to be imported to the import confirmation", () => {
    const pending = `${CONFIG}\nsws_sources = identity-center\n`;
    expect(
      offeredPortals([`${OTHER_PORTAL}/start`], [], read(pending), []),
    ).toEqual([]);
  });

  it("skips a portal a provider already has", () => {
    expect(offeredPortals([PORTAL], [PROVIDER], null, [])).toEqual([]);
  });

  it("skips a dismissed portal", () => {
    expect(
      offeredPortals([`${OTHER_PORTAL}/start`], [], read(CONFIG), [
        OTHER_PORTAL,
      ]),
    ).toEqual([]);
  });

  it("does not offer an awsapps.com start URL or another page", () => {
    expect(
      offeredPortals(
        [
          "https://example.awsapps.com/start/#/",
          "https://console.aws.amazon.com/",
          "chrome://extensions/",
        ],
        [],
        null,
        [],
      ),
    ).toEqual([]);
  });
});

describe("not adding the open portal", () => {
  it("is remembered on this device, newest first and capped", async () => {
    const stored: Record<string, unknown> = {};
    const store = new ChromeStorageDismissedPortalRepository({
      get: async (key) => ({ [key]: stored[key] }),
      set: async (items) => {
        Object.assign(stored, items);
      },
      remove: async () => undefined,
    });
    for (let i = 0; i < MAX_DISMISSED_PORTALS + 5; i++)
      await store.add(
        `https://ssoins-example${String(i).padStart(9, "0")}.portal.us-east-1.app.aws/start/#/`,
      );
    await store.add(`${PORTAL}/start`);
    const dismissed = await store.read();
    expect(dismissed).toHaveLength(MAX_DISMISSED_PORTALS);
    expect(dismissed[0]).toBe(PORTAL);
  });

  it("stops offering it to the badge and the popup", async () => {
    const reads = (dismissed: readonly string[]) => ({
      detecting: async () => true,
      providers: async () => [],
      manualIni: async () => CONFIG,
      dismissed: async () => dismissed,
    });
    expect(await offeredPortalOf(`${PORTAL}/start/#/`, reads([]))).toEqual({
      startUrl: PORTAL,
      sessionName: null,
    });
    expect(await offeredPortalOf(`${PORTAL}/start/#/`, reads([PORTAL]))).toBe(
      null,
    );
  });

  it("offers nothing to the badge and the popup while detection is off", async () => {
    expect(
      await offeredPortalOf(`${PORTAL}/start/#/`, {
        detecting: async () => false,
        providers: async () => [],
        manualIni: async () => CONFIG,
        dismissed: async () => [],
      }),
    ).toBe(null);
  });

  it("hides the notice and remembers the portal from the options page", async () => {
    const added: string[] = [];
    const list = createProviderListSection({
      locale: "en",
      onSave: async (providers) => ({
        ...defaultProviderIntegrationSettings(),
        providers,
      }),
      onListTabUrls: async () => [`${PORTAL}/start/#/`],
      onManualWriteBack: async () => true,
      portalDismissals: {
        read: async () => added,
        add: async (startUrl) => {
          added.push(startUrl);
        },
      },
    });
    list.setManualConfiguration(read(CONFIG), CONFIG);
    list.setSettings(defaultProviderIntegrationSettings());
    await settled();
    const notices = byId(asFake(list.element), "provider-portal-tabs");
    expect(notices.hidden).toBe(false);

    all(notices)
      .find((node) => node.className === "provider-portal-dismiss")
      ?.dispatch("click");
    await settled();
    expect(notices.hidden).toBe(true);
    expect(added).toEqual([PORTAL]);

    await list.refreshPortalTabs();
    expect(notices.hidden).toBe(true);
  });
});

describe("turning portal detection off", () => {
  const section = (
    onDetectOpenPortalsChange?: (detect: boolean) => void,
    detectOpenPortals?: boolean,
  ) => {
    const list = createProviderListSection({
      locale: "en",
      onSave: async (providers) => ({
        ...defaultProviderIntegrationSettings(),
        providers,
      }),
      onListTabUrls: async () => [`${PORTAL}/start/#/`],
      onManualWriteBack: async () => true,
      detectOpenPortals,
      onDetectOpenPortalsChange,
    });
    list.setManualConfiguration(read(CONFIG), CONFIG);
    list.setSettings(defaultProviderIntegrationSettings());
    return list;
  };

  it("shows no notice while the setting is off", async () => {
    const list = section(undefined, false);
    await settled();
    const notices = byId(asFake(list.element), "provider-portal-tabs");
    expect(notices.hidden).toBe(true);

    list.setDetectOpenPortals(true);
    await settled();
    expect(notices.hidden).toBe(false);

    list.setDetectOpenPortals(false);
    expect(notices.hidden).toBe(true);
  });

  it("turns the setting off from the notice", async () => {
    const changes: boolean[] = [];
    const list = section((detect) => changes.push(detect));
    await settled();
    const element = asFake(list.element);
    const notices = byId(element, "provider-portal-tabs");
    const settings = asFake(list.settingsElement);
    expect(byId(settings, "options-detect-open-portals").checked).toBe(true);

    all(notices)
      .find((node) => node.className === "provider-portal-stop")
      ?.dispatch("click");
    expect(changes).toEqual([false]);
    expect(notices.hidden).toBe(true);
    expect(byId(settings, "options-detect-open-portals").checked).toBe(false);

    await list.refreshPortalTabs();
    expect(notices.hidden).toBe(true);
  });
});

describe("adding the open portal", () => {
  const section = (
    granted = true,
    config: string | null = CONFIG,
    providers: ProviderEntry[] = [],
  ) => {
    const writes: string[] = [];
    const saves: ProviderEntry[][] = [];
    const connects: string[] = [];
    const list = createProviderListSection({
      locale: "en",
      onSave: async (providers) => {
        saves.push(providers);
        return { ...defaultProviderIntegrationSettings(), providers };
      },
      onListTabUrls: async () => [`${PORTAL}/start/#/`],
      onManualWriteBack: async (text) => {
        writes.push(text);
        list.setManualConfiguration(read(text), text);
        return true;
      },
      onConnectGranted: async (id) => {
        connects.push(id);
        return { ok: true, text: "", alert: false };
      },
      permissions: {
        contains: async () => false,
        request: async () => granted,
      },
    });
    list.setManualConfiguration(
      config === null || config.trim() === "" ? null : read(config),
      config,
    );
    list.setSettings({ ...defaultProviderIntegrationSettings(), providers });
    return { list, element: asFake(list.element), writes, saves, connects };
  };

  it("names the session after the portal and steps around taken names", () => {
    expect(portalSessionName(PORTAL, [], read(CONFIG))).toBe(
      "ssoins-example000000000",
    );
    expect(
      portalSessionName(
        PORTAL,
        [{ ...PROVIDER, name: "ssoins-example000000000" }],
        read("[sso-session ssoins-example000000000-2]\n"),
      ),
    ).toBe("ssoins-example000000000-3");
  });

  it("adds, writes the session and connects in one press, with no dialog", async () => {
    const { element, writes, saves, connects } = section();
    await settled();
    const notices = byId(element, "provider-portal-tabs");
    all(notices)
      .find((node) => node.className === "provider-portal-add")
      ?.dispatch("click");
    await settled();

    expect(byId(element, "provider-portal-dialog").open).toBe(false);
    expect(byId(element, "provider-details-dialog").open).toBe(false);
    expect(saves).toHaveLength(1);
    const [added] = saves[0];
    expect(added).toMatchObject({
      name: "ssoins-example000000000",
      sources: ["identity-center"],
      derivedFrom: "ssoins-example000000000",
      awsDeployment: { startUrl: PORTAL, method: "portal-session" },
    });
    expect(writes).toHaveLength(1);
    expect(writes[0].startsWith(CONFIG)).toBe(true);
    expect(writes[0]).toContain("[sso-session ssoins-example000000000]");
    expect(connects).toEqual([added.id]);
    expect(notices.hidden).toBe(true);
  });

  const pressAdd = async (element: FakeElement): Promise<void> => {
    await settled();
    all(byId(element, "provider-portal-tabs"))
      .find((node) => node.className === "provider-portal-add")
      ?.dispatch("click");
    await settled();
  };

  it.each([null, "", "\n"])(
    "writes the session for a new user whose config file is %j",
    async (config) => {
      const { element, writes, saves, connects } = section(true, config);
      await pressAdd(element);
      expect(saves[0][0]).toMatchObject({
        name: "ssoins-example000000000",
        derivedFrom: "ssoins-example000000000",
      });
      expect(writes).toHaveLength(1);
      expect(read(writes[0]).sections).toMatchObject([
        {
          type: "sso-session",
          name: "ssoins-example000000000",
          values: { sso_start_url: PORTAL },
        },
      ]);
      expect(connects).toEqual([saves[0][0].id]);
    },
  );

  it("adds nothing while the config file cannot be read", async () => {
    const { list, element, writes, saves } = section();
    list.setManualConfiguration(null, "[broken");
    await pressAdd(element);
    expect([saves, writes]).toEqual([[], []]);
    expect(all(element).map((node) => node.textContent)).toContain(
      copy.iniWriteBackRefused("ssoins-example000000000"),
    );
  });

  it("adds nothing while the stored config file could not be loaded", async () => {
    const { list, element, writes, saves } = section();
    list.setManualConfiguration(null, null, true);
    await pressAdd(element);
    expect([saves, writes]).toEqual([[], []]);
    expect(all(element).map((node) => node.textContent)).toContain(
      copy.iniWriteBackRefused("ssoins-example000000000"),
    );
  });

  it("says the list is full instead of asking for a permission", async () => {
    const full = Array.from({ length: MAX_PROVIDER_ENTRIES }, (_, n) => ({
      ...PROVIDER,
      id: `s3-full${String(n).padStart(4, "0")}`,
      name: `full-${n}`,
      awsDeployment: {
        kind: "identity-center" as const,
        startUrl: `https://full-${n}.awsapps.com/start`,
        oidcRegion: "us-east-1",
      },
    }));
    const { element, saves } = section(true, CONFIG, full);
    await pressAdd(element);
    expect(saves).toEqual([]);
    expect(all(element).map((node) => node.textContent)).toContain(
      copy.providerListFull(MAX_PROVIDER_ENTRIES),
    );
  });

  it("saves nothing when the permission is refused, and keeps offering", async () => {
    const { element, writes, saves, connects } = section(false);
    await settled();
    const notices = byId(element, "provider-portal-tabs");
    all(notices)
      .find((node) => node.className === "provider-portal-add")
      ?.dispatch("click");
    await settled();
    expect([saves, writes, connects]).toEqual([[], [], []]);
    expect(notices.hidden).toBe(false);
  });

  it("only asks yes or no for a portal linked from the popup, and ignores an invalid link", async () => {
    const { list, element, saves, connects } = section();
    await settled();
    for (const hash of [
      "#providers?portal=https%3A%2F%2Fexample.com",
      `#providers?portal=${encodeURIComponent(`${OTHER_PORTAL}/start`)}`,
      "#providers?portal=%E0%A4%A",
    ])
      expect(requestedPortalOf(hash)).toBe(null);
    const dialog = byId(element, "provider-portal-dialog");
    await list.openRequestedPortal(`${OTHER_PORTAL}/start`);
    expect(dialog.open).toBe(false);

    const requested = requestedPortalOf(
      portalOfferLink(OTHER_PORTAL).slice("options.html".length),
    );
    expect(requested).toBe(OTHER_PORTAL);
    await list.openRequestedPortal(requested ?? "");
    expect(dialog.open).toBe(true);
    expect(byId(element, "provider-portal-message").textContent).toBe(
      copy.portalTabDialogMessage(OTHER_PORTAL),
    );
    byId(element, "provider-portal-cancel").dispatch("click");
    await settled();
    expect(dialog.open).toBe(false);
    expect(saves).toEqual([]);

    await list.openRequestedPortal(OTHER_PORTAL);
    byId(element, "provider-portal-confirm").dispatch("click");
    await settled();
    expect(byId(element, "provider-details-dialog").open).toBe(false);
    expect(saves[0][0]).toMatchObject({ name: "known", derivedFrom: "known" });
    expect(connects).toEqual([saves[0][0].id]);
  });
});
