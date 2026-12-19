import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
import { providerCopy } from "../src/application/provider-ui";
import { parseIni } from "../src/domain/ini";
import {
  appendPortalSession,
  unknownPortalStartUrls,
} from "../src/domain/portal-tab-session";
import {
  defaultProviderIntegrationSettings,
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
  it("offers a portal start URL nothing knows yet, once", () => {
    expect(
      unknownPortalStartUrls(
        [`${PORTAL}/start/#/?tab=accounts`, `${PORTAL}/`],
        [],
        read(CONFIG),
      ),
    ).toEqual([PORTAL]);
  });

  it("skips a start URL an sso-session or a provider already has", () => {
    expect(
      unknownPortalStartUrls([`${OTHER_PORTAL}/start`], [], read(CONFIG)),
    ).toEqual([]);
    expect(unknownPortalStartUrls([PORTAL], [PROVIDER], null)).toEqual([]);
  });

  it("does not offer an awsapps.com start URL or another page", () => {
    expect(
      unknownPortalStartUrls(
        [
          "https://example.awsapps.com/start/#/",
          "https://console.aws.amazon.com/",
          "chrome://extensions/",
        ],
        [],
        null,
      ),
    ).toEqual([]);
  });
});

describe("adding the open portal", () => {
  it("appends an sso-session with only the start URL", () => {
    expect(appendPortalSession(CONFIG, "team", PORTAL)).toBe(
      `${CONFIG}\n\n[sso-session team]\nsso_start_url = ${PORTAL}\n`,
    );
  });

  it("writes the session, then opens the add dialog with it chosen", async () => {
    const writes: string[] = [];
    const list = createProviderListSection({
      locale: "en",
      onSave: async (providers) => ({
        ...defaultProviderIntegrationSettings(),
        providers,
      }),
      onListTabUrls: async () => [`${PORTAL}/start/#/`],
      onManualWriteBack: async (text) => {
        writes.push(text);
        list.setManualConfiguration(read(text), text);
        return true;
      },
    });
    list.setManualConfiguration(read(CONFIG), CONFIG);
    list.setSettings(defaultProviderIntegrationSettings());
    await settled();
    const element = asFake(list.element);

    const notices = byId(element, "provider-portal-tabs");
    expect(notices.hidden).toBe(false);
    expect(all(notices).map((node) => node.textContent)).toContain(
      copy.portalTabNotice(PORTAL),
    );
    all(notices)
      .find((node) => node.className === "provider-portal-add")
      ?.dispatch("click");
    expect(byId(element, "provider-portal-dialog").open).toBe(true);

    byId(element, "provider-portal-name").value = "known";
    byId(element, "provider-portal-confirm").dispatch("click");
    await settled();
    expect(writes).toEqual([]);
    expect(byId(element, "provider-portal-name-error").textContent).toBe(
      copy.iniSessionNameTaken("known"),
    );

    byId(element, "provider-portal-name").value = "team";
    byId(element, "provider-portal-confirm").dispatch("click");
    await settled();

    expect(writes).toEqual([appendPortalSession(CONFIG, "team", PORTAL)]);
    expect(byId(element, "provider-portal-dialog").open).toBe(false);
    expect(byId(element, "provider-details-dialog").open).toBe(true);
    expect(byId(element, "provider-editor-ic-session").value).toBe("team");
    expect(byId(element, "provider-editor-ic-method").value).toBe(
      "portal-session",
    );
    expect(byId(element, "provider-editor-save").textContent).toBe(
      copy.saveAndConnect,
    );
    expect(notices.hidden).toBe(true);
  });
});
