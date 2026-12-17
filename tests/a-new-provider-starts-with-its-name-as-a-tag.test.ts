import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { ConnectAttempt } from "../src/application/pending-provider-connect";
import type { HostPermissionLedger } from "../src/application/host-permission-ledger";
import type { OptionalHostPermissionGateway } from "../src/application/s3-host-permission";
import {
  createProviderListSection,
  type ProviderListSection,
} from "../src/application/provider-list-section";
import { providerCopy } from "../src/application/provider-ui";
import { parseIni } from "../src/domain/ini";
import { identityCenterConnectionsOfIni } from "../src/domain/identity-center-from-config";
import {
  defaultProviderIntegrationSettings,
  providerEntryTags,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const copy = providerCopy("en");

type S3ProviderEntry = Extract<ProviderEntry, { kind: "s3" }>;

const asFake = (element: unknown): FakeElement => element as FakeElement;

const walk = (
  node: FakeElement,
  match: (element: FakeElement) => boolean,
): FakeElement[] => {
  const hits = match(node) ? [node] : [];
  for (const child of node.children) hits.push(...walk(child, match));
  return hits;
};

const byId = (element: FakeElement, id: string): FakeElement => {
  const [found] = walk(element, (node) => node.id === id);
  if (!found) throw new Error(`missing element #${id}`);
  return found;
};

const withClass = (element: FakeElement, className: string): FakeElement[] =>
  walk(element, (node) => node.className.split(/\s+/).includes(className));

const pendingRows = (element: FakeElement): FakeElement[] =>
  walk(element, (node) => node.dataset.pendingSession !== undefined);

const rowOf = (element: FakeElement, providerId: string): FakeElement => {
  const [row] = walk(
    element,
    (node) =>
      node.className.split(/\s+/).includes("provider-card") &&
      node.dataset.providerId === providerId,
  );
  if (!row) throw new Error(`missing row ${providerId}`);
  return row;
};

const rowDetails = (element: FakeElement, providerId: string): FakeElement => {
  const [details] = withClass(
    rowOf(element, providerId),
    "provider-row-details",
  );
  if (!details) throw new Error("the row has no details control");
  return details;
};

const textOf = (element: FakeElement): string =>
  walk(element, () => true)
    .map((node) => node.textContent)
    .join("\n");

const settled = async (): Promise<void> => {
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
};

const emptySettings = (): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers: [],
});

const ledger: HostPermissionLedger = {
  granted: async () => [],
  remove: async () => true,
  optionalPatterns: () => [],
  watch: () => undefined,
};

const PLAIN = [
  "[sso-session plain]",
  "sso_start_url = https://example.awsapps.com/start",
  "sso_region = us-east-1",
  "",
  "[profile plain]",
  "sso_session = plain",
  "sso_account_id = 210987654321",
  "sso_role_name = ReadOnly",
].join("\n");

const corpText = (tagsLine: string | null): string =>
  [
    "[sso-session corp]",
    "sso_start_url = https://example.awsapps.com/start",
    "sso_region = us-east-1",
    "sws_s3_url = s3://example-config-bucket/users/{sso_user_name}/roles.ini",
    "sws_s3_region = us-east-1",
    "sws_s3_profile = prod",
    ...(tagsLine === null ? [] : [tagsLine]),
    "",
    "[profile prod]",
    "sso_session = corp",
    "sso_account_id = 210987654321",
    "sso_role_name = Admin",
    "",
  ].join("\n");

const CORP = corpText(null);

const LAB: S3ProviderEntry = {
  id: "s3-lab0000000",
  name: "Lab One",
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
  tags: [],
};

const PENDING_CORP = corpText(null);

interface EditorHarness {
  element: FakeElement;
  list: ProviderListSection;
  saved: ProviderEntry[][];
  writes: string[];
}

const editorHarness = (
  providers: ProviderEntry[],
  configuration: string,
): EditorHarness => {
  const saved: ProviderEntry[][] = [];
  const writes: string[] = [];
  const list = createProviderListSection({
    locale: "en",
    hostPermissions: ledger,
    onSave: async (next) => {
      saved.push(next);
      return { ...defaultProviderIntegrationSettings(), providers: next };
    },
    onManualWriteBack: async (text) => {
      writes.push(text);
      list.setManualConfiguration(parseIni(text, "tolerant"), text);
      return true;
    },
  });
  const element = asFake(list.element);
  list.setManualConfiguration(
    parseIni(configuration, "tolerant"),
    configuration,
  );
  list.setSettings({ ...defaultProviderIntegrationSettings(), providers });
  return { element, list, saved, writes };
};

