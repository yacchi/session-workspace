import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ChromeHostPermissionLedger,
  describeGrantedHostAccess,
  originPatternCovers,
  originsNoProviderNeeds,
  originsReturnedBy,
  returnHostPermissions,
  type HostPermissionLedger,
} from "../src/application/host-permission-ledger";
import type { AwsCredentialDeployment } from "../src/domain/identity-center-authorization";
import type {
  ProviderEntry,
  ProviderIntegrationSettings,
} from "../src/domain/provider-integration";

const START_URL = "https://example.awsapps.com/start";
const PORTAL_START_URL =
  "https://ssoins-example000000000.portal.us-east-1.app.aws";
const MANIFEST_PATTERNS = [
  "https://*.amazonaws.com/*",
  "http://127.0.0.1/*",
  "https://*.app.aws/*",
];

type S3Entry = Extract<ProviderEntry, { kind: "s3" }>;

const identityCenter = (
  startUrl: string,
  oidcRegion: string,
): AwsCredentialDeployment => ({
  kind: "identity-center",
  startUrl,
  oidcRegion,
});

const alpha = (): S3Entry => ({
  id: "s3-alpha000",
  name: "Alpha",
  kind: "s3",
  sources: ["s3"],
  enabled: true,
  region: "ap-northeast-1",
  bucket: "sanitized-config-bucket",
  key: "workspace/config.json",
  awsDeployment: identityCenter(START_URL, "ap-northeast-1"),
  fetchIdentity: {
    kind: "assignment",
    accountId: "210987654321",
    roleName: "ExampleRole",
  },
  derivedFrom: null,
});

const beta = (): S3Entry => ({
  ...alpha(),
  id: "s3-beta0000",
  name: "Beta",
  bucket: "sanitized-other-bucket",
});

const portal = (): S3Entry => ({
  ...alpha(),
  id: "s3-portal00",
  name: "Portal",
  region: "us-east-1",
  bucket: "sanitized-portal-bucket",
  awsDeployment: {
    ...identityCenter(PORTAL_START_URL, "us-east-1"),
    method: "portal-session",
  } as AwsCredentialDeployment,
});

const loop = (): ProviderEntry => ({
  id: "loop-000001",
  name: "Local",
  kind: "loopback",
  enabled: true,
  endpoint: "http://127.0.0.1:8080/config",
});

const settingsOf = (
  ...providers: ProviderEntry[]
): ProviderIntegrationSettings => ({
  schemaVersion: 2,
  providers,
});

class FakeLedger implements HostPermissionLedger {
  readonly removed: string[] = [];
  private readonly grants: string[];
  private readonly patterns: string[];
  private readonly rejectGranted: boolean;
  private readonly rejectOn: string | null;
  private readonly resolveFalse: boolean;

  constructor(
    grants: string[],
    options: {
      patterns?: string[];
      rejectGranted?: boolean;
      rejectOn?: string;
      resolveFalse?: boolean;
    } = {},
  ) {
    this.grants = grants;
    this.patterns = options.patterns ?? [...MANIFEST_PATTERNS];
    this.rejectGranted = options.rejectGranted ?? false;
    this.rejectOn = options.rejectOn ?? null;
    this.resolveFalse = options.resolveFalse ?? false;
  }

  async granted(): Promise<string[]> {
    if (this.rejectGranted) throw new Error("denied");
    return [...this.grants];
  }

  async remove(origin: string): Promise<boolean> {
    this.removed.push(origin);
    if (origin === this.rejectOn) throw new Error("gone");
    return !this.resolveFalse;
  }

  optionalPatterns(): string[] {
    return [...this.patterns];
  }

  watch(): void {}
}

const installChrome = (value: unknown): void => {
  Object.defineProperty(globalThis, "chrome", { configurable: true, value });
};

afterEach(() => {
  delete (globalThis as { chrome?: unknown }).chrome;
  vi.restoreAllMocks();
});

