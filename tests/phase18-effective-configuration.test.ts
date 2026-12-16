import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  providerSourceRefKey,
  type ProviderSourceRef,
} from "../src/domain/provider-integration";

import { createEffectiveProfileTable } from "../src/application/effective-configuration-section";
import { providerCopy } from "../src/application/provider-ui";
import {
  ScriptPreview,
  type ScriptPreviewInput,
} from "../src/application/script-preview";
import { createScriptPreviewPanel } from "../src/application/script-preview-panel";
import {
  ConfigurationService,
  type ActiveConfiguration,
  type ConfigurationRepository,
} from "../src/application/configuration-service";
import { resolveIni } from "../src/domain/configuration";
import { diagnostic } from "../src/domain/diagnostics";
import {
  buildEffectiveConfiguration,
  filterEffectiveProfiles,
  profileNamesOfIni,
  type EffectiveContribution,
  type EffectiveProfile,
} from "../src/domain/effective-configuration";
import { OPTIONS_SECTION_IDS } from "../src/domain/options-section";
import { ORGANIZATION_SETTINGS_OPEN } from "../src/domain/organization-gate";
import {
  readSourceProfiles,
  sha256Hex,
  type InstalledScript,
  type ScriptObjectSource,
  type ScriptSource,
} from "../src/domain/script";
import type {
  CachedScriptResult,
  StoredScriptSource,
} from "../src/domain/script-cache";
import type {
  ScriptAdapterResult,
  ScriptExecutor,
} from "../src/infrastructure/sandbox-script-adapter";
import type { ScriptCacheRepository } from "../src/infrastructure/script-cache-repository";
import type { ScriptRepository } from "../src/infrastructure/script-repository";
import { executeScriptRequest } from "../src/sandbox/script-runtime";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

// One contribution of one provider, in the terms the source collection is
// keyed by. Every payload these tests write is an S3 source of its provider.
const sourceRefOf = (providerId: string): ProviderSourceRef => ({
  providerId,
  providerName: "Test provider",
  sourceKind: "s3",
});

const asFake = (element: unknown): FakeElement => element as FakeElement;

const findById = (element: FakeElement, id: string): FakeElement | null => {
  if (element.id === id) return element;
  for (const child of element.children) {
    const found = findById(child, id);
    if (found) return found;
  }
  return null;
};

const textOf = (element: FakeElement): string =>
  [
    element.textContent ?? "",
    ...element.children.map((child) => textOf(child)),
  ].join(" ");

// A configuration made the way a real one is: a base profile, two profiles that
// two different providers published, one the manual configuration published,
// and one that exists only because a script invented it.
const MANUAL_INI = `
[profile shared-base]
aws_account_id = 000000000000
role_name = Bootstrap

[profile manual-admin]
source_profile = shared-base
role_arn = arn:aws:iam::111111111111:role/Admin
color = 336699
`;

const ALPHA_INI = `
[profile alpha-reader]
source_profile = shared-base
role_arn = arn:aws:iam::222222222222:role/Reader
`;

const BETA_INI = `
[profile beta-reader]
source_profile = shared-base
role_arn = arn:aws:iam::333333333333:role/Reader
`;

const MERGED_INI = `${MANUAL_INI}
${ALPHA_INI}
${BETA_INI}
[profile derived-admin]
source_profile = shared-base
role_arn = arn:aws:iam::444444444444:role/Derived

[profile broken]
source_profile = nowhere
role_arn = arn:aws:iam::555555555555:role/Broken
`;

const contributions = (): EffectiveContribution[] => [
  {
    sourceId: "manual",
    kind: "manual",
    profileNames: profileNamesOfIni(MANUAL_INI),
  },
  {
    sourceId: "s3-alpha000",
    kind: "provider",
    profileNames: profileNamesOfIni(ALPHA_INI),
  },
  {
    sourceId: "loopback-b0",
    kind: "provider",
    // Both this provider and the manual configuration name shared-base, which
    // is exactly the case a single answer would have to guess at.
    profileNames: [...profileNamesOfIni(BETA_INI), "shared-base"],
  },
];

