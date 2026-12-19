import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
import { providerCopy } from "../src/application/provider-ui";
import { parseIni } from "../src/domain/ini";
import {
  defaultProviderIntegrationSettings,
  type ProviderEntry,
} from "../src/domain/provider-integration";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const PORTAL = "https://ssoins-example000000000.portal.us-east-1.app.aws";
const AWSAPPS = "https://example.awsapps.com/start";
const OTHER = "https://sso.example.com/start";

const CONFIGURATION = [
  "[sso-session portal]",
  `sso_start_url = ${PORTAL}`,
  "sso_region = us-east-1",
  "",
  "[sso-session classic]",
  `sso_start_url = ${AWSAPPS}`,
  "sso_region = us-east-1",
  "",
  "[sso-session other]",
  `sso_start_url = ${OTHER}`,
  "sso_region = us-east-1",
  "",
  "[profile portal-reader]",
  "sso_session = portal",
  "sso_account_id = 210987654321",
  "sso_role_name = ExampleRole",
  "",
  "[profile classic-reader]",
  "sso_session = classic",
  "sso_account_id = 210987654321",
  "sso_role_name = ExampleRole",
  "",
  "[profile other-reader]",
  "sso_session = other",
  "sso_account_id = 210987654321",
  "sso_role_name = ExampleRole",
].join("\n");

const asFake = (element: unknown): FakeElement => element as FakeElement;

const findById = (element: FakeElement, id: string): FakeElement | null => {
  if (element.id === id) {
    return element;
  }
  for (const child of element.children) {
    const hit = findById(child, id);
    if (hit) {
      return hit;
    }
  }
  return null;
};

const byId = (element: FakeElement, id: string): FakeElement => {
  const found = findById(element, id);
  if (!found) {
    throw new Error(`missing element #${id}`);
  }
  return found;
};

const textOf = (node: FakeElement): string =>
  [node.textContent ?? "", ...node.children.map(textOf)].join("\n");

const settled = async (): Promise<void> => {
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
};

const entryOn = (
  startUrl: string,
  method?: "portal-session",
): ProviderEntry => ({
  id: "s3-entry000",
  name: "Production",
  kind: "s3",
  enabled: true,
  sources: ["identity-center"],
  region: "",
  bucket: "",
  key: "",
  awsDeployment: {
    kind: "identity-center",
    startUrl,
    oidcRegion: "us-east-1",
    ...(method ? { method } : {}),
  },
  fetchIdentity: null,
  derivedFrom: null,
});

interface Harness {
  list: ReturnType<typeof createProviderListSection>;
  element: FakeElement;
  saved: ProviderEntry[][];
}

const harness = (providers: ProviderEntry[] = []): Harness => {
  const saved: ProviderEntry[][] = [];
  const list = createProviderListSection({
    locale: "en",
    permissions: { contains: async () => true, request: async () => true },
    onSave: async (next) => {
      saved.push(next);
      return { ...defaultProviderIntegrationSettings(), providers: next };
    },
  });
  const element = asFake(list.element);
  list.setSettings({
    ...defaultProviderIntegrationSettings(),
    providers,
  });
  return { list, element, saved };
};

const openAdd = (): Harness => {
  const ui = harness();
  ui.list.setManualConfiguration(parseIni(CONFIGURATION, "tolerant"));
  byId(ui.element, "provider-add").dispatch("click");
  return ui;
};

const openExisting = (entry: ProviderEntry): Harness => {
  const ui = harness([entry]);
  const details = findByClass(ui.element, "provider-row-details")[0];
  if (!details) {
    throw new Error("the row has no details control");
  }
  details.dispatch("click");
  byId(ui.element, "provider-details-edit").dispatch("click");
  return ui;
};

const findByClass = (element: FakeElement, name: string): FakeElement[] => {
  const found: FakeElement[] = [];
  for (const child of element.children) {
    if (child.className.split(/\s+/).includes(name)) {
      found.push(child);
    }
    found.push(...findByClass(child, name));
  }
  return found;
};

const pickSession = (element: FakeElement, sessionName: string): void => {
  const session = byId(element, "provider-editor-ic-session");
  session.value = sessionName;
  session.dispatch("change");
};

const methodSelect = (element: FakeElement): FakeElement =>
  byId(element, "provider-editor-ic-method");

const portalOption = (element: FakeElement): FakeElement =>
  methodSelect(element).children[0] as FakeElement;

const note = (element: FakeElement): FakeElement =>
  byId(element, "provider-editor-ic-method-note");

const save = async (element: FakeElement): Promise<void> => {
  byId(element, "provider-editor-save").dispatch("click");
  await settled();
};

const savedDeployment = (ui: Harness) => {
  const providers = ui.saved.at(-1);
  if (!providers || providers.length === 0) {
    throw new Error("nothing was saved");
  }
  const entry = providers[0];
  if (entry.kind !== "s3") {
    throw new Error("the saved entry is not an S3 entry");
  }
  return entry.awsDeployment;
};

