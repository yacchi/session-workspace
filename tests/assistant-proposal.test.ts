import { describe, expect, it } from "vitest";

import {
  adoptProposal,
  diffEffectiveConfiguration,
  parseAgentProposal,
  planProviders,
  planSettings,
  proposalItemFailures,
  providerAccessTargets,
  providersPlanNeedsConfirmation,
  type AdoptResult,
  type ProposalAdopters,
} from "../src/application/assistant-proposal";
import {
  EMPTY_EFFECTIVE_CONFIGURATION,
  type EffectiveConfiguration,
  type EffectiveProfile,
} from "../src/domain/effective-configuration";
import type { ProviderEntry } from "../src/domain/provider-integration";
import {
  DEFAULT_UI_SETTINGS,
  type UiSettings,
} from "../src/domain/ui-settings";

const profile = (
  profileName: string,
  overrides: Partial<EffectiveProfile> = {},
): EffectiveProfile => ({
  profileName,
  accountRef: "000000000000",
  roleName: "Reader",
  displayName: null,
  region: null,
  color: null,
  colorOrigin: { kind: "none" },
  priority: null,
  priorityOrigin: { kind: "none" },
  sourceProfileName: "base",
  role: "switchable",
  usable: true,
  arwAutoRenew: false,
  uses: 0,
  tags: [],
  accountName: null,
  origin: { kind: "manual", sourceIds: ["manual"] },
  reasons: [],
  ...overrides,
});

const configuration = (
  profiles: EffectiveProfile[],
): EffectiveConfiguration => ({
  ...EMPTY_EFFECTIVE_CONFIGURATION,
  profiles,
  usableCount: profiles.filter((entry) => entry.usable).length,
});

describe("The difference in the effective configuration", () => {
  it("names the added, removed and changed profiles and the fields that changed", () => {
    const delta = diffEffectiveConfiguration(
      configuration([
        profile("gone"),
        profile("same"),
        profile("recoloured", { color: "336699" }),
        profile("broken"),
        profile("retagged", { tags: ["a"] }),
      ]),
      configuration([
        profile("same", {
          origin: { kind: "provider", sourceIds: ["x"] },
          tags: [],
        }),
        profile("retagged", { tags: ["a", "b"] }),
        profile("recoloured", { color: "cc0000", region: "eu-west-1" }),
        profile("broken", { usable: false, reasons: [] }),
        profile("new"),
      ]),
    );

    expect(delta).toEqual({
      before: { profileCount: 5, usableCount: 5 },
      after: { profileCount: 5, usableCount: 4 },
      added: ["new"],
      removed: ["gone"],
      changed: [
        { profileName: "broken", keys: ["usable"] },
        { profileName: "recoloured", keys: ["region", "color"] },
        { profileName: "retagged", keys: ["tags"] },
      ],
    });
  });

  it("finds nothing between equal configurations", () => {
    const same = configuration([profile("a"), profile("b")]);

    expect(diffEffectiveConfiguration(same, same)).toMatchObject({
      added: [],
      removed: [],
      changed: [],
    });
  });
});

