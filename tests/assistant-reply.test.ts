import { describe, expect, it } from "vitest";

import {
  diffEffectiveConfiguration,
  planProviders,
  planSettings,
  type ProvidersPlan,
} from "../src/application/assistant-proposal";
import {
  buildAgentContextReply,
  buildAssistantPreviewReply,
} from "../src/application/assistant-reply";
import { resolveConfiguration } from "../src/domain/configuration";
import {
  buildEffectiveConfiguration,
  profileNamesOfIni,
  type EffectiveConfiguration,
} from "../src/domain/effective-configuration";
import { parseIni } from "../src/domain/ini";
import type { ProviderEntry } from "../src/domain/provider-integration";
import {
  DEFAULT_UI_SETTINGS,
  type UiSettings,
} from "../src/domain/ui-settings";
import type { ScriptSource } from "../src/domain/script";

const S = {
  added: "sentinel~added-profile",
  removed: "sentinel~removed-profile",
  kept: "sentinel~kept-profile",
  section: "sentinel~sso-section",
  value: "sentinel~value",
  unsafeKey: "sentinel~unsafe-key",
  message: "sentinel~diagnostic-message",
  diagnosticProfile: "sentinel~diagnostic-profile",
  diagnosticKey: "sentinel~diagnostic-key",
  detail: "sentinel~failure-detail",
  account: "111122223333",
  providerName: "sentinel~provider-name",
  bucket: "sentinel~provider-bucket",
  key: "sentinel~provider-key",
  startUrl: "sentinel~start-url",
  role: "sentinel~provider-role",
};

const PROVIDER: ProviderEntry = {
  id: "s3-sample1",
  name: S.providerName,
  kind: "s3",
  enabled: true,
  sources: ["identity-center", "s3"],
  region: "us-east-1",
  bucket: S.bucket,
  key: S.key,
  awsDeployment: {
    kind: "identity-center",
    startUrl: S.startUrl,
    oidcRegion: "us-east-1",
  },
  fetchIdentity: { kind: "assignment", accountId: S.account, roleName: S.role },
  derivedFrom: S.providerName,
};

const profile = (name: string, color: string): string =>
  [
    `[profile ${name}]`,
    `role_arn = arn:aws:iam::${S.account}:role/Reader`,
    `color = ${color}`,
    `display_name = ${S.value}`,
    `${S.unsafeKey} = ${S.value}`,
    "",
  ].join("\n");

const BASE = ["[profile base]", "aws_account_id = 000000000000", ""].join("\n");
const withBase = (body: string): string =>
  body.replace(/role_arn/g, "source_profile = base\nrole_arn") + BASE;

const BEFORE_INI = withBase(
  profile(S.removed, "336699") + profile(S.kept, "336699"),
);
const AFTER_INI = withBase(
  profile(S.added, "336699") + profile(S.kept, "cc0000"),
);
const MANUAL_INI = `${AFTER_INI}\n[sso-session ${S.section}]\nsso_start_url = https://${S.value}.example\n`;

const effectiveOf = (ini: string): EffectiveConfiguration =>
  buildEffectiveConfiguration({
    graph: resolveConfiguration(parseIni(ini, "tolerant")),
    contributions: [
      {
        sourceId: "manual",
        kind: "manual",
        profileNames: profileNamesOfIni(ini),
      },
    ],
  });

const manualSource: ScriptSource = {
  kind: "manual",
  providerId: "manual",
  providerName: S.value,
  revision: null,
  text: MANUAL_INI,
  profiles: null,
};

const failedInspection = {
  ok: false as const,
  diagnostics: [
    {
      severity: "error" as const,
      code: "PROFILE_UNUSABLE" as const,
      message: S.message,
      profile: S.diagnosticProfile,
      key: S.diagnosticKey,
      line: 7,
    },
  ],
};