describe("originPatternCovers", () => {
  it("lets a port-less pattern cover every port, and not the reverse", () => {
    expect(
      originPatternCovers("http://127.0.0.1/*", "http://127.0.0.1:8080/*"),
    ).toBe(true);
    expect(
      originPatternCovers("http://127.0.0.1:8080/*", "http://127.0.0.1/*"),
    ).toBe(false);
  });

  it("covers subdomains of a wildcard host only at a label boundary", () => {
    const pattern = "https://*.amazonaws.com/*";
    for (const origin of [
      "https://sts.amazonaws.com/*",
      "https://amazonaws.com/*",
      "https://*.s3.amazonaws.com/*",
      "https://STS.AmazonAWS.com/*",
    ])
      expect(originPatternCovers(pattern, origin), origin).toBe(true);
    for (const origin of [
      "https://amazonaws.com.example.test/*",
      "https://xamazonaws.com/*",
      "http://sts.amazonaws.com/*",
      "https://*/*",
    ])
      expect(originPatternCovers(pattern, origin), origin).toBe(false);
  });

  it("matches the scheme, host, port and path wildcards Chrome uses", () => {
    expect(originPatternCovers("*://*/*", "http://127.0.0.1:8080/x")).toBe(
      true,
    );
    expect(
      originPatternCovers(
        "https://a.example.test/app*",
        "https://a.example.test/apple",
      ),
    ).toBe(true);
    expect(
      originPatternCovers(
        "https://a.example.test/app*",
        "https://a.example.test/other",
      ),
    ).toBe(false);
    expect(
      originPatternCovers(
        "https://a.example.test:443/*",
        "https://a.example.test/*",
      ),
    ).toBe(false);
    expect(
      originPatternCovers("https://a.example.test", "https://a.example.test/*"),
    ).toBe(false);
    expect(
      originPatternCovers("not a pattern", "https://a.example.test/*"),
    ).toBe(false);
    expect(
      originPatternCovers(
        undefined as unknown as string,
        "https://a.example.test/*",
      ),
    ).toBe(false);
  });
});

describe("describeGrantedHostAccess and the organization bucket", () => {
  const ORIGIN = "https://example-bucket.s3.us-east-1.amazonaws.com/*";
  const describeWith = (organizationOrigin: string | null) =>
    describeGrantedHostAccess(
      [ORIGIN],
      MANIFEST_PATTERNS,
      settingsOf(alpha()),
      organizationOrigin,
    ).optional;

  it("marks the origin of the organization's bucket as used by the organization", () => {
    expect(describeWith(ORIGIN)).toEqual([
      { origin: ORIGIN, providerIds: [], organization: true },
    ]);
  });

  it("leaves the origin unused without an organization setup", () => {
    expect(describeWith(null)).toEqual([{ origin: ORIGIN, providerIds: [] }]);
  });
});

describe("describeGrantedHostAccess", () => {
  it("splits install-time grants from optional ones and names the providers that use each", () => {
    const granted = [
      "https://*.console.aws.amazon.com/*",
      "https://sts.amazonaws.com/*",
      "https://sts.amazonaws.com/*",
      "http://127.0.0.1/*",
      "https://unused.s3.ap-northeast-1.amazonaws.com/*",
    ];
    expect(
      describeGrantedHostAccess(
        granted,
        MANIFEST_PATTERNS,
        settingsOf(alpha(), loop()),
      ),
    ).toEqual({
      installTime: ["https://*.console.aws.amazon.com/*"],
      optional: [
        {
          origin: "https://sts.amazonaws.com/*",
          providerIds: ["s3-alpha000"],
        },
        {
          origin: "http://127.0.0.1/*",
          providerIds: ["s3-alpha000", "loop-000001"],
        },
        {
          origin: "https://unused.s3.ap-northeast-1.amazonaws.com/*",
          providerIds: [],
        },
      ],
    });
  });
});

