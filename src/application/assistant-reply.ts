import type { Diagnostic } from "../domain/diagnostics";
import type { EffectiveConfiguration } from "../domain/effective-configuration";
import type { IdentityCenterBase } from "../domain/console-federation";
import type { SignedInUser } from "../domain/identity-center-authorization";
import { SESSION_INI_KEYS } from "../domain/identity-center-from-config";
import { parseIni, type ParsedIni } from "../domain/ini";
import { S3_SOURCE_INI_KEYS } from "../domain/s3-configuration";
import type { ScriptSource } from "../domain/script";
import { scriptTypesPathOf, scriptTypesSourceOf } from "../domain/script-types";
import type { ProviderEntry } from "../domain/provider-integration";
import {
  AWS_PROJECTS_INI_KEY,
  CONSOLE_ENHANCEMENT_INI_KEYS,
  SETTINGS_INI_KEYS,
  TAG_RULE_INI_KEYS,
} from "../domain/settings-ini";
import type { UiSettings } from "../domain/ui-settings";
import {
  effectiveDeltaReply,
  type AgentProposal,
  type EffectiveDelta,
} from "./assistant-proposal";
import type { ConfigurationInspection } from "./configuration-service";
import type { ScriptInspectionResult } from "./script-inspection";
import type { EffectiveProfileFields } from "../shared/script-messages";
import { splitKeyNames } from "./assistant-key-names";
import {
  cut,
  MAX_AI_MESSAGE_SCRIPT_CHARS,
  MAX_AI_MESSAGE_VALUES_CHARS,
  renderScriptAiInput,
} from "./script-ai-message";
import type { ScriptPreviewResult } from "./script-preview";

export const MAX_AGENT_EFFECTIVE_PROFILES = 300;

const EFFECTIVE_SHAPE_FIELDS = [
  "displayName",
  "region",
  "color",
  "sourceProfileName",
  "accountName",
  "tags",
] as const;

const byteLength = (text: string): number =>
  new TextEncoder().encode(text).byteLength;

const keyNamesOf = (
  records: ReadonlyArray<Readonly<Record<string, string>>>,
) => {
  const { known, otherCount } = splitKeyNames(
    records.flatMap((values) => Object.keys(values)),
  );
  return { keys: known, ...(otherCount > 0 ? { otherKeys: otherCount } : {}) };
};

const keyNamesWithCounts = (profiles: ParsedIni["profiles"]) => {
  const counts = new Map<string, number>();
  for (const profile of profiles)
    for (const key of Object.keys(profile.values))
      counts.set(key, (counts.get(key) ?? 0) + 1);
  const { known, otherCount } = splitKeyNames(counts.keys());
  return {
    keys: known.map((name) => ({ name, profiles: counts.get(name) ?? 0 })),
    ...(otherCount > 0 ? { otherKeys: otherCount } : {}),
  };
};

const readIni = (text: string): ParsedIni | null => {
  try {
    return parseIni(text, "tolerant", { allowNoProfiles: true });
  } catch {
    return null;
  }
};

export const manualIniContext = (text: string, includeValues: boolean) => {
  if (includeValues) {
    const kept = cut(text, MAX_AI_MESSAGE_VALUES_CHARS);
    return {
      text: kept.text,
      ...(kept.cut ? { truncated: true as const } : {}),
    };
  }
  const bytes = byteLength(text);
  const parsed = readIni(text);
  if (parsed === null) return { bytes, readable: false as const };
  const kinds = [
    { kind: "profile", values: parsed.profiles.map((entry) => entry.values) },
    ...(["sso-session", "services"] as const).map((kind) => ({
      kind,
      values: parsed.sections
        .filter((section) => section.type === kind)
        .map((section) => section.values),
    })),
  ];
  return {
    bytes,
    sections: kinds
      .filter((entry) => entry.values.length > 0)
      .map((entry) => ({
        kind: entry.kind,
        count: entry.values.length,
        ...keyNamesOf(entry.values),
      })),
  };
};

const effectiveProfileFields = (
  profile: EffectiveConfiguration["profiles"][number],
) => ({
  profileName: profile.profileName,
  accountRef: profile.accountRef,
  roleName: profile.roleName,
  displayName: profile.displayName,
  region: profile.region,
  color: profile.color,
  tags: profile.tags.join(","),
  usable: profile.usable,
  origin: profile.origin.kind,
});

export const effectiveProfilesOf = (
  configuration: EffectiveConfiguration,
): EffectiveProfileFields[] =>
  configuration.profiles.map((profile) => effectiveProfileFields(profile));