const previewReplies = (includeValues: boolean) => {
  const delta = diffEffectiveConfiguration(
    effectiveOf(BEFORE_INI),
    effectiveOf(AFTER_INI),
  );
  const succeeded = buildAssistantPreviewReply({
    proposal: { manualIni: MANUAL_INI, script: "const pipeline = [];" },
    includeValues,
    manualIni: failedInspection,
    settings: null,
    providers: null,
    script: {
      ok: true,
      rawIni: AFTER_INI,
      graph: resolveConfiguration(parseIni(AFTER_INI, "tolerant")),
      sources: [manualSource],
    },
    delta,
  });
  const failed = buildAssistantPreviewReply({
    proposal: { script: "const pipeline = [];" },
    includeValues,
    manualIni: null,
    settings: null,
    providers: null,
    script: {
      ok: false,
      code: "SCRIPT_RESULT_INVALID",
      detail: S.detail,
    },
    delta: null,
  });
  return { succeeded, failed };
};

const contextReply = (
  includeValues: boolean,
  settings: UiSettings = DEFAULT_UI_SETTINGS,
) =>
  buildAgentContextReply({
    script: "const pipeline = [];",
    input: { sources: [manualSource], previousIni: BEFORE_INI },
    manualIni: MANUAL_INI,
    settings,
    providers: [PROVIDER],
    effective: effectiveOf(AFTER_INI),
    includeValues,
  });

const tagSettings: UiSettings = {
  ...DEFAULT_UI_SETTINGS,
  tagRules: [
    { tag: "zq-alpha", listed: "always", color: "#112233", priority: 3 },
    { tag: "zq-beta", listed: "search", priority: 7 },
    { tag: "zq.gamma_1", listed: "always" },
    { tag: "zq-delta", listed: "search", color: "#445566" },
  ],
};

const sentinels = Object.values(S);

describe("What the agent is told with the values left out", () => {
  it("carries no name, value, diagnostic text or failure detail in a preview", () => {
    const { succeeded, failed } = previewReplies(false);
    const text = JSON.stringify([succeeded, failed]);

    for (const sentinel of sentinels) expect(text).not.toContain(sentinel);
    expect(succeeded).toMatchObject({
      ok: false,
      includesValues: false,
      manualIni: {
        ok: false,
        diagnostics: [{ code: "PROFILE_UNUSABLE", severity: "error" }],
      },
      effective: {
        before: { profileCount: 3 },
        after: { profileCount: 3 },
        added: 1,
        removed: 1,
        changed: 1,
      },
    });
    expect(failed).toMatchObject({
      ok: false,
      script: {
        ok: false,
        code: "SCRIPT_RESULT_INVALID",
        detailWithheld: true,
      },
    });
  });

  it("carries only the shape of the manual and effective configuration in the context", () => {
    const reply = contextReply(false);
    const text = JSON.stringify(reply);

    for (const sentinel of sentinels) expect(text).not.toContain(sentinel);
    expect(reply.manualIni).toEqual({
      bytes: new TextEncoder().encode(MANUAL_INI).byteLength,
      sections: [
        {
          kind: "profile",
          count: 3,
          keys: [
            "aws_account_id",
            "color",
            "display_name",
            "role_arn",
            "source_profile",
          ],
          otherKeys: 1,
        },
        { kind: "sso-session", count: 1, keys: ["sso_start_url"] },
      ],
    });
    expect(reply.effective).toMatchObject({ profileCount: 3 });
  });

  it("sends the tag rules only as counts and leaves the other settings unchanged", () => {
    const reply = contextReply(false, tagSettings);
    const text = JSON.stringify(reply);
    const withoutTagRules = (settings: object) =>
      Object.fromEntries(
        Object.entries(settings).filter(([key]) => key !== "tagRules"),
      );

    for (const hidden of ["zq-alpha", "zq-beta", "zq.gamma_1", "zq-delta"])
      expect(text).not.toContain(hidden);
    expect(text).not.toContain("#112233");
    expect(text).not.toContain("#445566");

    const settings = reply.settings as unknown as Record<string, unknown>;
    expect(settings.tagRules).toEqual({
      count: 4,
      listed: { always: 2, search: 2 },
      withColor: 2,
      withPriority: 2,
    });
    expect(Object.keys(settings)).toEqual(Object.keys(tagSettings));
    expect(withoutTagRules(settings)).toEqual(withoutTagRules(tagSettings));
    expect(tagSettings.tagRules).toHaveLength(4);
  });

  it("gives only the size of a manual configuration that does not read as INI", () => {
    const text = `[profile ${S.kept}\n${S.value}`;
    const reply = buildAgentContextReply({
      script: "",
      input: null,
      manualIni: text,
      settings: DEFAULT_UI_SETTINGS,
      providers: null,
      effective: null,
      includeValues: false,
    });

    expect(JSON.stringify(reply)).not.toContain("sentinel~");
    expect(reply.manualIni).toEqual({
      bytes: new TextEncoder().encode(text).byteLength,
      readable: false,
    });
  });
});