describe("originsReturnedBy and originsNoProviderNeeds", () => {
  it("returns only the bucket origin of a deleted provider, keeping shared STS, OIDC and loopback origins", () => {
    expect(
      originsReturnedBy(settingsOf(alpha(), beta()), settingsOf(alpha())),
    ).toEqual([
      "https://sanitized-other-bucket.s3.ap-northeast-1.amazonaws.com/*",
    ]);
  });

  it("returns the old bucket origin when only the region changes", () => {
    expect(
      originsReturnedBy(
        settingsOf(alpha()),
        settingsOf({ ...alpha(), region: "us-west-2" }),
      ),
    ).toEqual([
      "https://sanitized-config-bucket.s3.ap-northeast-1.amazonaws.com/*",
    ]);
  });

  it("returns nothing when a provider is only renamed or disabled", () => {
    expect(
      originsReturnedBy(
        settingsOf(alpha()),
        settingsOf({ ...alpha(), name: "Renamed", enabled: false }),
      ),
    ).toEqual([]);
  });

  it("returns the identity origins a switch to the portal session no longer needs", () => {
    const returned = originsReturnedBy(
      settingsOf(alpha()),
      settingsOf({ ...alpha(), awsDeployment: portal().awsDeployment }),
    );
    expect(returned).toEqual(
      expect.arrayContaining([
        "https://oidc.ap-northeast-1.amazonaws.com/*",
        "https://portal.sso.ap-northeast-1.amazonaws.com/*",
        "https://sts.ap-northeast-1.amazonaws.com/*",
        "http://127.0.0.1/*",
      ]),
    );
    expect(returned).not.toContain("https://sts.amazonaws.com/*");
  });

  it("keeps a candidate that is narrower than every required origin", () => {
    expect(
      originsNoProviderNeeds(
        [
          "http://127.0.0.1/*",
          "http://127.0.0.1:9090/*",
          "http://127.0.0.1:9090/*",
        ],
        settingsOf(loop()),
      ),
    ).toEqual(["http://127.0.0.1:9090/*"]);
  });
});

describe("returnHostPermissions", () => {
  it("returns only the bucket origin of a deleted provider and never a shared origin", async () => {
    const granted = [
      "https://sanitized-other-bucket.s3.ap-northeast-1.amazonaws.com/*",
      "https://sanitized-config-bucket.s3.ap-northeast-1.amazonaws.com/*",
      "https://oidc.ap-northeast-1.amazonaws.com/*",
      "https://sts.amazonaws.com/*",
      "http://127.0.0.1/*",
    ];
    const ledger = new FakeLedger(granted);
    const removed = await returnHostPermissions(
      originsReturnedBy(settingsOf(alpha(), beta()), settingsOf(alpha())),
      settingsOf(alpha()),
      ledger,
    );
    expect(removed).toEqual([
      "https://sanitized-other-bucket.s3.ap-northeast-1.amazonaws.com/*",
    ]);
    expect(ledger.removed).toEqual(removed);
  });

  it("does nothing when settings are null or there are no origins", async () => {
    const ledger = new FakeLedger(["https://sts.amazonaws.com/*"]);
    expect(
      await returnHostPermissions(
        ["https://sts.amazonaws.com/*"],
        null,
        ledger,
      ),
    ).toEqual([]);
    expect(await returnHostPermissions([], settingsOf(), ledger)).toEqual([]);
    expect(ledger.removed).toEqual([]);
  });

  it("resolves with nothing removed when reading the grants fails", async () => {
    const ledger = new FakeLedger(["https://one.s3.amazonaws.com/*"], {
      rejectGranted: true,
    });
    expect(
      await returnHostPermissions(
        ["https://one.s3.amazonaws.com/*"],
        settingsOf(),
        ledger,
      ),
    ).toEqual([]);
    expect(ledger.removed).toEqual([]);
  });

  it("stops at a failed removal and keeps the removals made before it", async () => {
    const origins = [
      "https://one.s3.amazonaws.com/*",
      "https://two.s3.amazonaws.com/*",
      "https://three.s3.amazonaws.com/*",
    ];
    const ledger = new FakeLedger(origins, { rejectOn: origins[1] });
    expect(await returnHostPermissions(origins, settingsOf(), ledger)).toEqual([
      origins[0],
    ]);
    expect(ledger.removed).toEqual([origins[0], origins[1]]);
  });

  it("does not report an origin as removed when remove resolves false", async () => {
    const origin = "https://one.s3.amazonaws.com/*";
    const ledger = new FakeLedger([origin], { resolveFalse: true });
    expect(await returnHostPermissions([origin], settingsOf(), ledger)).toEqual(
      [],
    );
    expect(ledger.removed).toEqual([origin]);
  });

  it("never removes an install-time grant", async () => {
    const origin = "https://*.console.aws.amazon.com/*";
    const ledger = new FakeLedger([origin]);
    expect(await returnHostPermissions([origin], settingsOf(), ledger)).toEqual(
      [],
    );
    expect(ledger.removed).toEqual([]);
  });

  it("removes only origins that are exactly granted", async () => {
    const origin =
      "https://sanitized-config-bucket.s3.ap-northeast-1.amazonaws.com/*";
    const ledger = new FakeLedger(["https://*.amazonaws.com/*"]);
    expect(await returnHostPermissions([origin], settingsOf(), ledger)).toEqual(
      [],
    );
    expect(ledger.removed).toEqual([]);
  });
});

