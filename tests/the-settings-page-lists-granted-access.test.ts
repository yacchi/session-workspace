import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createHostAccessSection,
  hostAccessCopy,
  hostAccessPurpose,
  type HostAccessSection,
} from "../src/application/host-access-section";
import type { HostPermissionLedger } from "../src/application/host-permission-ledger";
import { connectPermissionOrigins } from "../src/application/provider-connect-permissions";
import {
  defaultProviderIntegrationSettings,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";

const START_URL = "https://example.awsapps.com/start";
const PATTERNS = [
  "https://*.amazonaws.com/*",
  "http://127.0.0.1/*",
  "https://*.app.aws/*",
];
const CONSOLE_ORIGIN = "https://*.console.aws.amazon.com/*";
const UNUSED_ORIGIN = "https://unused-bucket.s3.eu-west-1.amazonaws.com/*";

type S3Entry = Extract<ProviderEntry, { kind: "s3" }>;

const s3Entry = (
  id: string,
  name: string,
  bucket: string,
  region: string,
): S3Entry => ({
  id,
  name,
  kind: "s3",
  sources: ["s3"],
  enabled: true,
  region,
  bucket,
  key: "workspace/config.json",
  awsDeployment: {
    kind: "identity-center",
    startUrl: START_URL,
    oidcRegion: region,
  },
  fetchIdentity: {
    kind: "assignment",
    accountId: "210987654321",
    roleName: "ExampleRole",
  },
  derivedFrom: null,
});

const alpha = s3Entry(
  "s3-alpha000",
  "Alpha",
  "sanitized-config-bucket",
  "ap-northeast-1",
);
const beta = s3Entry(
  "s3-beta0000",
  "Beta",
  "sanitized-other-bucket",
  "us-east-1",
);
const gamma = s3Entry("s3-gamma000", "Gamma", "unused-bucket", "eu-west-1");

const settingsOf = (
  ...providers: ProviderEntry[]
): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers,
});

const both = settingsOf(alpha, beta);
const alphaOnly = settingsOf(alpha);
const alphaOrigins = connectPermissionOrigins(both, alpha.id);
const betaOrigins = connectPermissionOrigins(both, beta.id);
const SHARED_ORIGIN = alphaOrigins.find((origin) =>
  betaOrigins.includes(origin),
);
const ALPHA_BUCKET_ORIGIN = alphaOrigins.find(
  (origin) => !betaOrigins.includes(origin),
);

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((next) => {
    resolve = next;
  });
  return { promise, resolve };
};

const makeLedger = () => {
  const ledger = {
    granted: vi.fn<() => Promise<string[]>>(),
    remove: vi.fn<(origin: string) => Promise<boolean>>(),
    optionalPatterns: vi.fn(() => [...PATTERNS]),
    watch: vi.fn<(listener: () => void) => void>(),
  };
  ledger.remove.mockResolvedValue(true);
  return ledger;
};

const mount = (
  ledger: ReturnType<typeof makeLedger>,
  locale: "en" | "ja" = "en",
): { section: HostAccessSection; root: FakeElement } => {
  const section = createHostAccessSection({
    locale,
    ledger: ledger as HostPermissionLedger,
  });
  return { section, root: section.element as unknown as FakeElement };
};

const nodesIn = (root: FakeElement): FakeElement[] =>
  root.children.flatMap((child) => [child, ...nodesIn(child)]);

const byId = (root: FakeElement, id: string): FakeElement => {
  const found = nodesIn(root).find((node) => node.id === id);
  if (!found) throw new Error(`missing #${id}`);
  return found;
};

const childTagged = (
  node: FakeElement,
  tagName: string,
): FakeElement | undefined =>
  node.children.find((child) => child.tagName === tagName);

const rowTexts = (list: FakeElement): string[] =>
  list.children.map((row) =>
    row.children.map((cell) => cell.textContent ?? "").join(""),
  );

const flush = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 0));

const cellIn = (row: FakeElement, className: string): FakeElement | undefined =>
  row.children.find((child) => child.className === className);

const originsIn = (list: FakeElement): string[] =>
  list.children.map((row) => {
    const host = cellIn(row, "host-access-host");
    return (host && childTagged(host, "code")?.textContent) ?? "";
  });

const usageIn = (row: FakeElement): string | undefined =>
  cellIn(row, "host-access-usage")?.textContent ?? undefined;