describe("Adopting a proposal", () => {
  const recording = (results: {
    manualIni?: AdoptResult;
    settings?: AdoptResult;
    providers?: AdoptResult;
    script?: AdoptResult;
  }) => {
    const calls: string[] = [];
    const adopters: ProposalAdopters = {
      manualIni: async (text) => {
        calls.push(`manualIni:${text}`);
        return results.manualIni ?? { ok: true };
      },
      settings: async (text) => {
        calls.push(`settings:${text}`);
        return results.settings ?? { ok: true };
      },
      providers: async (text) => {
        calls.push(`providers:${text}`);
        return results.providers ?? { ok: true };
      },
      script: async (text) => {
        calls.push(`script:${text}`);
        return results.script ?? { ok: true };
      },
    };
    return { adopters, calls };
  };

  it("adopts the manual configuration before the script", async () => {
    const { adopters, calls } = recording({});

    const outcomes = await adoptProposal(
      { script: "script", manualIni: "ini" },
      adopters,
    );

    expect(calls).toEqual(["manualIni:ini", "script:script"]);
    expect(outcomes).toEqual({
      manualIni: { status: "adopted" },
      script: { status: "adopted" },
    });
  });

  it("adopts the settings and the providers between the manual configuration and the script", async () => {
    const { adopters, calls } = recording({});

    const outcomes = await adoptProposal(
      {
        script: "script",
        providers: "[]",
        settings: "{}",
        manualIni: "ini",
      },
      adopters,
    );

    expect(calls).toEqual([
      "manualIni:ini",
      "settings:{}",
      "providers:[]",
      "script:script",
    ]);
    expect(Object.keys(outcomes)).toEqual([
      "manualIni",
      "settings",
      "providers",
      "script",
    ]);
  });

  it("skips the settings, the providers and the script once the manual configuration fails", async () => {
    const { adopters, calls } = recording({
      manualIni: { ok: false, reason: "NO_USABLE_PROFILE" },
    });

    const outcomes = await adoptProposal(
      {
        manualIni: "ini",
        settings: "{}",
        providers: "[]",
        script: "s",
      },
      adopters,
    );

    expect(calls).toEqual(["manualIni:ini"]);
    expect(outcomes).toEqual({
      manualIni: { status: "failed", reason: "NO_USABLE_PROFILE" },
      settings: { status: "skipped" },
      providers: { status: "skipped" },
      script: { status: "skipped" },
    });
  });

  it("fails a refused provider access without adopting the providers, and lets the others go on", async () => {
    const { adopters, calls } = recording({});

    const outcomes = await adoptProposal(
      { providers: "[]", settings: "{}", script: "s" },
      adopters,
      {
        providers: Promise.resolve({ ok: false, reason: "PERMISSION_DENIED" }),
      },
    );

    expect(calls).toEqual(["settings:{}", "script:s"]);
    expect(outcomes).toEqual({
      settings: { status: "adopted" },
      providers: { status: "failed", reason: "PERMISSION_DENIED" },
      script: { status: "adopted" },
    });
  });

  it("waits for an access gate that was started before the adoption and adopts the item once it is granted", async () => {
    const { adopters, calls } = recording({});

    const outcomes = await adoptProposal(
      { manualIni: "ini", providers: "[]" },
      adopters,
      { providers: Promise.resolve({ ok: true }) },
    );

    expect(calls).toEqual(["manualIni:ini", "providers:[]"]);
    expect(outcomes.providers).toEqual({ status: "adopted" });
  });

  it("does not adopt the script once the manual configuration fails", async () => {
    const { adopters, calls } = recording({
      manualIni: { ok: false, reason: "NO_USABLE_PROFILE" },
    });

    const outcomes = await adoptProposal(
      { manualIni: "ini", script: "script" },
      adopters,
    );

    expect(calls).toEqual(["manualIni:ini"]);
    expect(outcomes).toEqual({
      manualIni: { status: "failed", reason: "NO_USABLE_PROFILE" },
      script: { status: "skipped" },
    });
  });

  it("treats a throwing adopter as a failure", async () => {
    const { calls } = recording({});
    const outcomes = await adoptProposal(
      { manualIni: "ini", script: "script" },
      {
        manualIni: async () => {
          throw new Error("message failed");
        },
        settings: async () => ({ ok: true }),
        providers: async () => ({ ok: true }),
        script: async (text) => {
          calls.push(text);
          return { ok: true };
        },
      },
    );

    expect(calls).toEqual([]);
    expect(outcomes.manualIni).toMatchObject({ status: "failed" });
    expect(outcomes.script).toEqual({ status: "skipped" });
  });

  it("adopts a single item on its own", async () => {
    const { adopters, calls } = recording({});

    expect(await adoptProposal({ script: "script" }, adopters)).toEqual({
      script: { status: "adopted" },
    });
    expect(await adoptProposal({ manualIni: "" }, adopters)).toEqual({
      manualIni: { status: "adopted" },
    });
    expect(calls).toEqual(["script:script", "manualIni:"]);
  });

  it("reports a failed script after an adopted manual configuration", async () => {
    const { adopters } = recording({
      script: { ok: false, reason: "SCRIPT_NONDETERMINISTIC" },
    });

    expect(
      await adoptProposal({ manualIni: "ini", script: "s" }, adopters),
    ).toEqual({
      manualIni: { status: "adopted" },
      script: {
        status: "failed",
        reason: "SCRIPT_NONDETERMINISTIC",
      },
    });
  });
});

const PROVIDER: ProviderEntry = {
  id: "s3-aaaa1111",
  name: "Example reader",
  kind: "s3",
  enabled: true,
  sources: ["identity-center", "s3"],
  region: "us-east-1",
  bucket: "example-bucket",
  key: "acl-expanded.json",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://example-portal.awsapps.com/start",
    oidcRegion: "us-east-1",
  },
  fetchIdentity: {
    kind: "assignment",
    accountId: "111122223333",
    roleName: "ReaderRole",
  },
  derivedFrom: null,
};