// WHAT THE ACCOUNT IS CALLED, carried from the configuration to the row.
//
// It is the one value a script writes that has no other way of being
// seen: the tab group it names appears in the browser's own chrome, so a wrong
// one is noticed on the tab strip rather than in this table, which is the
// wrong order to find out.
describe("The account name in the effective view", () => {
  const built = (ini: string) =>
    buildEffectiveConfiguration({
      graph: resolveIni(ini, "tolerant"),
      revision: 1,
    }).profiles;

  it("shows what the configuration says the account is called", () => {
    const [profile] = built(
      "[named]\nrole_arn = arn:aws:iam::111111111111:role/R\n" +
        "aws_account_name = Acme-Reporting\n",
    );

    expect(profile.accountName).toBe("Acme-Reporting");
  });

  // Null rather than an empty string: the table says "no account name" in the
  // reader's own language, and it can only do that if it can tell the absence
  // of a name from a name that is blank.
  it("says nothing rather than nothing-shaped when the configuration does not", () => {
    const [profile] = built(
      "[unnamed]\nrole_arn = arn:aws:iam::111111111111:role/R\n",
    );

    expect(profile.accountName).toBeNull();
  });
});

const view = () =>
  buildEffectiveConfiguration({
    graph: resolveIni(MERGED_INI, "tolerant"),
    revision: 7,
    contributions: contributions(),
    rejections: [
      diagnostic(
        "PROFILE_REFERENCE_MISSING",
        "Referenced profile is missing.",
        "broken",
        "source_profile",
      ),
    ],
  });

const profileOf = (name: string): EffectiveProfile => {
  const found = view().profiles.find((profile) => profile.profileName === name);
  if (!found) throw new Error(`missing profile ${name}`);
  return found;
};

describe("the effective configuration", () => {
  it("is a section of its own, after the three things that produce it", () => {
    expect(OPTIONS_SECTION_IDS).toEqual([
      "appearance",
      "session",
      "providers",
      "manual",
      "script",
      "assistant",
      "effective",
      "tags",
      "storage",
      ...(ORGANIZATION_SETTINGS_OPEN ? ["organization"] : []),
      "diagnostics",
    ]);
  });

  it("lists the profiles of several providers and of the manual configuration with their origin", () => {
    const result = view();

    expect(result.revision).toBe(7);
    expect(result.profiles.map((profile) => profile.profileName)).toEqual([
      "alpha-reader",
      "beta-reader",
      "broken",
      "derived-admin",
      "manual-admin",
      "shared-base",
    ]);
    expect(profileOf("manual-admin").origin).toEqual({
      kind: "manual",
      sourceIds: ["manual"],
    });
    expect(profileOf("alpha-reader").origin).toEqual({
      kind: "provider",
      sourceIds: ["s3-alpha000"],
    });
    expect(profileOf("beta-reader").origin).toEqual({
      kind: "provider",
      sourceIds: ["loopback-b0"],
    });
    // Named by two inputs: which of them won is not knowable here, so both are
    // reported rather than one being picked.
    expect(profileOf("shared-base").origin).toEqual({
      kind: "multiple",
      sourceIds: ["manual", "loopback-b0"],
    });
    // Named by nothing: the script produced it.
    expect(profileOf("derived-admin").origin).toEqual({
      kind: "derived",
      sourceIds: [],
    });
  });

  it("does not call one provider several providers because it contributed twice", () => {
    // A provider holding two sources contributes once per source, and a
    // script that writes sws_source adds another under the same id. All
    // of them are the same provider, and the reader was shown
    // "several providers: X, X" for a list holding exactly one.
    const twice = buildEffectiveConfiguration({
      graph: resolveIni(MERGED_INI, "tolerant"),
      revision: 7,
      contributions: [
        ...contributions(),
        {
          sourceId: "loopback-b0",
          kind: "provider",
          profileNames: ["beta-reader"],
        },
      ],
    });
    const beta = twice.profiles.find(
      (profile) => profile.profileName === "beta-reader",
    );
    expect(beta?.origin).toEqual({
      kind: "provider",
      sourceIds: ["loopback-b0"],
    });

    // Two genuinely different inputs are still reported as several.
    const shared = twice.profiles.find(
      (profile) => profile.profileName === "shared-base",
    );
    expect(shared?.origin).toEqual({
      kind: "multiple",
      sourceIds: ["manual", "loopback-b0"],
    });
  });

  it("carries the per-profile detail a switch is made from", () => {
    const admin = profileOf("manual-admin");

    expect(admin.accountRef).toBe("111111111111");
    expect(admin.roleName).toBe("Admin");
    expect(admin.color).toBe("#336699");
    expect(admin.usable).toBe(true);
    expect(admin.role).toBe("switchable");
    expect(admin.sourceProfileName).toBe("shared-base");
    // A base is not a defect: it is referenced as a source and has no target
    // role of its own.
    expect(profileOf("shared-base").role).toBe("base");
  });

  it("makes an unusable profile explain itself where it is listed", () => {
    const broken = profileOf("broken");

    expect(broken.usable).toBe(false);
    expect(broken.reasons.map((reason) => reason.code)).toContain(
      "PROFILE_REFERENCE_MISSING",
    );
    expect(broken.reasons.map((reason) => reason.code)).toContain(
      "PROFILE_UNUSABLE",
    );
    // The rejection diagnostic that names the profile is folded into the row
    // and is not repeated as a configuration-level line.
    expect(
      view().diagnostics.filter((item) => item.profile === "broken"),
    ).toEqual([]);
  });

  it("reports the absence of an active configuration rather than an empty table", () => {
    const empty = buildEffectiveConfiguration({ graph: null });

    expect(empty.profiles).toEqual([]);
    expect(empty.switchable).toBe(false);
    expect(empty.revision).toBeNull();
  });

  it("finds one profile among many by every word of the query", () => {
    const profiles = view().profiles;

    expect(
      filterEffectiveProfiles(profiles, "reader").map((p) => p.profileName),
    ).toEqual(["alpha-reader", "beta-reader"]);
    expect(
      filterEffectiveProfiles(profiles, "reader 222222222222").map(
        (p) => p.profileName,
      ),
    ).toEqual(["alpha-reader"]);
    expect(
      filterEffectiveProfiles(profiles, "loopback-b0").map(
        (p) => p.profileName,
      ),
    ).toEqual(["beta-reader", "shared-base"]);
    expect(filterEffectiveProfiles(profiles, "  ")).toHaveLength(
      profiles.length,
    );
  });
});

