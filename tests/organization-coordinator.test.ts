import { beforeEach, describe, expect, it, vi } from "vitest";
import { OrganizationCoordinator } from "../src/application/organization-coordinator";
import {
  readOrganization,
  type OrganizationReadOutcome,
} from "../src/application/organization-reader";
import type {
  RoleCredentialsAccess,
  RoleCredentialsGateway,
} from "../src/domain/identity-center-access";
import {
  IDENTITY_CENTER_ASSIGNMENTS_KIND,
  IDENTITY_CENTER_ASSIGNMENTS_SCHEMA_VERSION,
  type IdentityCenterAssignments,
} from "../src/domain/identity-center-assignments";
import {
  organizationProviderEntry,
  validateOrganizationDocument,
  type OrganizationDocument,
  type OrganizationProvider,
} from "../src/domain/organization-document";
import type { OrganizationLocation } from "../src/domain/organization-location";
import {
  EMPTY_ORGANIZATION_LEDGER,
  EMPTY_ORGANIZATION_RECORD,
  validateOrganizationRecord,
  type OrganizationRecord,
} from "../src/domain/organization-record";
import {
  defaultProviderIntegrationSettings,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import {
  DEFAULT_UI_SETTINGS,
  type UiSettings,
} from "../src/domain/ui-settings";
import type {
  OrganizationActionRequest,
  OrganizationCheckRequest,
  OrganizationRequest,
} from "../src/shared/organization-messages";

vi.mock("../src/application/organization-reader", () => ({
  readOrganization: vi.fn(),
}));

const NOW = 1_800_000_000_000;

const location: OrganizationLocation = {
  startUrl: "https://example.awsapps.com/start",
  region: "us-east-1",
  accountId: "111122223333",
  rolePatterns: ["ConfigReader"],
};
const otherLocation: OrganizationLocation = {
  ...location,
  accountId: "210987654321",
};

const orgProvider: OrganizationProvider = {
  id: "roles",
  strength: "recommended",
  kind: "s3",
  name: "Team roles",
  sources: ["identity-center", "s3"],
  region: "us-east-1",
  bucket: "example-config",
  key: "roles.ini",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "us-east-1",
  },
  fetchIdentity: {
    accountId: "111122223333",
    rolePatterns: ["ConfigReader"],
  },
};

const D: OrganizationDocument = {
  version: 1,
  settings: { theme: { strength: "fixed", value: "dark" } },
  providers: [orgProvider],
};

const configEntry = (
  overrides: Partial<ProviderEntry> & { id?: string } = {},
): ProviderEntry =>
  ({
    id: "s3-config",
    name: "identity-center",
    kind: "s3",
    sources: ["identity-center"],
    enabled: true,
    region: "",
    bucket: "",
    key: "",
    awsDeployment: {
      kind: "identity-center",
      startUrl: "https://example.awsapps.com/start",
      oidcRegion: "ap-northeast-1",
    },
    fetchIdentity: null,
    derivedFrom: null,
    ...overrides,
  }) as ProviderEntry;

const providerList = (
  ...entries: ProviderEntry[]
): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers: entries,
});

const validOutcome = () => ({
  status: "valid" as const,
  document: structuredClone(D),
});

let record: OrganizationRecord;
let managed: string | null;
let managedLocation: OrganizationLocation | null;
let assignedCalls: Array<[string, string]>;
let assignedNow: string[] | null;
let assignedFresh: boolean[];
let ui: UiSettings;
let providers: ProviderIntegrationSettings | null;
let clock: number;
let calls: string[];
let recordReads: number;
let uiGate: Promise<void> | null;
let uiWriteFails: boolean;
let saveFails: boolean;
let saveSawMicrotask: boolean[];
let readMicrotaskRan: () => boolean;
let onUiGate: (() => void) | null;

const gateway: RoleCredentialsGateway = { roleCredentialsAccess: vi.fn() };

const coordinator = () =>
  new OrganizationCoordinator({
    repository: {
      read: async () => {
        recordReads += 1;
        return structuredClone(record);
      },
      update: async (change) => {
        const next = change(structuredClone(record));
        if (!validateOrganizationRecord(next))
          throw new Error("ORGANIZATION_RECORD_INVALID");
        calls.push("update");
        record = structuredClone(next);
        return structuredClone(next);
      },
      readManagedDocument: async () => managed,
      readManagedLocation: async () => structuredClone(managedLocation),
    },
    ui: {
      read: async () => {
        calls.push("ui.read");
        const gate = uiGate;
        uiGate = null;
        if (gate) {
          onUiGate?.();
          await gate;
        }
        return { settings: structuredClone(ui) };
      },
      write: async (settings) => {
        calls.push("ui.write");
        if (uiWriteFails) throw new Error("write failed");
        ui = structuredClone(settings);
      },
    },
    providers: {
      read: () => {
        calls.push("providers.read");
        if (providers === null) return null;
        let ran = false;
        queueMicrotask(() => {
          ran = true;
        });
        readMicrotaskRan = () => ran;
        return structuredClone(providers);
      },
      save: async (settings) => {
        calls.push("providers.save");
        saveSawMicrotask.push(readMicrotaskRan());
        if (saveFails) throw new Error("save failed");
        providers = structuredClone(settings);
      },
    },
    roles: (id) => (id === "s3-config" ? gateway : null),
    assignedRoles: async (providerId, accountId, fresh) => {
      assignedCalls.push([providerId, accountId]);
      assignedFresh.push(fresh === true);
      return assignedNow;
    },
    readObject: vi.fn(),
    now: () => clock,
  });