describe("What the agent is told with the values included", () => {
  it("names the profiles, the changed fields and the diagnostics in a preview", () => {
    const { succeeded, failed } = previewReplies(true);

    expect(succeeded).toMatchObject({
      includesValues: true,
      manualIni: {
        diagnostics: [
          {
            message: S.message,
            profile: S.diagnosticProfile,
            key: S.diagnosticKey,
            line: 7,
          },
        ],
      },
      effective: {
        added: [S.added],
        removed: [S.removed],
        changed: [{ profileName: S.kept, keys: ["color"] }],
      },
    });
    expect(failed).toMatchObject({ script: { detail: S.detail } });
  });

  it("puts the manual configuration and the effective profiles in the context", () => {
    const reply = contextReply(true);

    expect(reply.manualIni).toEqual({ text: MANUAL_INI });
    expect(JSON.stringify(reply.effective)).toContain(S.kept);
  });

  it("keeps the tag rules with their names when the values are included", () => {
    const reply = contextReply(true, tagSettings);

    expect(reply.settings).toBe(tagSettings);
    expect(JSON.stringify(reply.settings)).toContain("zq.gamma_1");
  });
});

const settingsPlan = () =>
  planSettings(
    JSON.stringify({ renewBeforeMinutes: 5, theme: "dark" }),
    DEFAULT_UI_SETTINGS,
  );

const changedProviders: ProvidersPlan = {
  ok: true,
  providers: [{ ...PROVIDER, key: "sentinel~changed-key" }],
  added: [],
  removed: [],
  changed: [
    {
      id: PROVIDER.id,
      name: PROVIDER.name,
      changes: [
        { field: "key", before: PROVIDER.key, after: "sentinel~changed-key" },
      ],
    },
  ],
};

const previewWith = (includeValues: boolean, providers: ProvidersPlan) =>
  buildAssistantPreviewReply({
    proposal: { settings: "{}", providers: "[]" },
    includeValues,
    manualIni: null,
    settings: settingsPlan(),
    providers,
    script: {
      ok: false,
      code: "SCRIPT_RESULT_INVALID",
      detail: S.detail,
    },
    delta: null,
  });