describe("the connection method follows the start URL it can be used with", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("offers the portal session by default on a portal start URL, with no guidance", () => {
    const ui = openAdd();

    expect(methodSelect(ui.element).value).toBe("portal-session");
    expect(portalOption(ui.element).disabled).toBe(false);
    expect(note(ui.element).hidden).toBe(true);
    expect(note(ui.element).textContent).toBe("");
  });

  it("picks OIDC and points at app.aws when the session is on an awsapps.com start URL", () => {
    const ui = openAdd();

    pickSession(ui.element, "classic");

    expect(methodSelect(ui.element).value).toBe("oidc");
    expect(portalOption(ui.element).disabled).toBe(true);
    expect(note(ui.element).hidden).toBe(false);
    expect(note(ui.element).textContent).toBe(
      providerCopy("en").identityCenterPortalNeedsAppAws,
    );
  });

  it("picks OIDC and says the portal is unavailable for any other start URL", () => {
    const ui = openAdd();

    pickSession(ui.element, "other");

    expect(methodSelect(ui.element).value).toBe("oidc");
    expect(portalOption(ui.element).disabled).toBe(true);
    expect(note(ui.element).hidden).toBe(false);
    expect(note(ui.element).textContent).toBe(
      providerCopy("en").identityCenterPortalUnavailable,
    );
  });

  it("moves the choice off the portal when the session changes to an awsapps.com one", () => {
    const ui = openAdd();
    expect(methodSelect(ui.element).value).toBe("portal-session");

    pickSession(ui.element, "classic");

    expect(methodSelect(ui.element).value).toBe("oidc");
    expect(portalOption(ui.element).disabled).toBe(true);
  });

  it("shows no guidance and leaves the choice alone on an existing OIDC entry on a portal start URL", () => {
    const ui = openExisting(entryOn(PORTAL));

    expect(methodSelect(ui.element).value).toBe("oidc");
    expect(portalOption(ui.element).disabled).toBe(false);
    expect(note(ui.element).hidden).toBe(true);
  });

  it("shows the portal choice on an existing entry that names it", () => {
    const ui = openExisting(entryOn(PORTAL, "portal-session"));

    expect(methodSelect(ui.element).value).toBe("portal-session");
    expect(portalOption(ui.element).disabled).toBe(false);
    expect(note(ui.element).hidden).toBe(true);
  });
});

describe("the saved deployment carries the method the select showed", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("saves a portal start URL with the portal method by default", async () => {
    const ui = openAdd();

    await save(ui.element);

    expect(savedDeployment(ui)).toEqual({
      kind: "identity-center",
      startUrl: PORTAL,
      oidcRegion: "us-east-1",
      method: "portal-session",
    });
  });

  it("saves a portal start URL without a method key when OIDC is chosen", async () => {
    const ui = openAdd();
    methodSelect(ui.element).value = "oidc";

    await save(ui.element);

    expect(savedDeployment(ui)).toEqual({
      kind: "identity-center",
      startUrl: PORTAL,
      oidcRegion: "us-east-1",
    });
    expect(savedDeployment(ui)).not.toHaveProperty("method");
  });

  it("saves an awsapps.com session as OIDC after the portal was chosen before the session changed", async () => {
    const ui = openAdd();
    pickSession(ui.element, "classic");

    await save(ui.element);

    expect(savedDeployment(ui)).not.toHaveProperty("method");
  });

  it("saves an awsapps.com session without a method key even when the select is forced to portal", async () => {
    const ui = openAdd();
    pickSession(ui.element, "classic");
    methodSelect(ui.element).value = "portal-session";

    await save(ui.element);

    expect(savedDeployment(ui)).not.toHaveProperty("method");
  });

  it("leaves an awsapps.com start URL exactly as the session has it", async () => {
    const ui = openAdd();
    pickSession(ui.element, "classic");

    await save(ui.element);

    expect(savedDeployment(ui).startUrl).toBe(AWSAPPS);
    expect(byId(ui.element, "provider-editor-ic-summary").textContent).toBe(
      providerCopy("en").identityCenterSessionSummary(AWSAPPS, "us-east-1"),
    );
  });

  it("keeps an existing OIDC entry on a portal start URL without a method when saved untouched", async () => {
    const ui = openExisting(entryOn(PORTAL));

    await save(ui.element);

    expect(savedDeployment(ui)).not.toHaveProperty("method");
  });

  it("switches an existing OIDC entry on a portal start URL to the portal method", async () => {
    const ui = openExisting(entryOn(PORTAL));
    methodSelect(ui.element).value = "portal-session";

    await save(ui.element);

    expect(savedDeployment(ui)).toEqual({
      kind: "identity-center",
      startUrl: PORTAL,
      oidcRegion: "us-east-1",
      method: "portal-session",
    });
  });

  it("switches an existing portal entry back to OIDC without a method key", async () => {
    const ui = openExisting(entryOn(PORTAL, "portal-session"));
    methodSelect(ui.element).value = "oidc";

    await save(ui.element);

    expect(savedDeployment(ui)).not.toHaveProperty("method");
  });
});

describe("the guidance for an awsapps.com or unknown start URL", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("builds the note from text, with no markup", () => {
    const ui = openAdd();
    pickSession(ui.element, "classic");

    expect(note(ui.element).children).toHaveLength(0);
    expect(note(ui.element).textContent).toBe(
      providerCopy("en").identityCenterPortalNeedsAppAws,
    );
  });

  it("shows the copy in the locale the list is switched to", () => {
    const ui = openAdd();
    pickSession(ui.element, "classic");

    ui.list.setLocale("ja");

    expect(note(ui.element).textContent).toBe(
      providerCopy("ja").identityCenterPortalNeedsAppAws,
    );
    expect(portalOption(ui.element).textContent).toBe(
      providerCopy("ja").identityCenterMethodPortal,
    );
    expect(methodSelect(ui.element).children[1]?.textContent).toBe(
      providerCopy("ja").identityCenterMethodOidc,
    );
  });

  it("names the method of an existing entry in the details summary", () => {
    const ui = openExisting(entryOn(PORTAL, "portal-session"));

    expect(textOf(byId(ui.element, "provider-details-summary"))).toContain(
      providerCopy("en").identityCenterMethodPortal,
    );
  });
});