describe("ChromeHostPermissionLedger", () => {
  it("constructs without touching Chrome", () => {
    expect(() => new ChromeHostPermissionLedger()).not.toThrow();
  });

  it("resolves no removals when the permissions API is absent", async () => {
    installChrome({ permissions: {} });
    expect(
      await returnHostPermissions(
        ["https://one.s3.amazonaws.com/*"],
        settingsOf(),
        new ChromeHostPermissionLedger(),
      ),
    ).toEqual([]);
  });

  it("resolves no removals when chrome itself is undefined", async () => {
    installChrome(undefined);
    expect(
      await returnHostPermissions(
        ["https://one.s3.amazonaws.com/*"],
        settingsOf(),
        new ChromeHostPermissionLedger(),
      ),
    ).toEqual([]);
  });

  it("lists an empty grant set when Chrome omits the origins", async () => {
    installChrome({ permissions: { getAll: vi.fn(async () => ({})) } });
    expect(await new ChromeHostPermissionLedger().granted()).toEqual([]);
  });

  it("removes exactly one origin per call", async () => {
    const remove = vi.fn(async () => true);
    installChrome({ permissions: { remove } });
    expect(
      await new ChromeHostPermissionLedger().remove(
        "https://one.s3.amazonaws.com/*",
      ),
    ).toBe(true);
    expect(remove).toHaveBeenCalledWith({
      origins: ["https://one.s3.amazonaws.com/*"],
    });
  });

  it("reads the optional patterns from the manifest and falls back to none", () => {
    installChrome({
      runtime: {
        getManifest: () => ({ optional_host_permissions: MANIFEST_PATTERNS }),
      },
    });
    expect(new ChromeHostPermissionLedger().optionalPatterns()).toEqual(
      MANIFEST_PATTERNS,
    );
    installChrome({ runtime: { getManifest: () => ({}) } });
    expect(new ChromeHostPermissionLedger().optionalPatterns()).toEqual([]);
    installChrome({
      runtime: {
        getManifest: () => {
          throw new Error("no manifest");
        },
      },
    });
    expect(new ChromeHostPermissionLedger().optionalPatterns()).toEqual([]);
  });

  it("listens to both added and removed events, or to neither", () => {
    const onAdded = { addListener: vi.fn() };
    const onRemoved = { addListener: vi.fn() };
    const listener = vi.fn();
    installChrome({ permissions: { onAdded, onRemoved } });
    new ChromeHostPermissionLedger().watch(listener);
    expect(onAdded.addListener).toHaveBeenCalledWith(listener);
    expect(onRemoved.addListener).toHaveBeenCalledWith(listener);

    onAdded.addListener.mockClear();
    installChrome({ permissions: { onAdded } });
    new ChromeHostPermissionLedger().watch(listener);
    expect(onAdded.addListener).not.toHaveBeenCalled();
  });

  it("reads the grants on one line so the storage test can exempt it", () => {
    const source = readFileSync(
      join(__dirname, "..", "src", "application", "host-permission-ledger.ts"),
      "utf8",
    );
    expect(source).toContain("chrome.permissions.getAll()");
  });
});