const openAdd = (configuration: string): EditorHarness => {
  const ui = editorHarness([], configuration);
  byId(ui.element, "provider-add").dispatch("click");
  return ui;
};

const openExisting = (
  entry: ProviderEntry,
  configuration: string,
): EditorHarness => {
  const ui = editorHarness([entry], configuration);
  rowDetails(ui.element, entry.id).dispatch("click");
  byId(ui.element, "provider-details-edit").dispatch("click");
  return ui;
};

const typeField = (element: FakeElement, name: string, value: string): void => {
  const input = byId(element, `provider-editor-${name}`);
  input.value = value;
  input.dispatch("input");
};

const tagsValue = (element: FakeElement): string =>
  byId(element, "provider-editor-tags").value;

const save = async (element: FakeElement): Promise<void> => {
  byId(element, "provider-editor-save").dispatch("click");
  await settled();
  await settled();
};

interface ConnectHarness {
  element: FakeElement;
  saves: ProviderEntry[][];
  writes: string[];
}

interface ConnectOptions {
  attempt?: ConnectAttempt;
  text?: string | null;
  writeBack?: ((text: string) => Promise<boolean>) | null;
}

const connectHarness = (
  configuration: string,
  options: ConnectOptions = {},
): ConnectHarness => {
  const attempt: ConnectAttempt = options.attempt ?? {
    ok: true,
    text: "",
    alert: false,
  };
  const saves: ProviderEntry[][] = [];
  const writes: string[] = [];
  const permissions: OptionalHostPermissionGateway = {
    contains: async () => true,
    request: async () => true,
  };
  const recorder = async (text: string): Promise<boolean> => {
    writes.push(text);
    return true;
  };
  const writeBack =
    options.writeBack === undefined ? recorder : options.writeBack;
  const list = createProviderListSection({
    locale: "en",
    permissions,
    hostPermissions: ledger,
    onSave: async (providers) => {
      saves.push(providers);
      return { ...emptySettings(), providers };
    },
    onConnectGranted: async (): Promise<ConnectAttempt> => attempt,
    ...(writeBack === null ? {} : { onManualWriteBack: writeBack }),
  });
  const element = asFake(list.element);
  const text = options.text === undefined ? configuration : options.text;
  if (text === null) {
    list.setManualConfiguration(parseIni(configuration, "tolerant"));
  } else {
    list.setManualConfiguration(parseIni(configuration, "tolerant"), text);
  }
  list.setSettings(emptySettings());
  return { element, saves, writes };
};

const connectFirstPending = async (view: ConnectHarness): Promise<void> => {
  const [row] = pendingRows(view.element);
  if (!row) throw new Error("the pending row is missing");
  const [button] = withClass(row, "provider-row-connect");
  if (!button) throw new Error("the pending row has no Connect button");
  button.dispatch("click");
  await settled();
  await settled();
};

const savedCorp = (view: ConnectHarness): ProviderEntry | undefined =>
  view.saves[0]?.[0];

beforeEach(() => {
  installFakeDocument();
  (globalThis as { chrome?: unknown }).chrome = {
    permissions: {
      request: async () => true,
    },
  };
  globalThis.fetch = (async () =>
    new Response(null, { status: 403 })) as typeof fetch;
});

afterEach(() => {
  removeFakeDocument();
  delete (globalThis as { chrome?: unknown }).chrome;
});