const LOOPBACK: ProviderEntry = {
  id: "loopback-bbbb2222",
  name: "Local",
  kind: "loopback",
  enabled: false,
  endpoint: "http://127.0.0.1:8787/acl",
};

const providersText = (entries: unknown[]): string => JSON.stringify(entries);

const withoutKey = (entry: object, key: string): Record<string, unknown> => {
  const copy: Record<string, unknown> = { ...entry };
  delete copy[key];
  return copy;
};

const withoutDerived = (entry: ProviderEntry) =>
  withoutKey(entry, "derivedFrom");

describe("Reading the settings and the providers out of a proposal", () => {
  it("takes settings and providers as text next to the other items", () => {
    expect(
      parseAgentProposal(
        JSON.stringify({ settings: "{}", providers: "[]", manualIni: "x" }),
      ),
    ).toEqual({ settings: "{}", providers: "[]", manualIni: "x" });
  });

  it("rejects a settings or providers item that is not text", () => {
    expect(parseAgentProposal(JSON.stringify({ settings: {} }))).toBeNull();
    expect(parseAgentProposal(JSON.stringify({ providers: [] }))).toBeNull();
  });

  it("fails a settings item that is not a JSON object and a providers item that is not a JSON array", () => {
    expect(proposalItemFailures({ settings: "[1]" })).toEqual({
      settings: { ok: false, code: "SETTINGS_INVALID" },
    });
    expect(proposalItemFailures({ settings: "not json" })).toEqual({
      settings: { ok: false, code: "SETTINGS_INVALID" },
    });
    expect(proposalItemFailures({ providers: "{}" })).toEqual({
      providers: { ok: false, code: "PROVIDERS_INVALID" },
    });
    expect(proposalItemFailures({ providers: "[]" })).toBeNull();
  });
});

describe("Planning a settings change", () => {
  const current: UiSettings = DEFAULT_UI_SETTINGS;

  it("applies a partial change over the current settings and lists only the changed fields", () => {
    const plan = planSettings(
      JSON.stringify({ renewBeforeMinutes: 5, theme: "dark" }),
      current,
    );

    expect(plan).toMatchObject({
      ok: true,
      patch: { renewBeforeMinutes: 5, theme: "dark" },
      next: { ...current, renewBeforeMinutes: 5, theme: "dark" },
      changed: [
        { field: "renewBeforeMinutes", before: 10, after: 5 },
        { field: "theme", before: "system", after: "dark" },
      ],
    });
  });

  it("rejects a key that is not a setting, and the schema version", () => {
    expect(planSettings(JSON.stringify({ bogus: true }), current)).toEqual({
      ok: false,
      code: "SETTINGS_INVALID",
    });
    expect(planSettings(JSON.stringify({ schemaVersion: 1 }), current)).toEqual(
      { ok: false, code: "SETTINGS_INVALID" },
    );
    expect(planSettings(JSON.stringify({ toString: 1 }), current)).toEqual({
      ok: false,
      code: "SETTINGS_INVALID",
    });
  });

  it("rejects a value that the merged settings fail to validate", () => {
    for (const patch of [
      { renewBeforeMinutes: 61 },
      { renewBeforeMinutes: 0 },
      { renewalNoticeSeconds: 1.5 },
      { theme: "sepia" },
      { effectiveColumns: ["display"] },
      { consoleEnhancements: { headerTint: true } },
    ])
      expect(planSettings(JSON.stringify(patch), current).ok).toBe(false);
  });

  it("accepts an empty change as a valid change that changes nothing", () => {
    expect(planSettings("{}", current)).toMatchObject({
      ok: true,
      changed: [],
    });
  });

  it("rejects text that is not a JSON object", () => {
    expect(planSettings("[]", current)).toEqual({
      ok: false,
      code: "SETTINGS_INVALID",
    });
  });
});