const request = (
  type: OrganizationRequest["type"],
  payload: unknown = {},
): OrganizationActionRequest =>
  ({
    protocolVersion: 1,
    requestId: "r1",
    type,
    payload,
  }) as OrganizationActionRequest;

const setupRecord = (approved = false): OrganizationRecord => ({
  ...EMPTY_ORGANIZATION_RECORD,
  setup: { providerId: "s3-config", location, approved },
});

const reached = () =>
  new Promise<void>((resolve) => {
    onUiGate = resolve;
  });

const appliedState = async (subject: OrganizationCoordinator) => {
  vi.mocked(readOrganization).mockResolvedValueOnce(validOutcome());
  await subject.handle(request("ORGANIZATION_REFRESH"));
  await subject.handle(request("ORGANIZATION_APPROVE", { checkedAt: NOW }));
  calls = [];
};

beforeEach(() => {
  vi.mocked(readOrganization).mockReset();
  record = setupRecord();
  managed = null;
  managedLocation = null;
  assignedCalls = [];
  assignedNow = ["ConfigReader"];
  assignedFresh = [];
  ui = structuredClone(DEFAULT_UI_SETTINGS);
  providers = providerList(configEntry());
  clock = NOW;
  calls = [];
  recordReads = 0;
  uiGate = null;
  uiWriteFails = false;
  saveFails = false;
  saveSawMicrotask = [];
  readMicrotaskRan = () => false;
  onUiGate = null;
});