describe("a new provider starts with its name as a tag", () => {
  describe("while the editor adds a provider", () => {
    it("fills the Tags field from the name as it is typed", () => {
      const ui = openAdd(PLAIN);

      typeField(ui.element, "name", "AWS Lab");
      expect(tagsValue(ui.element)).toBe("aws-lab");

      typeField(ui.element, "name", "AWS Lab 2");
      expect(tagsValue(ui.element)).toBe("aws-lab-2");
    });

    it("leaves the Tags field empty for a name with no usable characters", () => {
      const ui = openAdd(PLAIN);

      typeField(ui.element, "name", "日本語");
      expect(tagsValue(ui.element)).toBe("");

      typeField(ui.element, "name", "日本語 Ops");
      expect(tagsValue(ui.element)).toBe("ops");
    });

    it("fills the Tags field for a local service provider too", () => {
      const ui = openAdd(PLAIN);
      const kind = byId(ui.element, "provider-editor-kind");
      kind.value = "loopback";
      kind.dispatch("change");

      typeField(ui.element, "name", "Local Service");

      expect(tagsValue(ui.element)).toBe("local-service");
    });

    it("stops following the name once the user types in Tags", () => {
      const ui = openAdd(PLAIN);
      typeField(ui.element, "name", "AWS Lab");

      typeField(ui.element, "tags", "team");
      typeField(ui.element, "name", "Other");

      expect(tagsValue(ui.element)).toBe("team");
    });

    it("keeps the Tags field empty when the user cleared it", () => {
      const ui = openAdd(PLAIN);
      typeField(ui.element, "name", "AWS Lab");

      typeField(ui.element, "tags", "");
      typeField(ui.element, "name", "Other");

      expect(tagsValue(ui.element)).toBe("");
    });
  });

  describe("while editing an existing provider", () => {
    it("does not change empty tags when the name changes", () => {
      const ui = openExisting(LAB, CORP);

      typeField(ui.element, "name", "Lab Two");

      expect(tagsValue(ui.element)).toBe("");
    });

    it("does not change existing tags when the name changes", () => {
      const ui = openExisting({ ...LAB, tags: ["home"] }, CORP);

      typeField(ui.element, "name", "Lab Two");

      expect(tagsValue(ui.element)).toBe("home");
    });
  });

  describe("when a pending session is connected", () => {
    it("writes the default tag into the session section", async () => {
      const view = connectHarness(PENDING_CORP);

      await connectFirstPending(view);

      expect(view.saves).toHaveLength(1);
      expect(providerEntryTags(savedCorp(view)!)).toEqual(["corp"]);
      expect(view.writes).toHaveLength(1);
      expect(
        view.writes[0]!.split("\n").filter(
          (line) => line !== "sws_tags = corp",
        ),
      ).toEqual(PENDING_CORP.split("\n"));
      expect(view.writes[0]!.split("\n")).toContain("sws_tags = corp");
    });

    it("writes nothing when the section declares empty tags", async () => {
      const view = connectHarness(corpText("sws_tags ="));

      await connectFirstPending(view);

      expect(savedCorp(view)).not.toHaveProperty("tags");
      expect(view.writes).toEqual([]);
    });

    it("keeps the tags the section declares", async () => {
      const view = connectHarness(corpText("sws_tags = team"));

      await connectFirstPending(view);

      expect(providerEntryTags(savedCorp(view)!)).toEqual(["team"]);
      expect(view.writes).toEqual([]);
    });

    it("writes nothing when the sign-in is not completed", async () => {
      const view = connectHarness(PENDING_CORP, {
        attempt: { ok: false, text: copy.cancelled, alert: false },
      });

      await connectFirstPending(view);

      expect(view.saves[1]).toEqual([]);
      expect(view.writes).toEqual([]);
    });

    it("keeps the tag on the provider only when the configuration has no text", async () => {
      const view = connectHarness(PENDING_CORP, { text: null });

      await connectFirstPending(view);

      expect(providerEntryTags(savedCorp(view)!)).toEqual(["corp"]);
      expect(view.writes).toEqual([]);
    });

    it("keeps the tag on the provider only when no write-back handler is given", async () => {
      const view = connectHarness(PENDING_CORP, { writeBack: null });

      await connectFirstPending(view);

      expect(providerEntryTags(savedCorp(view)!)).toEqual(["corp"]);
      expect(view.writes).toEqual([]);
    });

    it("says the session was not written when the handler reports a failure", async () => {
      const attempts: string[] = [];
      const view = connectHarness(PENDING_CORP, {
        writeBack: async (text) => {
          attempts.push(text);
          return false;
        },
      });

      await connectFirstPending(view);

      expect(attempts).toHaveLength(1);
      expect(textOf(view.element)).toContain(copy.iniWriteBackFailed("corp"));
    });
  });

  describe("when a provider is added from a session section", () => {
    it("writes the tag into that section without adding a new one", async () => {
      const ui = openAdd(PLAIN);
      typeField(ui.element, "name", "Plain Lab");

      await save(ui.element);

      const saved = ui.saved
        .at(-1)
        ?.find((entry) => entry.name === "Plain Lab");
      expect(saved).toMatchObject({
        derivedFrom: "plain",
        tags: ["plain-lab"],
      });
      expect(ui.writes).toHaveLength(1);
      const text = ui.writes[0]!;
      expect(text.match(/\[sso-session/g)).toHaveLength(1);
      expect(text).toContain("[sso-session plain]");
      const connection = identityCenterConnectionsOfIni(
        parseIni(text, "tolerant"),
      ).find((item) => item.sessionName === "plain");
      expect(connection?.tags).toEqual({
        kind: "declared",
        tags: ["plain-lab"],
        invalid: [],
        overflow: false,
      });
    });
  });
});