export const effectiveContext = (
  configuration: EffectiveConfiguration,
  includeValues: boolean,
) => {
  if (includeValues)
    return {
      profiles: configuration.profiles
        .slice(0, MAX_AGENT_EFFECTIVE_PROFILES)
        .map((profile) => effectiveProfileFields(profile)),
      ...(configuration.profiles.length > MAX_AGENT_EFFECTIVE_PROFILES
        ? { truncated: true as const }
        : {}),
    };
  return {
    profileCount: configuration.profiles.length,
    usableCount: configuration.usableCount,
    fields: EFFECTIVE_SHAPE_FIELDS.map((name) => ({
      name,
      profiles: configuration.profiles.filter((profile) =>
        name === "tags"
          ? profile.tags.length > 0
          : profile[name] !== null && profile[name] !== "",
      ).length,
    })).filter((field) => field.profiles > 0),
  };
};

export type ProviderSignedInContext = Readonly<
  Record<string, SignedInUser | null>
>;

const providerSignedInContext = (
  user: SignedInUser | null,
  includeValues: boolean,
) =>
  includeValues
    ? user === null
      ? null
      : { name: user.name, email: user.email }
    : { observed: user !== null };

export const providersContext = (
  entries: readonly ProviderEntry[],
  includeValues: boolean,
  signedIn: ProviderSignedInContext = {},
) =>
  entries.map((entry) => {
    const who =
      Object.hasOwn(signedIn, entry.id) && entry.kind === "s3"
        ? {
            signedIn: providerSignedInContext(
              signedIn[entry.id] ?? null,
              includeValues,
            ),
          }
        : {};
    if (includeValues) return { ...structuredClone(entry), ...who };
    if (entry.kind !== "s3")
      return { id: entry.id, kind: entry.kind, enabled: entry.enabled };
    return {
      id: entry.id,
      kind: entry.kind,
      enabled: entry.enabled,
      sources: [...entry.sources],
      fetchIdentity: entry.fetchIdentity === null ? null : "patterns",
      derivedFrom: entry.derivedFrom !== null,
      ...who,
    };
  });

const signedInContext = (
  base: IdentityCenterBase | null,
  includeValues: boolean,
) => (includeValues ? base : { observed: base !== null });

const settingsContext = (settings: UiSettings, includeValues: boolean) => {
  if (includeValues) return settings;
  const counts = {
    count: settings.tagRules.length,
    listed: { always: 0, search: 0 },
    withColor: 0,
    withPriority: 0,
  };
  for (const rule of settings.tagRules) {
    if (rule.listed === "always") counts.listed.always += 1;
    if (rule.listed === "search") counts.listed.search += 1;
    if (rule.color !== undefined) counts.withColor += 1;
    if (rule.priority !== undefined) counts.withPriority += 1;
  }
  return { ...settings, tagRules: counts };
};

const quotedKeys = (keys: readonly string[]): string =>
  keys.map((key) => `\`${key}\``).join(", ");

const pairedKeys = (keys: Readonly<Record<string, string>>): string =>
  Object.entries(keys)
    .map(([name, key]) => `\`${key}\` (\`${name}\`)`)
    .join(", ");

const CONFIG_FILE_KEYS = `In the config file, \`[sws-settings]\` takes these keys, each holding the setting named in brackets as \`context.settings\` shows it: ${pairedKeys(SETTINGS_INI_KEYS)}; and these, each holding a key of \`consoleEnhancements\`: ${pairedKeys(CONSOLE_ENHANCEMENT_INI_KEYS)}; and \`${AWS_PROJECTS_INI_KEY}\`, which adds the AWS projects provider when \`true\`. A boolean is \`true\` or \`false\`, and a list is comma-separated. A \`[sws-tag <tag>]\` section takes ${quotedKeys(Object.values(TAG_RULE_INI_KEYS))}, as a rule in \`tagRules\` does. \`${TAG_RULE_INI_KEYS.match}\` attaches the tag to the roles that meet a condition, such as \`Account(\`*prod*\`) && !Role(\`*ReadOnly*\`)\`: the functions are \`Account\` (the shown name, or the id when a name is exactly 12 digits) and \`Role\` (role name), each takes one or more names in backticks or double quotes and holds when any of them matches, \`*\` is any text, case is ignored, and \`&&\`, \`||\`, \`!\` and parentheses combine them. An \`[sso-session <name>]\` section with \`sso_start_url\` and \`sso_region\` is an IAM Identity Center provider; it may also take ${quotedKeys([...Object.values(SESSION_INI_KEYS), ...Object.values(S3_SOURCE_INI_KEYS)])}.`;