describe("Planning a provider list", () => {
  const current: ProviderEntry[] = [PROVIDER, LOOPBACK];

  it("keeps a current entry when its id is given, and reports the fields that changed", () => {
    const plan = planProviders(
      providersText([
        { ...withoutDerived(PROVIDER), key: "acl-other.json" },
        withoutDerived(LOOPBACK),
      ]),
      current,
    );

    expect(plan).toMatchObject({
      ok: true,
      added: [],
      removed: [],
      changed: [
        {
          id: PROVIDER.id,
          name: PROVIDER.name,
          changes: [
            { field: "key", before: PROVIDER.key, after: "acl-other.json" },
          ],
        },
      ],
    });
  });

  it("gives an entry without an id a new id, and removes a current entry whose id is left out", () => {
    const plan = planProviders(
      providersText([
        withoutDerived(LOOPBACK),
        withoutKey(withoutDerived(PROVIDER), "id"),
      ]),
      [LOOPBACK],
    );
    expect(plan).toMatchObject({ ok: true });
    if (!plan.ok) return;
    expect(plan.added).toEqual([
      { id: plan.providers[1].id, name: PROVIDER.name },
    ]);
    expect(plan.providers[1].id).toMatch(/^s3-[a-z0-9]{8}$/);
    expect(plan.providers[1].id).not.toBe(LOOPBACK.id);
    expect(plan.removed).toEqual([]);

    const removal = planProviders(providersText([]), current);
    expect(removal).toMatchObject({
      ok: true,
      removed: [
        { id: PROVIDER.id, name: PROVIDER.name },
        { id: LOOPBACK.id, name: LOOPBACK.name },
      ],
    });
  });

  it("keeps the derivedFrom of a current entry whatever the proposal says, and sets null on a new one", () => {
    const derived: ProviderEntry = { ...PROVIDER, derivedFrom: "Idc source" };

    const kept = planProviders(
      providersText([
        { ...withoutDerived(PROVIDER), derivedFrom: "elsewhere" },
      ]),
      [derived],
    );
    expect(kept).toMatchObject({ ok: true });
    if (!kept.ok) return;
    expect(
      kept.providers[0].kind === "s3" && kept.providers[0].derivedFrom,
    ).toBe("Idc source");

    const added = planProviders(
      providersText([
        { ...withoutKey(PROVIDER, "id"), derivedFrom: "Idc source" },
      ]),
      [],
    );
    expect(added).toMatchObject({ ok: true });
    if (!added.ok) return;
    expect(
      added.providers[0].kind === "s3" && added.providers[0].derivedFrom,
    ).toBe(null);
  });

  it("keeps the sessionTags of a current entry whatever the proposal says, and gives a new one none", () => {
    const linked: ProviderEntry = {
      ...PROVIDER,
      derivedFrom: "Idc source",
      sessionTags: ["home"],
    };

    const other = planProviders(
      providersText([{ ...withoutDerived(PROVIDER), sessionTags: ["other"] }]),
      [linked],
    );
    expect(other).toMatchObject({ ok: true, changed: [] });
    if (!other.ok) return;
    expect(
      other.providers[0].kind === "s3" && other.providers[0].sessionTags,
    ).toEqual(["home"]);

    const removed = planProviders(providersText([withoutDerived(PROVIDER)]), [
      linked,
    ]);
    expect(removed).toMatchObject({ ok: true });
    if (!removed.ok) return;
    expect(
      removed.providers[0].kind === "s3" && removed.providers[0].sessionTags,
    ).toEqual(["home"]);

    const echoed = planProviders(
      providersText([{ ...withoutDerived(PROVIDER), sessionTags: ["home"] }]),
      [linked],
    );
    expect(echoed).toMatchObject({ ok: true, changed: [] });

    const empty = planProviders(
      providersText([{ ...withoutDerived(PROVIDER), sessionTags: ["x"] }]),
      [{ ...linked, sessionTags: [] }],
    );
    expect(empty).toMatchObject({ ok: true, changed: [] });
    if (!empty.ok) return;
    expect(
      empty.providers[0].kind === "s3" && empty.providers[0].sessionTags,
    ).toEqual([]);

    const added = planProviders(
      providersText([{ ...withoutKey(PROVIDER, "id"), sessionTags: ["x"] }]),
      [],
    );
    expect(added).toMatchObject({ ok: true });
    if (!added.ok) return;
    expect("sessionTags" in added.providers[0]).toBe(false);
  });

  it("rejects an id that is not a current entry, a repeated id, and an entry that does not validate", () => {
    expect(
      planProviders(
        providersText([{ ...withoutDerived(PROVIDER), id: "s3-unknown1" }]),
        current,
      ),
    ).toEqual({ ok: false, code: "PROVIDERS_INVALID" });
    expect(
      planProviders(
        providersText([withoutDerived(PROVIDER), withoutDerived(PROVIDER)]),
        current,
      ),
    ).toEqual({ ok: false, code: "PROVIDERS_INVALID" });
    expect(
      planProviders(
        providersText([{ ...withoutDerived(PROVIDER), bucket: "Bad_Bucket" }]),
        [],
      ),
    ).toEqual({ ok: false, code: "PROVIDERS_INVALID" });
    expect(planProviders("{}", current)).toEqual({
      ok: false,
      code: "PROVIDERS_INVALID",
    });
  });

  it("refuses more entries than the limit, and says it cannot plan while the providers are unread", () => {
    const many = Array.from({ length: 9 }, () => withoutDerived(LOOPBACK));
    expect(planProviders(providersText(many), [])).toEqual({
      ok: false,
      code: "PROVIDERS_TOO_MANY",
    });
    expect(planProviders(providersText([]), null)).toEqual({
      ok: false,
      code: "PROVIDERS_UNAVAILABLE",
    });
  });

  it("limits the list by the sync budget of the provider settings", () => {
    const entries = Array.from({ length: 8 }, () => ({
      ...withoutKey(PROVIDER, "id"),
      key: "k".repeat(1000),
    }));
    expect(planProviders(providersText(entries), [])).toEqual({
      ok: false,
      code: "PROVIDERS_OVER_BUDGET",
    });
  });

  it("names the S3 buckets and regions that the enabled-to-read providers need", () => {
    expect(
      providerAccessTargets([
        PROVIDER,
        LOOPBACK,
        { ...PROVIDER, sources: ["identity-center"] },
      ]),
    ).toEqual([{ bucket: "example-bucket", region: "us-east-1" }]);
  });
});