describe("OrganizationCoordinator", () => {
  it("uses a valid fixture document", () => {
    expect(validateOrganizationDocument(D)).toBe(true);
  });

  it("stores a valid read for review, then applies it on approval", async () => {
    const subject = coordinator();
    vi.mocked(readOrganization).mockResolvedValueOnce(validOutcome());

    expect(await subject.handle(request("ORGANIZATION_REFRESH"))).toEqual({
      protocolVersion: 1,
      requestId: "r1",
      ok: true,
      code: null,
    });
    expect(record).toMatchObject({
      source: "setup",
      status: "awaiting-review",
      checkedAt: NOW,
      document: D,
    });
    expect(calls).not.toContain("ui.write");
    expect(calls).not.toContain("providers.save");

    const answer = await subject.handle(
      request("ORGANIZATION_APPROVE", { checkedAt: NOW }),
    );
    expect(answer.ok).toBe(true);
    expect(record.setup?.approved).toBe(true);
    expect(record.status).toBe("applied");
    expect(providers?.providers.map((entry) => entry.id)).toEqual([
      "s3-config",
      "s3-org-roles",
    ]);
    expect(ui.theme).toBe("dark");
    expect(record.ledger.settings.theme).toBe("dark");
    expect(record.ledger.providers["s3-org-roles"]).toEqual(
      organizationProviderEntry(orgProvider),
    );
  });

  it("answers STALE for an older checkedAt and changes nothing", async () => {
    const subject = coordinator();
    vi.mocked(readOrganization).mockResolvedValueOnce(validOutcome());
    await subject.handle(request("ORGANIZATION_REFRESH"));
    const before = structuredClone(record);

    expect(
      await subject.handle(
        request("ORGANIZATION_APPROVE", { checkedAt: NOW - 1 }),
      ),
    ).toMatchObject({ ok: false, code: "STALE" });
    expect(record).toEqual(before);
    expect(calls).not.toContain("providers.save");
  });

  it("accepts the shown review after the same document was read again", async () => {
    const subject = coordinator();
    vi.mocked(readOrganization).mockResolvedValue(validOutcome());
    await subject.handle(request("ORGANIZATION_REFRESH"));
    clock = NOW + 500;
    await subject.handle(request("ORGANIZATION_REFRESH"));

    expect(
      await subject.handle(request("ORGANIZATION_APPROVE", { checkedAt: NOW })),
    ).toMatchObject({ ok: true });
    expect(record.status).toBe("applied");
  });

  it("answers STALE after a different document was read", async () => {
    const subject = coordinator();
    vi.mocked(readOrganization).mockResolvedValueOnce(validOutcome());
    await subject.handle(request("ORGANIZATION_REFRESH"));
    clock = NOW + 500;
    vi.mocked(readOrganization).mockResolvedValueOnce({
      ...validOutcome(),
      document: { ...D, providers: [] },
    });
    await subject.handle(request("ORGANIZATION_REFRESH"));

    expect(
      await subject.handle(request("ORGANIZATION_APPROVE", { checkedAt: NOW })),
    ).toMatchObject({ ok: false, code: "STALE" });
    expect(record.status).toBe("awaiting-review");
  });

  it("answers STALE when nothing awaits review", async () => {
    const subject = coordinator();
    vi.mocked(readOrganization).mockResolvedValueOnce({
      status: "not-assigned",
      document: null,
    });
    await subject.handle(request("ORGANIZATION_REFRESH"));
    const before = structuredClone(record);

    expect(
      await subject.handle(request("ORGANIZATION_APPROVE", { checkedAt: NOW })),
    ).toMatchObject({ ok: false, code: "STALE" });
    expect(record).toEqual(before);
  });

  it("keeps earlier values when a later read is not valid", async () => {
    const subject = coordinator();
    await appliedState(subject);
    const ledger = structuredClone(record.ledger);
    const savedProviders = structuredClone(providers);
    vi.mocked(readOrganization).mockResolvedValueOnce({
      status: "permission-set-ambiguous",
      document: null,
    });
    clock = NOW + 10;

    await subject.handle(request("ORGANIZATION_REFRESH"));

    expect(record).toMatchObject({
      status: "permission-set-ambiguous",
      document: null,
      checkedAt: NOW + 10,
    });
    expect(record.ledger).toEqual(ledger);
    expect(providers).toEqual(savedProviders);
    expect(ui.theme).toBe("dark");
    expect(calls).not.toContain("ui.write");
    expect(calls).not.toContain("providers.save");
  });

  describe("managed document", () => {
    it("applies a valid managed document on start without reading the bucket", async () => {
      managed = JSON.stringify(D);
      await coordinator().start();

      expect(record).toMatchObject({
        source: "managed",
        status: "applied",
        document: D,
        checkedAt: NOW,
      });
      expect(ui.theme).toBe("dark");
      expect(record.ledger.providers["s3-org-roles"]).toBeDefined();
      expect(readOrganization).not.toHaveBeenCalled();
    });

    it.each([
      ['{"version":2}', "document-newer"],
      ["[]", "document-invalid"],
    ])("stores %s as %s and applies nothing", async (text, status) => {
      managed = text;
      await coordinator().start();

      expect(record).toMatchObject({
        source: "managed",
        status,
        document: null,
      });
      expect(calls).not.toContain("ui.write");
      expect(calls).not.toContain("providers.save");
      expect(readOrganization).not.toHaveBeenCalled();
    });

    it("never reads the setup's bucket while a managed document exists", async () => {
      managed = JSON.stringify(D);
      const subject = coordinator();

      await subject.refresh();
      await subject.signedIn("s3-config");
      await subject.handle(request("ORGANIZATION_REFRESH"));

      expect(readOrganization).not.toHaveBeenCalled();
      expect(record.source).toBe("managed");
      expect(record.setup?.providerId).toBe("s3-config");
    });

    it("clears source, status and document when the managed text is gone", async () => {
      managed = JSON.stringify(D);
      const subject = coordinator();
      await subject.start();
      const ledger = structuredClone(record.ledger);
      managed = null;

      await subject.start();

      expect(record).toMatchObject({
        source: null,
        status: null,
        document: null,
      });
      expect(record.ledger).toEqual(ledger);
    });
  });

  describe("refresh", () => {
    it("keeps the setup and writes nothing while providers are not ready", async () => {
      providers = null;
      await coordinator().refresh();

      expect(record).toEqual(setupRecord());
      expect(calls).not.toContain("update");
      expect(readOrganization).not.toHaveBeenCalled();
    });

    it("drops a setup whose entry left the list without reading", async () => {
      providers = providerList();
      await coordinator().handle(request("ORGANIZATION_REFRESH"));

      expect(record).toEqual(EMPTY_ORGANIZATION_RECORD);
      expect(readOrganization).not.toHaveBeenCalled();
    });

    it("reads on signedIn only for the setup's provider", async () => {
      const subject = coordinator();
      vi.mocked(readOrganization).mockResolvedValueOnce(validOutcome());

      await subject.signedIn("other");
      expect(readOrganization).not.toHaveBeenCalled();

      await subject.signedIn("s3-config");
      expect(readOrganization).toHaveBeenCalledTimes(1);
      expect(vi.mocked(readOrganization).mock.calls[0][0]).toMatchObject({
        location,
        roles: gateway,
      });
      await expect(
        vi
          .mocked(readOrganization)
          .mock.calls[0][0].assignedRoles("111122223333"),
      ).resolves.toEqual(["ConfigReader"]);
      expect(assignedCalls).toEqual([["s3-config", "111122223333"]]);
    });
  });

  describe("SET_SETUP", () => {
    it.each([
      ["disabled", [configEntry({ enabled: false })]],
      ["without identity-center", [configEntry({ sources: ["s3"] })]],
      [
        "loopback",
        [
          {
            id: "s3-config",
            name: "local",
            kind: "loopback",
            sources: ["identity-center"],
            enabled: true,
            endpoint: "http://127.0.0.1:8080",
          } as unknown as ProviderEntry,
        ],
      ],
      ["absent", []],
    ])("answers PROVIDER_MISSING for an entry %s", async (_, entries) => {
      providers = providerList(...entries);
      const before = structuredClone(record);

      expect(
        await coordinator().handle(
          request("ORGANIZATION_SET_SETUP", {
            providerId: "s3-config",
            location: otherLocation,
          }),
        ),
      ).toMatchObject({ ok: false, code: "PROVIDER_MISSING" });
      expect(record).toEqual(before);
      expect(calls).not.toContain("update");
    });

    it("keeps approval and ledger for the same location", async () => {
      providers = providerList(configEntry(), configEntry({ id: "s3-other" }));
      const subject = coordinator();
      await appliedState(subject);
      const ledger = structuredClone(record.ledger);
      vi.mocked(readOrganization).mockResolvedValueOnce(validOutcome());

      expect(
        await subject.handle(
          request("ORGANIZATION_SET_SETUP", {
            providerId: "s3-other",
            location: { ...location },
          }),
        ),
      ).toMatchObject({ ok: true });
      expect(record.setup).toEqual({
        providerId: "s3-other",
        location,
        approved: true,
      });
      expect(record.status).toBe("applied");
      expect(record.ledger).toEqual(ledger);
    });

    it("resets approval and ledger for a different location", async () => {
      const subject = coordinator();
      await appliedState(subject);
      vi.mocked(readOrganization).mockResolvedValueOnce(validOutcome());

      await subject.handle(
        request("ORGANIZATION_SET_SETUP", {
          providerId: "s3-config",
          location: otherLocation,
        }),
      );

      expect(record.setup).toEqual({
        providerId: "s3-config",
        location: otherLocation,
        approved: false,
      });
      expect(record.status).toBe("awaiting-review");
      expect(record.ledger).toEqual(EMPTY_ORGANIZATION_LEDGER);
    });
  });

  describe("FORGET", () => {
    it("clears a setup record entirely and leaves applied values", async () => {
      const subject = coordinator();
      await appliedState(subject);

      await subject.handle(request("ORGANIZATION_FORGET"));

      expect(record).toEqual({
        ...EMPTY_ORGANIZATION_RECORD,
        declined: [location],
      });
      expect(ui.theme).toBe("dark");
      expect(providers?.providers).toHaveLength(2);
    });

    it("keeps the managed source, status and document", async () => {
      managed = JSON.stringify(D);
      const subject = coordinator();
      await subject.start();

      await subject.handle(request("ORGANIZATION_FORGET"));

      expect(record).toMatchObject({
        setup: null,
        ledger: EMPTY_ORGANIZATION_LEDGER,
        source: "managed",
        status: "applied",
        document: D,
      });
    });
  });

  describe("apply", () => {
    it("reads ui first and saves the providers read after it, before writing ui", async () => {
      const subject = coordinator();
      vi.mocked(readOrganization).mockResolvedValueOnce(validOutcome());
      await subject.handle(request("ORGANIZATION_REFRESH"));
      calls = [];
      let release = () => {};
      uiGate = new Promise((resolve) => {
        release = resolve;
      });
      const gateReached = reached();

      const approving = subject.handle(
        request("ORGANIZATION_APPROVE", { checkedAt: NOW }),
      );
      await gateReached;
      providers = providerList(
        configEntry(),
        configEntry({ id: "s3-added", name: "added" }),
      );
      release();
      await approving;

      expect(calls.filter((call) => call !== "update")).toEqual([
        "ui.read",
        "providers.read",
        "providers.save",
        "ui.read",
        "ui.write",
      ]);
      expect(providers?.providers.map((entry) => entry.id)).toEqual([
        "s3-config",
        "s3-added",
        "s3-org-roles",
      ]);
      expect(saveSawMicrotask).toEqual([false]);
    });

    it("writes nothing when reasserting what was already applied", async () => {
      const subject = coordinator();
      await appliedState(subject);

      await subject.reassert();

      expect(calls).not.toContain("providers.save");
      expect(calls).not.toContain("ui.write");
      expect(calls).not.toContain("update");
    });

    it("re-applies a fixed value the user changed", async () => {
      const subject = coordinator();
      await appliedState(subject);
      ui = { ...ui, theme: "light" };

      await subject.reassert();

      expect(ui.theme).toBe("dark");
      expect(readOrganization).toHaveBeenCalledTimes(1);
    });

    it("serializes reassert behind a pending approval", async () => {
      const subject = coordinator();
      vi.mocked(readOrganization).mockResolvedValueOnce(validOutcome());
      await subject.handle(request("ORGANIZATION_REFRESH"));
      let release = () => {};
      uiGate = new Promise((resolve) => {
        release = resolve;
      });
      const gateReached = reached();

      const approving = subject.handle(
        request("ORGANIZATION_APPROVE", { checkedAt: NOW }),
      );
      await gateReached;
      const readsHeld = recordReads;
      const reasserting = subject.reassert();
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(recordReads).toBe(readsHeld);

      release();
      await approving;
      calls = [];
      await reasserting;

      expect(recordReads).toBe(readsHeld + 1);
      expect(calls).not.toContain("providers.save");
      expect(calls).not.toContain("ui.write");
      expect(calls).not.toContain("update");
    });

    it("answers FAILED when saving providers fails and keeps serving", async () => {
      const subject = coordinator();
      vi.mocked(readOrganization).mockResolvedValueOnce(validOutcome());
      await subject.handle(request("ORGANIZATION_REFRESH"));
      saveFails = true;

      expect(
        await subject.handle(
          request("ORGANIZATION_APPROVE", { checkedAt: NOW }),
        ),
      ).toMatchObject({ ok: false, code: "FAILED" });
      expect(record.ledger).toEqual(EMPTY_ORGANIZATION_LEDGER);
      expect(ui.theme).toBe(DEFAULT_UI_SETTINGS.theme);

      saveFails = false;
      vi.mocked(readOrganization).mockResolvedValueOnce(validOutcome());
      expect(
        await subject.handle(request("ORGANIZATION_REFRESH")),
      ).toMatchObject({ ok: true });
    });

    it("keeps the settings half of the ledger when the ui write fails", async () => {
      const subject = coordinator();
      vi.mocked(readOrganization).mockResolvedValueOnce(validOutcome());
      await subject.handle(request("ORGANIZATION_REFRESH"));
      uiWriteFails = true;

      expect(
        await subject.handle(
          request("ORGANIZATION_APPROVE", { checkedAt: NOW }),
        ),
      ).toMatchObject({ ok: false, code: "FAILED" });
      expect(record.ledger.providers["s3-org-roles"]).toBeDefined();
      expect(record.ledger.settings).toEqual({});
    });
  });

  describe("browser policy location", () => {
    const held = (): OrganizationRecord => ({
      ...setupRecord(),
      policyLocation: location,
    });
    const answer = (ok: boolean, code: string | null) => ({
      protocolVersion: 1,
      requestId: "r1",
      ok,
      code,
    });

    it("clears the held setup when the policy location is removed and keeps applied values", async () => {
      record = held();
      managedLocation = location;
      const subject = coordinator();
      await appliedState(subject);
      managedLocation = null;

      await subject.start();

      expect(record).toEqual(EMPTY_ORGANIZATION_RECORD);
      expect(ui.theme).toBe("dark");
      expect(providers?.providers.map((entry) => entry.id)).toContain(
        "s3-org-roles",
      );
    });

    it.each([
      ["held", held],
      ["setup code", setupRecord],
    ])(
      "clears a %s setup when the policy names another location and waits without reading",
      async (_, before) => {
        record = before();
        managedLocation = record.policyLocation;
        const subject = coordinator();
        await appliedState(subject);
        managedLocation = otherLocation;

        await subject.refresh();

        expect(record).toEqual({
          ...EMPTY_ORGANIZATION_RECORD,
          policyLocation: otherLocation,
        });
        expect(ui.theme).toBe("dark");
        expect(providers?.providers.map((entry) => entry.id)).toContain(
          "s3-org-roles",
        );
        expect(readOrganization).toHaveBeenCalledTimes(1);
      },
    );

    it("keeps a setup-code setup for the same location as the new policy", async () => {
      const subject = coordinator();
      await appliedState(subject);
      managedLocation = structuredClone(location);

      await subject.start();

      expect(record).toMatchObject({
        setup: { providerId: "s3-config", location, approved: true },
        status: "applied",
        policyLocation: location,
      });
    });

    it("keeps a setup-code setup when another policy location is removed", async () => {
      record = { ...setupRecord(), policyLocation: otherLocation };

      await coordinator().start();

      expect(record).toEqual(setupRecord());
    });

    it("stores a new policy location without setting it up or reading", async () => {
      record = EMPTY_ORGANIZATION_RECORD;
      managedLocation = location;

      await coordinator().start();

      expect(record).toEqual({
        ...EMPTY_ORGANIZATION_RECORD,
        policyLocation: location,
      });
      expect(readOrganization).not.toHaveBeenCalled();
    });

    it("leaves policyLocation null while a managed document exists", async () => {
      record = held();
      managed = JSON.stringify(D);
      managedLocation = location;
      const subject = coordinator();

      await subject.start();
      await subject.refresh();

      expect(record).toMatchObject({
        source: "managed",
        policyLocation: null,
        setup: { providerId: "s3-config", location },
      });
      expect(readOrganization).not.toHaveBeenCalled();
    });

    it("refuses SET_SETUP for another location without writing", async () => {
      record = { ...EMPTY_ORGANIZATION_RECORD, policyLocation: location };
      managedLocation = location;
      const before = structuredClone(record);

      expect(
        await coordinator().handle(
          request("ORGANIZATION_SET_SETUP", {
            providerId: "s3-config",
            location: otherLocation,
          }),
        ),
      ).toEqual(answer(false, "MANAGED_BY_POLICY"));
      expect(record).toEqual(before);
      expect(calls).not.toContain("update");
      expect(readOrganization).not.toHaveBeenCalled();
    });

    it("sets up the policy location for review, then applies it on approval", async () => {
      record = { ...EMPTY_ORGANIZATION_RECORD, policyLocation: location };
      managedLocation = location;
      const subject = coordinator();
      vi.mocked(readOrganization).mockResolvedValueOnce(validOutcome());

      expect(
        await subject.handle(
          request("ORGANIZATION_SET_SETUP", {
            providerId: "s3-config",
            location: structuredClone(location),
          }),
        ),
      ).toEqual(answer(true, null));
      expect(record).toMatchObject({
        setup: { providerId: "s3-config", location, approved: false },
        status: "awaiting-review",
        policyLocation: location,
      });

      expect(
        await subject.handle(
          request("ORGANIZATION_APPROVE", { checkedAt: NOW }),
        ),
      ).toEqual(answer(true, null));
      expect(record.status).toBe("applied");
    });

    it("refuses FORGET for a held setup without writing", async () => {
      record = held();
      managedLocation = location;

      expect(
        await coordinator().handle(request("ORGANIZATION_FORGET")),
      ).toEqual(answer(false, "MANAGED_BY_POLICY"));
      expect(calls).not.toContain("update");
    });

    it("forgets a setup that is not the policy location and keeps policyLocation", async () => {
      record = { ...setupRecord(), policyLocation: otherLocation };
      managedLocation = otherLocation;

      expect(
        await coordinator().handle(request("ORGANIZATION_FORGET")),
      ).toEqual(answer(true, null));
      expect(record).toEqual({
        ...EMPTY_ORGANIZATION_RECORD,
        policyLocation: otherLocation,
        declined: [location],
      });
    });

    it("drops a held setup whose entry left the list and keeps policyLocation", async () => {
      record = held();
      managedLocation = location;
      providers = providerList();

      await coordinator().handle(request("ORGANIZATION_REFRESH"));

      expect(record).toEqual({
        ...EMPTY_ORGANIZATION_RECORD,
        policyLocation: location,
      });
      expect(readOrganization).not.toHaveBeenCalled();
    });
  });
});