export const buildAgentContextReply = (input: {
  extensionVersion: string;
  script: string;
  input: {
    sources: readonly ScriptSource[];
    previousIni: string;
  } | null;
  manualIni: string;
  settings?: UiSettings;
  providers?: readonly ProviderEntry[] | null;
  effective: EffectiveConfiguration | null;
  signedIn?: IdentityCenterBase | null;
  providerSignedIn?: ProviderSignedInContext;
  includeValues: boolean;
}) => {
  const script = cut(input.script, MAX_AI_MESSAGE_SCRIPT_CHARS);
  return {
    kind: "context" as const,
    ok: true as const,
    extensionVersion: input.extensionVersion,
    configFileKeys: CONFIG_FILE_KEYS,
    types: scriptTypesSourceOf("en"),
    typesPath: scriptTypesPathOf("en"),
    script: script.text,
    ...(script.cut ? { scriptTruncated: true as const } : {}),
    input: renderScriptAiInput(input.input, input.includeValues),
    manualIni: manualIniContext(input.manualIni, input.includeValues),
    ...(input.settings === undefined
      ? {}
      : {
          settings: settingsContext(input.settings, input.includeValues),
        }),
    ...(input.providers === undefined
      ? {}
      : {
          providers:
            input.providers === null
              ? { readable: false as const }
              : providersContext(
                  input.providers,
                  input.includeValues,
                  input.providerSignedIn,
                ),
        }),
    ...(input.effective === null
      ? {}
      : { effective: effectiveContext(input.effective, input.includeValues) }),
    ...(input.signedIn === undefined
      ? {}
      : { signedIn: signedInContext(input.signedIn, input.includeValues) }),
    includesValues: input.includeValues,
  };
};

export const failureReply = (
  failure: Extract<ScriptPreviewResult, { ok: false }>,
  includeValues: boolean,
) => {
  if (includeValues)
    return { ok: false as const, code: failure.code, detail: failure.detail };
  return {
    ok: false as const,
    code: failure.code,
    ...(failure.detail === null ? {} : { detailWithheld: true as const }),
  };
};

const previewExpectationsReply = (
  failures: readonly string[],
  includeValues: boolean,
) =>
  includeValues
    ? { ok: failures.length === 0, failures: [...failures] }
    : { ok: failures.length === 0, count: failures.length };

export const expectationFailuresReply = (
  failures: readonly string[],
  includeValues: boolean,
) => {
  if (failures.length === 0) return null;
  return includeValues
    ? { failures: failures.length, reasons: [...failures] }
    : { failures: failures.length };
};

export const scriptPreviewReply = (
  result: ScriptPreviewResult,
  includeValues: boolean,
) => {
  if (!result.ok) return failureReply(result, includeValues);
  const parsed = parseIni(result.rawIni, "tolerant");
  const expectations =
    result.expectationFailures === undefined
      ? {}
      : {
          expectations: previewExpectationsReply(
            result.expectationFailures,
            includeValues,
          ),
        };
  if (includeValues) {
    const rawIni = cut(result.rawIni, MAX_AI_MESSAGE_VALUES_CHARS);
    return {
      ok: true as const,
      profileCount: parsed.profiles.length,
      rawIni: rawIni.text,
      ...(rawIni.cut ? { truncated: true as const } : {}),
      ...expectations,
    };
  }
  return {
    ok: true as const,
    profileCount: parsed.profiles.length,
    ...keyNamesWithCounts(parsed.profiles),
    ...expectations,
  };
};

export const agentInspectReply = async (input: {
  includeValues: boolean;
  run: () => Promise<ScriptInspectionResult>;
}) => {
  if (!input.includeValues)
    return {
      kind: "inspect" as const,
      ok: false as const,
      code: "VALUES_WITHHELD" as const,
    };
  const result = await input.run();
  if (result.ok)
    return {
      kind: "inspect" as const,
      ok: true as const,
      result: result.result,
      truncated: result.truncated,
    };
  return { kind: "inspect" as const, ...failureReply(result, true) };
};

const diagnosticReply = (item: Diagnostic, includeValues: boolean) =>
  includeValues
    ? {
        code: item.code,
        severity: item.severity,
        message: item.message,
        ...(item.profile === undefined ? {} : { profile: item.profile }),
        ...(item.key === undefined ? {} : { key: item.key }),
        ...(item.line === undefined ? {} : { line: item.line }),
      }
    : { code: item.code, severity: item.severity };

export const manualInspectionReply = (
  inspection: ConfigurationInspection,
  includeValues: boolean,
) => {
  const diagnostics = inspection.ok
    ? inspection.graph.diagnostics
    : inspection.diagnostics;
  return {
    ok: inspection.ok,
    ...(diagnostics.length > 0
      ? {
          diagnostics: diagnostics.map((item) =>
            diagnosticReply(item, includeValues),
          ),
        }
      : {}),
  };
};

export const buildAssistantPreviewReply = (input: {
  proposal: AgentProposal;
  includeValues: boolean;
  manualIni: ConfigurationInspection | null;
  script: ScriptPreviewResult;
  delta: EffectiveDelta | null;
}) => ({
  kind: "preview" as const,
  ok:
    (input.manualIni === null || input.manualIni.ok) &&
    (input.proposal.script === undefined || input.script.ok),
  includesValues: input.includeValues,
  ...(input.manualIni === null
    ? {}
    : {
        manualIni: manualInspectionReply(input.manualIni, input.includeValues),
      }),
  script: scriptPreviewReply(input.script, input.includeValues),
  ...(input.delta === null
    ? {}
    : { effective: effectiveDeltaReply(input.delta, input.includeValues) }),
});