describe("the effective configuration table", () => {
  beforeEach(() => installFakeDocument());
  afterEach(() => removeFakeDocument());

  const table = () =>
    createEffectiveProfileTable({
      locale: "en",
      idPrefix: "effective-configuration",
      sourceLabel: (sourceId) =>
        ({ manual: "Manual", "s3-alpha000": "Alpha", "loopback-b0": "Beta" })[
          sourceId
        ] ?? sourceId,
    });

  it("renders one row per profile with its origin and its reasons", () => {
    const rendered = table();
    rendered.render(view());
    const rows = findById(
      asFake(rendered.element),
      "effective-configuration-rows",
    );

    expect(rows?.children).toHaveLength(6);
    const brokenRow = rows?.children.find((row) =>
      textOf(row).includes("broken"),
    );
    expect(textOf(brokenRow as FakeElement)).toContain("Not usable");
    expect(textOf(brokenRow as FakeElement)).toContain(
      "PROFILE_REFERENCE_MISSING",
    );
    const alphaRow = rows?.children.find((row) =>
      textOf(row).includes("alpha-reader"),
    );
    expect(textOf(alphaRow as FakeElement)).toContain("Alpha");
    const derivedRow = rows?.children.find((row) =>
      textOf(row).includes("derived-admin"),
    );
    expect(textOf(derivedRow as FakeElement)).toContain(
      providerCopy("en").effectiveOriginDerived,
    );
  });

  it("states the counts and the revision in its summary, and no mode", () => {
    const rendered = table();
    const view = buildEffectiveConfiguration({
      graph: resolveIni(
        `[profile entry]
aws_account_id = 111111111111
role_name = Admin
`,
        "tolerant",
      ),
      revision: 9,
    });
    rendered.render(view);

    const summary = findById(
      asFake(rendered.element),
      "effective-configuration-summary",
    );
    const copy = providerCopy("en");
    expect(summary?.textContent).toBe(
      [
        copy.effectiveSummary(
          String(view.usableCount),
          String(view.profiles.length),
        ),
        copy.effectiveRevision("9"),
      ].join(" · "),
    );
  });

  // An empty log is a bordered, sunken box with nothing in it — a frame the
  // reader is left to wonder about, under a table that already ended.
  it("does not leave an empty diagnostics box under the table", () => {
    const rendered = table();
    rendered.render(
      buildEffectiveConfiguration({
        graph: resolveIni(
          `[profile entry]
aws_account_id = 111111111111
role_name = Admin
`,
          "tolerant",
        ),
        revision: 1,
      }),
    );

    const root = asFake(rendered.element);
    expect(findById(root, "effective-configuration-diagnostics")?.hidden).toBe(
      true,
    );
  });

  it("keeps a large configuration renderable and searchable", () => {
    const many = `[profile base]
aws_account_id = 000000000000
role_name = Bootstrap
${Array.from(
  { length: 400 },
  (_unused, index) => `
[profile role-${String(index).padStart(3, "0")}]
source_profile = base
role_arn = arn:aws:iam::${String(index).padStart(12, "0")}:role/Reader`,
).join("\n")}
`;
    const rendered = table();
    rendered.render(
      buildEffectiveConfiguration({
        graph: resolveIni(many, "tolerant"),
        revision: 1,
      }),
    );
    const root = asFake(rendered.element);
    const rows = findById(root, "effective-configuration-rows")!;

    // Every profile is in the DOM. These rows come from a configuration
    // already on this machine — no request is made to draw them — so paging
    // them bought nothing and cost a reader who scrolls to the bottom of what
    // looks like the whole list and finds it was not.
    expect(rows.children).toHaveLength(401);
    expect(findById(root, "effective-configuration-more")).toBeNull();

    const filter = findById(root, "effective-configuration-filter")!;
    filter.value = "role-042";
    filter.dispatch("input");
    expect(rows.children).toHaveLength(1);
    expect(textOf(rows.children[0])).toContain("role-042");

    filter.value = "no-such-profile";
    filter.dispatch("input");
    expect(rows.children).toHaveLength(0);
    expect(findById(root, "effective-configuration-empty")!.textContent).toBe(
      providerCopy("en").effectiveFilterEmpty,
    );
  });
});