describe("Deciding whether a provider plan waits for the user", () => {
  const current: ProviderEntry[] = [PROVIDER, LOOPBACK];
  const plan = (entries: unknown[], existing: readonly ProviderEntry[]) => {
    const result = planProviders(providersText(entries), existing);
    if (!result.ok) throw new Error("plan failed");
    return result;
  };

  it("waits when a provider is removed", () => {
    expect(
      providersPlanNeedsConfirmation(plan([withoutDerived(PROVIDER)], current)),
    ).toBe(true);
  });

  it("waits when a provider is added, even with nothing else changed", () => {
    expect(
      providersPlanNeedsConfirmation(
        plan(
          [
            withoutDerived(PROVIDER),
            withoutDerived(LOOPBACK),
            withoutKey(withoutDerived(PROVIDER), "id"),
          ],
          current,
        ),
      ),
    ).toBe(true);
  });

  it.each([
    { key: "acl-other.json" },
    { bucket: "other-bucket" },
    { region: "eu-west-1" },
    { sources: ["s3"] },
    {
      awsDeployment: {
        kind: "identity-center",
        startUrl: "https://other-portal.awsapps.com/start",
        oidcRegion: "us-east-1",
      },
    },
  ])("waits when an existing provider's source changes: %j", (change) => {
    expect(
      providersPlanNeedsConfirmation(
        plan(
          [
            { ...withoutDerived(PROVIDER), ...change },
            withoutDerived(LOOPBACK),
          ],
          current,
        ),
      ),
    ).toBe(true);
  });

  it("waits when the endpoint of an existing loopback provider changes", () => {
    expect(
      providersPlanNeedsConfirmation(
        plan(
          [
            withoutDerived(PROVIDER),
            {
              ...withoutDerived(LOOPBACK),
              endpoint: "http://127.0.0.1:9999/acl",
            },
          ],
          current,
        ),
      ),
    ).toBe(true);
  });

  it("waits for an added provider even when an existing one only has a delegated change", () => {
    const result = plan(
      [
        { ...withoutDerived(PROVIDER), enabled: false },
        withoutDerived(LOOPBACK),
        withoutKey(withoutDerived(PROVIDER), "id"),
      ],
      current,
    );
    expect(result.changed.map((entry) => entry.id)).toEqual([PROVIDER.id]);
    expect(result.changed[0]?.changes.map((change) => change.field)).toEqual([
      "enabled",
    ]);
    expect(providersPlanNeedsConfirmation(result)).toBe(true);
  });

  it.each([
    { name: "Renamed" },
    { enabled: false },
    {
      fetchIdentity: {
        kind: "assignment",
        accountId: "111122223333",
        roleName: "OtherRole",
      },
    },
  ])("does not wait when only a delegated field changes: %j", (change) => {
    expect(
      providersPlanNeedsConfirmation(
        plan(
          [
            { ...withoutDerived(PROVIDER), ...change },
            withoutDerived(LOOPBACK),
          ],
          current,
        ),
      ),
    ).toBe(false);
  });

  it("does not wait when the list is unchanged", () => {
    expect(
      providersPlanNeedsConfirmation(
        plan([withoutDerived(PROVIDER), withoutDerived(LOOPBACK)], current),
      ),
    ).toBe(false);
  });
});