describe("organization discovery", () => {
  const assignmentsOf = (
    ...accounts: [string, string[]][]
  ): IdentityCenterAssignments => ({
    schemaVersion: IDENTITY_CENTER_ASSIGNMENTS_SCHEMA_VERSION,
    kind: IDENTITY_CENTER_ASSIGNMENTS_KIND,
    startUrl: "https://example.awsapps.com/start",
    region: "ap-northeast-1",
    fetchedAt: NOW,
    truncated: false,
    accounts: accounts.map(([accountId, roles]) => ({
      accountId,
      accountName: "account",
      emailAddress: "account@example.com",
      roles,
      truncated: false,
    })),
  });
  const holder = assignmentsOf(["111122223333", ["SessionWorkspaceReader"]]);
  const found: OrganizationLocation = {
    startUrl: "https://example.awsapps.com/start",
    region: "ap-northeast-1",
    accountId: "111122223333",
    rolePatterns: ["SessionWorkspaceReader"],
  };
  const elsewhere: OrganizationLocation = {
    startUrl: "https://other.awsapps.com/start",
    region: "us-east-1",
    accountId: "210987654321",
    rolePatterns: ["SessionWorkspaceReader"],
  };

  it("stores the one holder", async () => {
    record = structuredClone(EMPTY_ORGANIZATION_RECORD);
    await coordinator().assignmentsFetched("s3-config", holder);
    expect(record.discovered).toEqual([found]);
  });

  it("gives nothing for two holders, and a later fetch with one gives it", async () => {
    record = structuredClone(EMPTY_ORGANIZATION_RECORD);
    const subject = coordinator();
    await subject.assignmentsFetched(
      "s3-config",
      assignmentsOf(
        ["111122223333", ["SessionWorkspaceReader"]],
        ["210987654321", ["SessionWorkspaceReader"]],
      ),
    );
    expect(record.discovered ?? []).toEqual([]);
    await subject.assignmentsFetched("s3-config", holder);
    expect(record.discovered).toEqual([found]);
  });

  it.each([
    { startUrl: "https://other.awsapps.com/start" },
    { region: "us-east-1" },
  ])(
    "ignores a list read before the provider was edited: %o",
    async (stale) => {
      record = {
        ...structuredClone(EMPTY_ORGANIZATION_RECORD),
        discovered: [found],
      };
      await coordinator().assignmentsFetched("s3-config", {
        ...assignmentsOf(["210987654321", ["SessionWorkspaceReader"]]),
        ...stale,
      });
      expect(record.discovered).toEqual([found]);
    },
  );

  it("a later fetch with none removes its entry and leaves another connection's", async () => {
    record = {
      ...structuredClone(EMPTY_ORGANIZATION_RECORD),
      discovered: [elsewhere, found],
    };
    await coordinator().assignmentsFetched("s3-config", assignmentsOf());
    expect(record.discovered).toEqual([elsewhere]);
  });

  it("writes nothing when the fetch changes nothing", async () => {
    record = structuredClone(EMPTY_ORGANIZATION_RECORD);
    await coordinator().assignmentsFetched("s3-config", assignmentsOf());
    expect(calls).not.toContain("update");
    expect(record.discovered).toBeUndefined();
  });

  it("keeps discovered through FORGET, records the refusal, and clears it on setup", async () => {
    const applied = setupRecord(true);
    record = {
      ...applied,
      setup: { providerId: "s3-config", approved: true, location: found },
      discovered: [found],
    };
    const subject = coordinator();
    await subject.handle(request("ORGANIZATION_FORGET"));
    expect(record.setup).toBeNull();
    expect(record.discovered).toEqual([found]);
    expect(record.declined).toEqual([record.discovered?.[0]]);
    vi.mocked(readOrganization).mockResolvedValueOnce({
      status: "no-document",
      document: null,
    });
    await subject.handle(
      request("ORGANIZATION_SET_SETUP", {
        providerId: "s3-config",
        location: found,
      }),
    );
    expect(record.declined).toEqual([]);
    expect(record.discovered).toEqual([found]);
  });

  it("remembers what was stopped even when it is found only later", async () => {
    record = {
      ...setupRecord(true),
      setup: { providerId: "s3-config", approved: true, location: found },
    };
    const subject = coordinator();
    await subject.handle(request("ORGANIZATION_FORGET"));
    await subject.assignmentsFetched("s3-config", holder);
    expect(record.discovered).toEqual([found]);
    expect(record.declined).toEqual([found]);
  });

  it("keeps one refusal per bucket", async () => {
    record = structuredClone(EMPTY_ORGANIZATION_RECORD);
    const subject = coordinator();
    for (const location of [
      found,
      elsewhere,
      { ...found, rolePatterns: ["Session*"] },
    ])
      await subject.handle(request("ORGANIZATION_DECLINE", { location }));
    expect(record.declined).toEqual([
      elsewhere,
      { ...found, rolePatterns: ["Session*"] },
    ]);
  });
});