// A fake for the one thing a preview is allowed to touch: the sandbox.
class RecordingExecutor implements ScriptExecutor {
  readonly runs: Array<{
    functionSource: string;
    sources: ScriptSource[];
    previousIni: string;
  }> = [];

  constructor(private readonly answer: ScriptAdapterResult) {}

  validateSyntax(): Promise<ScriptAdapterResult> {
    throw new Error("a preview never validates on its own");
  }

  inspect(): Promise<ScriptAdapterResult> {
    throw new Error("a preview never inspects");
  }

  run(input: {
    functionSource: string;
    sources: ScriptSource[];
    previousIni: string;
  }): Promise<ScriptAdapterResult> {
    this.runs.push(input);
    return Promise.resolve(this.answer);
  }
}

// In-memory stand-ins for the three stores a preview must not write to. They
// count their writes, so "nothing was written" is asserted rather than assumed.
class MemoryScriptRepository implements ScriptRepository {
  writes = 0;

  constructor(public installed: InstalledScript | null) {}

  read(): Promise<InstalledScript | null> {
    return Promise.resolve(
      this.installed ? structuredClone(this.installed) : null,
    );
  }

  async clear(): Promise<void> {
    this.writes += 1;
    this.installed = null;
  }

  write(value: InstalledScript): Promise<void> {
    this.writes += 1;
    this.installed = structuredClone(value);
    return Promise.resolve();
  }
}

class MemoryScriptCache implements ScriptCacheRepository {
  writes = 0;
  private readonly stored = new Map<string, StoredScriptSource>();
  private cached: CachedScriptResult | null = null;

  readSource(ref: ProviderSourceRef): Promise<StoredScriptSource | null> {
    return Promise.resolve(
      structuredClone(this.stored.get(providerSourceRefKey(ref))) ?? null,
    );
  }

  readSources(
    refs: readonly ProviderSourceRef[],
  ): Promise<StoredScriptSource[]> {
    return Promise.resolve(
      refs
        .map((ref) => this.stored.get(providerSourceRefKey(ref)))
        .filter((entry): entry is StoredScriptSource => Boolean(entry))
        .map((entry) => structuredClone(entry)),
    );
  }

  writeSource(value: StoredScriptSource): Promise<void> {
    this.writes += 1;
    this.stored.set(
      `${value.providerId}:${value.identity.kind}`,
      structuredClone(value),
    );
    return Promise.resolve();
  }

  removeSource(providerId: string): Promise<void> {
    this.writes += 1;
    for (const [key, entry] of [...this.stored])
      if (entry.providerId === providerId) this.stored.delete(key);
    return Promise.resolve();
  }