const removeButtonIn = (row: FakeElement): FakeElement | undefined => {
  const actions = cellIn(row, "host-access-actions");
  return actions ? childTagged(actions, "button") : undefined;
};

const purposeIn = (row: FakeElement): string | undefined =>
  cellIn(row, "host-access-purpose")?.textContent ?? undefined;

beforeEach(() => {
  installFakeDocument();
});

afterEach(() => {
  removeFakeDocument();
  vi.restoreAllMocks();
});

describe("the settings page lists granted access", () => {
  it("shows install-time hosts with their purpose and later hosts with their providers", async () => {
    const ledger = makeLedger();
    ledger.granted.mockResolvedValue([
      CONSOLE_ORIGIN,
      ALPHA_BUCKET_ORIGIN!,
      SHARED_ORIGIN!,
      UNUSED_ORIGIN,
    ]);
    const { section, root } = mount(ledger);
    section.setSettings(both);
    await flush();

    expect(originsIn(byId(root, "host-access-install"))).toEqual([
      CONSOLE_ORIGIN,
    ]);
    const install = byId(root, "host-access-install").children[0];
    expect(install.children.map((child) => child.tagName)).toEqual([
      "td",
      "td",
    ]);
    expect(purposeIn(install)).toBe(hostAccessCopy("en").purpose.console);

    const optional = byId(root, "host-access-optional").children;
    expect(optional).toHaveLength(3);
    expect(usageIn(optional[0])).toBe("Alpha");
    expect(usageIn(optional[1])).toBe("Alpha, Beta");
    expect(usageIn(optional[2])).toBe("Not used");
    expect(removeButtonIn(optional[0])).toBeUndefined();
    expect(removeButtonIn(optional[1])).toBeUndefined();

    const remove = removeButtonIn(optional[2]);
    expect(remove?.type).toBe("button");
    expect(remove?.textContent).toBe("Remove");
    expect(remove?.getAttribute("aria-label")).toBe(`Remove: ${UNUSED_ORIGIN}`);
  });

  it("names providers and the remove action in Japanese", async () => {
    const ledger = makeLedger();
    ledger.granted.mockResolvedValue([ALPHA_BUCKET_ORIGIN!, UNUSED_ORIGIN]);
    const { section, root } = mount(ledger, "ja");
    section.setSettings(alphaOnly);
    await flush();

    const optional = byId(root, "host-access-optional").children;
    expect(usageIn(optional[0])).toBe("Alpha");
    expect(usageIn(optional[1])).toBe("使われていない");
    expect(removeButtonIn(optional[1])?.textContent).toBe("取り消す");
  });

  it("shows optional hosts with no usage and no remove button before settings are known", async () => {
    const ledger = makeLedger();
    ledger.granted.mockResolvedValue([UNUSED_ORIGIN]);
    const { section, root } = mount(ledger);
    await section.refresh();

    const optional = byId(root, "host-access-optional").children;
    expect(originsIn(byId(root, "host-access-optional"))).toEqual([
      UNUSED_ORIGIN,
    ]);
    expect(usageIn(optional[0])).toBe("");
    expect(purposeIn(optional[0])).toBe(hostAccessCopy("en").purpose.s3Object);
    expect(removeButtonIn(optional[0])).toBeUndefined();
  });

  it("tells apart origins whose patterns look alike", () => {
    expect(hostAccessPurpose("https://sts.amazonaws.com/*")).toBe("stsGlobal");
    expect(
      hostAccessPurpose("https://sts.ap-northeast-1.amazonaws.com/*"),
    ).toBe("sts");
    expect(
      hostAccessPurpose("https://sanitized-config-bucket.s3.amazonaws.com/*"),
    ).toBe("s3RegionProbe");
    expect(
      hostAccessPurpose(
        "https://sanitized-config-bucket.s3.ap-northeast-1.amazonaws.com/*",
      ),
    ).toBe("s3Object");
    expect(
      hostAccessPurpose("https://sts.s3.ap-northeast-1.amazonaws.com/*"),
    ).toBe("s3Object");
    expect(hostAccessPurpose("https://sts.s3.amazonaws.com/*")).toBe(
      "s3RegionProbe",
    );
    expect(hostAccessPurpose("http://127.0.0.1:8080/*")).toBe("loopback");
    expect(hostAccessPurpose("https://example.com/*")).toBeNull();
  });

  it("gives every listed origin its purpose in the current locale, and none to unknown origins", async () => {
    const ledger = makeLedger();
    const unknown = "https://example.com/*";
    ledger.granted.mockResolvedValue([
      CONSOLE_ORIGIN,
      unknown,
      ALPHA_BUCKET_ORIGIN!,
      UNUSED_ORIGIN,
    ]);
    const { section, root } = mount(ledger, "en");
    section.setSettings(alphaOnly);
    await flush();

    const install = byId(root, "host-access-install").children;
    expect(purposeIn(install[0])).toBe(
      "Role switching in the Console, reading the session list, and features on Console tabs",
    );
    expect(purposeIn(install[1])).toBe("");
    const optional = byId(root, "host-access-optional").children;
    expect(purposeIn(optional[0])).toBe(
      "Fetching the configuration file from S3",
    );
    expect(purposeIn(optional[1])).toBe(
      "Fetching the configuration file from S3",
    );

    section.setLocale("ja");

    expect(purposeIn(byId(root, "host-access-install").children[0])).toBe(
      hostAccessCopy("ja").purpose.console,
    );
    expect(purposeIn(byId(root, "host-access-optional").children[1])).toBe(
      hostAccessCopy("ja").purpose.s3Object,
    );
  });

  it("shows None in both lists when nothing is granted", async () => {
    const ledger = makeLedger();
    ledger.granted.mockResolvedValue([]);
    const { section, root } = mount(ledger);
    await section.refresh();

    expect(rowTexts(byId(root, "host-access-install"))).toEqual(["None"]);
    expect(rowTexts(byId(root, "host-access-optional"))).toEqual(["None"]);
  });

  it("empties both lists and reports the failure when granted cannot be read, then recovers", async () => {
    const ledger = makeLedger();
    ledger.granted.mockRejectedValueOnce(new Error("unreadable"));
    const { section, root } = mount(ledger);
    await expect(section.refresh()).resolves.toBeUndefined();

    expect(byId(root, "host-access-install").children).toHaveLength(0);
    expect(byId(root, "host-access-optional").children).toHaveLength(0);
    expect(byId(root, "host-access-status").textContent).toBe(
      "Could not read the granted access.",
    );

    ledger.granted.mockResolvedValue([CONSOLE_ORIGIN]);
    await section.refresh();

    expect(byId(root, "host-access-status").textContent).toBe("");
    expect(originsIn(byId(root, "host-access-install"))).toEqual([
      CONSOLE_ORIGIN,
    ]);
  });

  it("lets only the most recently started refresh render", async () => {
    const ledger = makeLedger();
    const first = deferred<string[]>();
    ledger.granted
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce([CONSOLE_ORIGIN]);
    const { section, root } = mount(ledger);

    const older = section.refresh();
    const newer = section.refresh();
    await newer;
    first.resolve([UNUSED_ORIGIN]);
    await older;

    expect(originsIn(byId(root, "host-access-install"))).toEqual([
      CONSOLE_ORIGIN,
    ]);
    expect(rowTexts(byId(root, "host-access-optional"))).toEqual(["None"]);
  });

  it("re-renders every text on setLocale without reading the ledger again", async () => {
    const ledger = makeLedger();
    ledger.granted.mockResolvedValue([ALPHA_BUCKET_ORIGIN!, UNUSED_ORIGIN]);
    const { section, root } = mount(ledger);
    section.setSettings(alphaOnly);
    await flush();
    const reads = ledger.granted.mock.calls.length;

    section.setLocale("ja");

    expect(ledger.granted.mock.calls.length).toBe(reads);
    expect(byId(root, "host-access-title").textContent).toBe(
      hostAccessCopy("ja").title,
    );
    const headings = nodesIn(root).filter((node) => node.tagName === "h3");
    expect(headings.map((node) => node.textContent)).toEqual([
      "インストールのときに許可したもの",
      "後から許可したもの",
    ]);
    expect(
      nodesIn(root).find((node) => node.className === "options-intro")
        ?.textContent,
    ).toBe(hostAccessCopy("ja").intro);
    const optional = byId(root, "host-access-optional").children;
    expect(usageIn(optional[0])).toBe("Alpha");
    expect(usageIn(optional[1])).toBe("使われていない");
    const remove = removeButtonIn(optional[1]);
    expect(remove?.textContent).toBe("取り消す");
    expect(remove?.getAttribute("aria-label")).toBe(
      `取り消す: ${UNUSED_ORIGIN}`,
    );
  });

  it("registers exactly one watcher at creation and re-reads when it fires", async () => {
    const ledger = makeLedger();
    ledger.granted.mockResolvedValue([CONSOLE_ORIGIN]);
    mount(ledger);

    expect(ledger.watch).toHaveBeenCalledTimes(1);
    expect(ledger.granted).not.toHaveBeenCalled();

    const listener = ledger.watch.mock.calls[0][0];
    listener();
    await flush();

    expect(ledger.granted).toHaveBeenCalledTimes(1);
  });

  it("removes an unused host and reads the grants again", async () => {
    const ledger = makeLedger();
    ledger.granted.mockResolvedValue([UNUSED_ORIGIN]);
    const { section, root } = mount(ledger);
    section.setSettings(alphaOnly);
    await flush();

    const button = removeButtonIn(
      byId(root, "host-access-optional").children[0],
    );
    const reads = ledger.granted.mock.calls.length;
    button?.dispatch("click");
    await flush();

    expect(ledger.remove).toHaveBeenCalledTimes(1);
    expect(ledger.remove).toHaveBeenCalledWith(UNUSED_ORIGIN);
    expect(ledger.granted.mock.calls.length).toBeGreaterThan(reads);
  });

  it("never removes a host that a provider has come to need since the row was drawn", async () => {
    const ledger = makeLedger();
    const unusedGranted = [UNUSED_ORIGIN];
    ledger.granted
      .mockResolvedValueOnce(unusedGranted)
      .mockReturnValueOnce(new Promise<string[]>(() => undefined))
      .mockResolvedValue(unusedGranted);
    const { section, root } = mount(ledger);
    section.setSettings(alphaOnly);
    await flush();

    const stale = removeButtonIn(
      byId(root, "host-access-optional").children[0],
    );
    section.setSettings(settingsOf(alpha, gamma));
    stale?.dispatch("click");
    await flush();

    expect(ledger.remove).not.toHaveBeenCalled();
  });

  it("returns no button for a host that is required by a provider", async () => {
    const ledger = makeLedger();
    ledger.granted.mockResolvedValue([ALPHA_BUCKET_ORIGIN!]);
    const { section, root } = mount(ledger);
    section.setSettings(alphaOnly);
    await flush();

    const row = byId(root, "host-access-optional").children[0];
    expect(removeButtonIn(row)).toBeUndefined();
    expect(ledger.remove).not.toHaveBeenCalled();
  });

  it("keeps the text of the copy tables complete in both locales", () => {
    const en = hostAccessCopy("en");
    const ja = hostAccessCopy("ja");
    expect(Object.keys(ja).sort()).toEqual(Object.keys(en).sort());
    expect(Object.keys(ja.purpose).sort()).toEqual(
      Object.keys(en.purpose).sort(),
    );
    for (const key of Object.keys(en.purpose) as Array<
      keyof typeof en.purpose
    >) {
      expect(en.purpose[key]).not.toBe("");
      expect(ja.purpose[key]).not.toBe("");
    }
    for (const key of Object.keys(en) as Array<keyof typeof en>) {
      if (key === "purpose") continue;
      expect(en[key]).not.toBe("");
      expect(ja[key]).not.toBe("");
    }
  });

  it("gives every row as many cells as its table has columns", async () => {
    const ledger = makeLedger();
    ledger.granted.mockResolvedValue([CONSOLE_ORIGIN, UNUSED_ORIGIN]);
    const { section, root } = mount(ledger);
    section.setSettings(alphaOnly);
    await flush();

    const [installTable, optionalTable] = nodesIn(root).filter(
      (node) => node.className === "host-access-table",
    );
    const columnsOf = (table: FakeElement): number =>
      childTagged(table, "thead")!.children[0].children.length;
    const cellsOf = (body: FakeElement): number[] =>
      body.children.map((row) => row.children.length);

    expect(cellsOf(byId(root, "host-access-install"))).toEqual([
      columnsOf(installTable),
    ]);
    expect(cellsOf(byId(root, "host-access-optional"))).toEqual([
      columnsOf(optionalTable),
    ]);
  });
});