describe("What the agent is told about the settings and the providers", () => {
  it("names only the changed fields and the counts of providers with the values left out", () => {
    const reply = previewWith(false, changedProviders);
    const text = JSON.stringify(reply);

    expect(reply.settings).toEqual({
      ok: true,
      changed: ["renewBeforeMinutes", "theme"],
    });
    expect(reply.providers).toEqual({
      ok: true,
      added: 0,
      removed: 0,
      changed: [{ fields: ["key"] }],
      effectiveChangesOnFetch: true,
    });
    for (const sentinel of sentinels) expect(text).not.toContain(sentinel);
    expect(text).not.toContain("dark");
  });

  it("names the changed providers and the settings with their values when the values are included", () => {
    const reply = previewWith(true, changedProviders);

    expect(reply.settings).toEqual({
      ok: true,
      changed: [
        { field: "renewBeforeMinutes", before: 10, after: 5 },
        { field: "theme", before: "system", after: "dark" },
      ],
    });
    expect(reply.providers).toEqual({
      ok: true,
      added: [],
      removed: [],
      changed: [{ id: "s3-sample1", name: S.providerName, fields: ["key"] }],
      effectiveChangesOnFetch: true,
    });
  });

  it("gives only the code when a provider plan cannot be made", () => {
    const reply = previewWith(true, planProviders("[]", null));

    expect(reply.ok).toBe(false);
    expect(reply.providers).toEqual({
      ok: false,
      code: "PROVIDERS_UNAVAILABLE",
    });
  });

  it("carries the providers without names, buckets, keys or accounts in the context when the values are off", () => {
    const reply = contextReply(false);
    const text = JSON.stringify(reply.providers);

    expect(reply.providers).toEqual([
      {
        id: "s3-sample1",
        kind: "s3",
        enabled: true,
        sources: ["identity-center", "s3"],
        fetchIdentity: "assignment",
        derivedFrom: true,
      },
    ]);
    for (const sentinel of [
      S.providerName,
      S.bucket,
      S.key,
      S.startUrl,
      S.role,
      S.account,
    ])
      expect(text).not.toContain(sentinel);
    expect(reply.settings).toEqual({
      ...DEFAULT_UI_SETTINGS,
      tagRules: {
        count: 0,
        listed: { always: 0, search: 0 },
        withColor: 0,
        withPriority: 0,
      },
    });
  });

  it("carries the whole provider entries in the context when the values are included", () => {
    const reply = contextReply(true);

    expect(reply.providers).toEqual([PROVIDER]);
  });

  it("gives each Identity Center provider only whether someone is signed in when the values are off", () => {
    const reply = buildAgentContextReply({
      script: "",
      input: null,
      manualIni: "",
      settings: DEFAULT_UI_SETTINGS,
      providers: [PROVIDER],
      providerSignedIn: {
        [PROVIDER.id]: {
          email: "user@example.com",
          name: "Example User",
          identityStoreUserId: "11111111-2222-3333-4444-555555555555",
        },
      },
      effective: null,
      includeValues: false,
    });
    const text = JSON.stringify(reply.providers);

    expect(reply.providers).toMatchObject([{ signedIn: { observed: true } }]);
    for (const leaked of ["user@example.com", "Example User", "11111111"])
      expect(text).not.toContain(leaked);
  });

  it("gives the name and the email, and null when nobody is signed in, when the values are included", () => {
    const build = (user: { email: string; name: string } | null) =>
      buildAgentContextReply({
        script: "",
        input: null,
        manualIni: "",
        providers: [PROVIDER],
        providerSignedIn: {
          [PROVIDER.id]:
            user === null ? null : { ...user, identityStoreUserId: "id-1" },
        },
        effective: null,
        includeValues: true,
      }).providers;

    expect(build({ email: "user@example.com", name: "Example User" })).toEqual([
      {
        ...PROVIDER,
        signedIn: { name: "Example User", email: "user@example.com" },
      },
    ]);
    expect(build(null)).toEqual([{ ...PROVIDER, signedIn: null }]);
  });

  it("leaves signedIn out of providers it has no Identity Center data for", () => {
    expect(contextReply(true).providers).toEqual([PROVIDER]);
    expect(JSON.stringify(contextReply(false).providers)).not.toContain(
      "signedIn",
    );
  });

  it("says the providers are unreadable without naming anything", () => {
    const reply = buildAgentContextReply({
      script: "",
      input: null,
      manualIni: "",
      settings: DEFAULT_UI_SETTINGS,
      providers: null,
      effective: null,
      includeValues: false,
    });

    expect(reply.providers).toEqual({ readable: false });
  });
});