  retainSources(refs: readonly ProviderSourceRef[]): Promise<void> {
    this.writes += 1;
    const keep = new Set(refs.map(providerSourceRefKey));
    for (const key of [...this.stored.keys()])
      if (!keep.has(key)) this.stored.delete(key);
    return Promise.resolve();
  }

  readCache(): Promise<CachedScriptResult | null> {
    return Promise.resolve(this.cached ? structuredClone(this.cached) : null);
  }

  writeCache(value: CachedScriptResult): Promise<void> {
    this.writes += 1;
    this.cached = structuredClone(value);
    return Promise.resolve();
  }

  clearCache(): Promise<void> {
    this.writes += 1;
    this.cached = null;
    return Promise.resolve();
  }

  clear(): Promise<void> {
    this.writes += 1;
    this.stored.clear();
    this.cached = null;
    return Promise.resolve();
  }
}

class MemoryConfigurationRepository implements ConfigurationRepository {
  writes = 0;
  private value: ActiveConfiguration | null = null;

  read(): Promise<ActiveConfiguration | null> {
    return Promise.resolve(this.value ? structuredClone(this.value) : null);
  }

  write(value: ActiveConfiguration): Promise<void> {
    this.writes += 1;
    this.value = structuredClone(value);
    return Promise.resolve();
  }
}

const previewInput = (): ScriptPreviewInput => ({
  sources: [
    {
      providerId: "s3-alpha000",
      providerName: "Test provider",
      kind: "s3" as const,
      identity: { region: "us-east-1", bucket: "alpha", key: "config.json" },
      revision: "etag-1",
      text: '{"roles":[]}',
      profiles: null,
    },
  ],
  previousIni: MANUAL_INI,
});