describe("check", () => {
  const checkRequest = (
    payload: { location: OrganizationLocation; providerId: string } = {
      location,
      providerId: "s3-config",
    },
  ): OrganizationCheckRequest =>
    ({
      protocolVersion: 1,
      requestId: "c1",
      type: "CHECK_ORGANIZATION",
      payload,
    }) as OrganizationCheckRequest;

  const readsAs = (byRole: Record<string, OrganizationReadOutcome>) =>
    vi.mocked(readOrganization).mockImplementation(
      async ({ location: target }) =>
        byRole[target.rolePatterns[0] ?? ""] ?? {
          status: "no-document",
          document: null,
        },
    );

  beforeEach(() => {
    vi.mocked(gateway.roleCredentialsAccess).mockResolvedValue({
      ok: true,
      region: "us-east-1",
      read: vi.fn(),
    } as unknown as RoleCredentialsAccess);
    providers = providerList(
      configEntry({
        awsDeployment: {
          kind: "identity-center",
          startUrl: "https://example.awsapps.com/start",
          oidcRegion: "us-east-1",
        },
      }),
    );
  });

  it("writes nothing and reads only the provider list", async () => {
    readsAs({ ConfigReader: validOutcome() });
    const before = structuredClone(record);
    const response = await coordinator().check(checkRequest());
    expect(response.ok).toBe(true);
    expect(calls.filter((call) => call !== "providers.read")).toEqual([]);
    expect(record).toEqual(before);
    expect(recordReads).toBe(0);
  });

  it("answers with the assigned roles read without the cache, once", async () => {
    readsAs({ ConfigReader: validOutcome() });
    await coordinator().check(checkRequest());
    expect(assignedCalls).toEqual([["s3-config", "111122223333"]]);
    expect(assignedFresh).toEqual([true]);
  });

  it("refuses a provider whose portal is not the location's", async () => {
    providers = providerList(
      configEntry({
        awsDeployment: {
          kind: "identity-center",
          startUrl: "https://other.awsapps.com/start",
          oidcRegion: "us-east-1",
        },
      }),
    );
    const response = await coordinator().check(checkRequest());
    expect(response).toEqual({
      protocolVersion: 1,
      requestId: "c1",
      ok: false,
      code: "PROVIDER_MISSING",
    });
    expect(readOrganization).not.toHaveBeenCalled();
  });

  it("reports not signed in apart from unreadable assignments", async () => {
    vi.mocked(gateway.roleCredentialsAccess).mockResolvedValue({
      ok: false,
      code: "NO_CONNECTION",
    });
    const response = await coordinator().check(checkRequest());
    expect(response).toMatchObject({ ok: false, code: "NOT_SIGNED_IN" });
    expect(assignedCalls).toEqual([]);
  });

  it("reports assignments that cannot be read apart from not signed in", async () => {
    assignedNow = null;
    readsAs({ ConfigReader: validOutcome() });
    const response = await coordinator().check(checkRequest());
    expect(response).toMatchObject({
      ok: false,
      code: "ASSIGNMENTS_UNREADABLE",
    });
    expect(readOrganization).not.toHaveBeenCalled();
  });

  it("lists the matches of each pattern in order", async () => {
    assignedNow = ["AdminAudit", "ConfigReader"];
    readsAs({ ConfigReader: validOutcome() });
    const response = await coordinator().check(
      checkRequest({
        location: { ...location, rolePatterns: ["Config*", "Admin*"] },
        providerId: "s3-config",
      }),
    );
    expect(response).toMatchObject({
      ok: true,
      check: {
        patterns: [
          { pattern: "Config*", matches: ["ConfigReader"] },
          { pattern: "Admin*", matches: ["AdminAudit"] },
        ],
      },
    });
  });

  it("selects the first matching pattern and still reports a role that cannot read", async () => {
    assignedNow = ["AdminAudit", "ConfigReader"];
    readsAs({
      ConfigReader: validOutcome(),
      AdminAudit: { status: "unreadable", document: null },
    });
    const response = await coordinator().check(
      checkRequest({
        location: { ...location, rolePatterns: ["ConfigReader", "Admin*"] },
        providerId: "s3-config",
      }),
    );
    expect(response).toMatchObject({
      ok: true,
      check: {
        selected: "resolved",
        selectedRole: "ConfigReader",
        reads: [
          { roleName: "ConfigReader", status: "valid" },
          { roleName: "AdminAudit", status: "unreadable" },
        ],
        document: D,
      },
    });
  });

  it("reports an ambiguous selection with no selected role", async () => {
    assignedNow = ["ConfigReader", "ConfigWriter"];
    readsAs({ ConfigReader: validOutcome(), ConfigWriter: validOutcome() });
    const response = await coordinator().check(
      checkRequest({
        location: { ...location, rolePatterns: ["Config*"] },
        providerId: "s3-config",
      }),
    );
    expect(response).toMatchObject({
      ok: true,
      check: { selected: "ambiguous", selectedRole: null, document: D },
    });
  });

  it("keeps reading the other roles when one read throws", async () => {
    assignedNow = ["ConfigReader", "ConfigWriter"];
    vi.mocked(readOrganization).mockImplementation(
      async ({ location: target }) => {
        if (target.rolePatterns[0] === "ConfigWriter")
          throw new Error("network");
        return validOutcome();
      },
    );
    const response = await coordinator().check(
      checkRequest({
        location: { ...location, rolePatterns: ["Config*"] },
        providerId: "s3-config",
      }),
    );
    expect(response).toMatchObject({
      ok: true,
      check: {
        reads: [
          { roleName: "ConfigReader", status: "valid" },
          { roleName: "ConfigWriter", status: "unreadable" },
        ],
      },
    });
  });

  it("tries at most ten roles and says so", async () => {
    assignedNow = Array.from(
      { length: 12 },
      (_, i) => `Role${String(i + 1).padStart(2, "0")}`,
    );
    readsAs({});
    const response = await coordinator().check(
      checkRequest({
        location: { ...location, rolePatterns: ["Role*"] },
        providerId: "s3-config",
      }),
    );
    expect(response).toMatchObject({
      ok: true,
      check: { truncated: true },
    });
    if (!response.ok) throw new Error("expected a check");
    expect(response.check.reads).toHaveLength(10);
    expect(response.check.patterns[0]?.matches).toHaveLength(12);
  });

  it("returns no document when the selected role has none", async () => {
    readsAs({ ConfigReader: { status: "no-document", document: null } });
    const response = await coordinator().check(checkRequest());
    expect(response).toMatchObject({
      ok: true,
      check: {
        selected: "resolved",
        selectedRole: "ConfigReader",
        reads: [{ roleName: "ConfigReader", status: "no-document" }],
        document: null,
      },
    });
  });
});