describe("the save-free script preview", () => {
  it("runs the editor's contents against the real sources and leaves every stored thing alone", async () => {
    const executor = new RecordingExecutor({
      ok: true,
      kind: "output",
      output: MERGED_INI,
    });
    // The live state of a machine that has already fetched, transformed and
    // activated once. A preview may read all of it and write none of it.
    const script = new MemoryScriptRepository({
      schemaVersion: 1,
      source: "const pipeline = [(p, c) => c.sources[0].text];",
      sha256: await sha256Hex(
        "const pipeline = [(p, c) => c.sources[0].text];",
      ),
      installedAt: 1_753_574_400_000,
      validationRevision: 3,
    });
    const cache = new MemoryScriptCache();
    await cache.writeSource({
      schemaVersion: 1,
      providerId: "s3-alpha000",
      providerName: "Test provider",
      // A stored record carries no kind of its own: what this payload is lives
      // inside the identity the provider stamped on it.
      identity: {
        kind: "s3",
        region: "us-east-1",
        bucket: "alpha",
        key: "config.json",
      },
      sourceRevision: "etag-1",
      sourceText: '{"roles":[]}',
      fetchedAt: 1_753_574_400_000,
    });
    await cache.writeCache({
      schemaVersion: 1,
      providerId: "s3-alpha000",
      sourcesRevision: "revision-1",
      scriptSha256: script.installed!.sha256,
      rawIni: MANUAL_INI,
      expectationFailures: null,
      runAt: 1_753_574_400_000,
      staleSince: null,
      lastFailureCode: null,
    });
    // The fixture is in place; from here every write is one the preview made.
    cache.writes = 0;
    const configuration = new MemoryConfigurationRepository();
    await new ConfigurationService(configuration).activateManual(MANUAL_INI);
    const before = {
      script: await script.read(),
      cache: await cache.readCache(),
      sources: await cache.readSources([sourceRefOf("s3-alpha000")]),
      active: await configuration.read(),
      writes: configuration.writes,
    };
    // Wired the way the page wires it: the payloads this machine already holds
    // and the configuration already active, both read and neither written.
    const preview = new ScriptPreview(executor, {
      read: async () => ({
        sources: (await cache.readSources([sourceRefOf("s3-alpha000")])).map(
          (source): ScriptObjectSource => {
            // The fixture above wrote one S3 payload, so anything else here is
            // this test having lied to itself rather than a case to handle.
            if (source.identity.kind !== "s3") {
              throw new Error(`unexpected stored source ${source.providerId}`);
            }
            return {
              providerId: source.providerId,
              providerName: source.providerName,
              kind: "s3",
              identity: {
                region: source.identity.region,
                bucket: source.identity.bucket,
                key: source.identity.key,
              },
              revision: source.sourceRevision,
              text: source.sourceText,
              profiles: readSourceProfiles(source.sourceText).profiles,
            };
          },
        ),
        previousIni: (await configuration.read())?.rawIni ?? "",
      }),
    });

    const result = await preview.run(
      "(sources) => 'EDITED ' + sources[0].text",
    );

    expect(result.ok).toBe(true);
    // The text that ran is the editor's, and the payload it saw is the real
    // one, not the sanitized sample the save path uses.
    expect(executor.runs).toHaveLength(1);
    expect(executor.runs[0].functionSource).toBe(
      "(sources) => 'EDITED ' + sources[0].text",
    );
    const seen = executor.runs[0].sources[0];
    if (!("text" in seen)) {
      throw new Error("the preview was handed the wrong kind of source");
    }
    expect(seen.text).toBe('{"roles":[]}');
    expect(executor.runs[0].previousIni).toBe(MANUAL_INI);
    // The installed script is untouched: previewing is not installing.
    expect(await script.read()).toEqual(before.script);
    expect(script.writes).toBe(0);
    // The script cache is untouched, so the next real script is
    // still answered from the entry the last fetch produced.
    expect(await cache.readCache()).toEqual(before.cache);
    expect(await cache.readSources([sourceRefOf("s3-alpha000")])).toEqual(
      before.sources,
    );
    expect(cache.writes).toBe(0);
    // The active configuration is untouched, and nothing was activated.
    expect(await configuration.read()).toEqual(before.active);
    expect(configuration.writes).toBe(before.writes);
    if (!result.ok) throw new Error("unreachable");
    expect(
      buildEffectiveConfiguration({
        graph: result.graph,
        contributions: contributions(),
      }).profiles.map((profile) => profile.profileName),
    ).toContain("derived-admin");
  });

  it("reports the failure code together with what the sandbox said", async () => {
    const executor = new RecordingExecutor({
      ok: false,
      code: "SCRIPT_RESULT_INVALID",
      detail: "TypeError: sources[0].rows is not a function",
    });
    const preview = new ScriptPreview(executor, {
      read: () => Promise.resolve(previewInput()),
    });

    const result = await preview.run("(sources) => sources[0].rows()");

    expect(result).toEqual({
      ok: false,
      code: "SCRIPT_RESULT_INVALID",
      detail: "TypeError: sources[0].rows is not a function",
    });
  });

  it("refuses to run when this machine holds no payload, rather than inventing one", async () => {
    const executor = new RecordingExecutor({
      ok: true,
      kind: "output",
      output: MERGED_INI,
    });
    const preview = new ScriptPreview(executor, {
      read: () => Promise.resolve({ sources: [], previousIni: "" }),
    });

    const result = await preview.run("(sources) => ''");

    expect(result).toEqual({
      ok: false,
      code: "SCRIPT_SOURCE_MISSING",
      detail: null,
    });
    expect(executor.runs).toEqual([]);
  });

  // THE PREVIEW ASKS FOR A CAP, and the table only caps when asked.
  //
  // Measured 2026-08-05: a real catalogue drew 1519 rows here, before anybody
  // had typed anything into the filter. The cap lives in the table; whether
  // this panel asks for one is a separate fact, and it is this one.
  it("does not pour a whole catalogue onto the page", async () => {
    installFakeDocument();
    try {
      const profiles = Array.from({ length: 60 }, (_unused, index) => ({
        profileName: `profile-${String(index).padStart(3, "0")}`,
        accountRef: "222222222222",
        roleName: "Role",
        displayName: null,
        sourceProfileName: null,
        region: null,
        color: null,
        colorOrigin: { kind: "none" },
        priority: null,
        priorityOrigin: { kind: "none" },
        tags: [],
        role: "target",
        usable: true,
        reasons: [],
        origin: { kind: "derived", sourceIds: ["s3-alpha000"] },
      })) as unknown as EffectiveProfile[];
      const panel = createScriptPreviewPanel({
        locale: "en",
        sourceLabel: (sourceId) => sourceId,
        run: () =>
          Promise.resolve({
            result: {
              ok: true,
              rawIni: "",
              graph: { profilesByName: {} } as never,
              sources: [],
            },
            view: {
              profiles,
              usableCount: profiles.length,
              revision: null,
              switchable: true,
              diagnostics: [],
            } as never,
          }),
      });
      await panel.run();
      const root = asFake(panel.element);
      const drawn = root
        .querySelectorAll("tr")
        .filter((row) => row.children.some((cell) => cell.tagName === "td"));

      expect(drawn.length).toBeLessThan(profiles.length);
      expect(findById(root, "provider-script-try-show-all")!.hidden).toBe(
        false,
      );
    } finally {
      removeFakeDocument();
    }
  });

  it("names the reason and the sandbox's own words on the page", async () => {
    installFakeDocument();
    try {
      const panel = createScriptPreviewPanel({
        locale: "en",
        sourceLabel: (sourceId) => sourceId,
        run: () =>
          Promise.resolve({
            result: {
              ok: false,
              code: "SCRIPT_TIMEOUT",
              detail: null,
            },
            view: null,
          }),
      });
      await panel.run();
      const root = asFake(panel.element);
      const text = providerCopy("en");

      // The notice is rendered on a failure too: "did that save anything?" is
      // never left to the reader.
      const notice = findById(root, "provider-script-try-notice")!;
      expect(notice.hidden).toBe(false);
      expect(notice.textContent).toBe(text.previewNotSaved);
      const reason = findById(root, "provider-script-try-reason")!;
      expect(reason.textContent).toContain("SCRIPT_TIMEOUT");
      expect(reason.textContent).toContain(
        text.scriptFailureNames.SCRIPT_TIMEOUT,
      );
      expect(findById(root, "provider-script-try-detail")!.textContent).toBe(
        text.previewNoDetail,
      );
      expect(findById(root, "provider-script-try-status")!.textContent).toBe(
        text.previewFailed,
      );
    } finally {
      removeFakeDocument();
    }
  });
});

describe("the sandbox's failure detail", () => {
  const request = (functionSource: string) => ({
    protocolVersion: 1 as const,
    nonce: "0123456789abcdef0123",
    type: "RUN_SCRIPT" as const,
    payload: {
      functionSource,
      sources: [
        {
          providerId: "s3-alpha000",
          providerName: "Test provider",
          kind: "s3" as const,
          identity: { region: "us-east-1", bucket: "b", key: "k" },
          revision: null,
          text: "{}",
          profiles: null,
        },
      ],
      previousIni: "",
    },
  });

  it("carries the thrown error out of the sandbox", async () => {
    const response = await executeScriptRequest(
      request("const pipeline = [(p, c) => c.sources[0].missing()];"),
    );

    expect(response.payload.kind).toBe("failure");
    if (response.payload.kind !== "failure") throw new Error("unreachable");
    expect(response.payload.code).toBe("SCRIPT_RESULT_INVALID");
    expect(response.payload.detail).toContain("TypeError");
  });

  it("carries the syntax error of a script that will not compile", async () => {
    const response = await executeScriptRequest(
      request("function convert( { return 1"),
    );

    expect(response.payload.kind).toBe("failure");
    if (response.payload.kind !== "failure") throw new Error("unreachable");
    expect(response.payload.code).toBe("SCRIPT_SYNTAX_INVALID");
    expect(response.payload.detail).toBeTruthy();
    // One line, printable, and bounded: it is text an untrusted script decides.
    expect(response.payload.detail).not.toContain("\n");
  });
});

// ONE ACTION, ONE ROW.
//
// The trial is the first half of saving — the save is not pressable until one
// has succeeded — so the page puts its button beside Save. The panel hands the
// button over rather than drawing it in a block of its own, which is what made
// two halves of one action look like two features (reported 2026-08-05).
describe("Where the trial button lives", () => {
  it("is handed over, and is not left inside the panel", () => {
    installFakeDocument();
    try {
      const panel = createScriptPreviewPanel({
        locale: "en",
        sourceLabel: (sourceId) => sourceId,
        run: () =>
          Promise.resolve({
            result: { ok: false, code: "SCRIPT_TIMEOUT", detail: null },
            view: null,
          }),
      });

      expect(panel.runButton.id).toBe("provider-script-try");
      const inside = asFake(panel.element)
        .querySelectorAll("button")
        .filter((button) => button.id === "provider-script-try");
      expect(inside).toHaveLength(0);
    } finally {
      removeFakeDocument();
    }
  });
});
