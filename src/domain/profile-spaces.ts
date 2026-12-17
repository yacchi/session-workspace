import { resolveConfiguration } from "./configuration";
import { providerFetchIdentityOf } from "./identity-center-from-config";
import {
  formatIni,
  normalizeProfileName,
  parseIni,
  type ParsedIni,
} from "./ini";
import { issuingConnectionOf, issuingProviderIdOf } from "./issuing-connection";
import { freeSpaceQualifiedName, profileSpaceOf } from "./profile-space-key";
import {
  MANUAL_PROVIDER_ID,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "./provider-integration";

export interface ProfileSpaceContext {
  settings: ProviderIntegrationSettings;
  manualIni: string | null;
}

type SpaceBase = { accountId: string; roleName: string };

const parseOrNull = (
  text: string | null,
  mode: "tolerant" | "strict",
): ParsedIni | null => {
  if (text === null) {
    return null;
  }
  try {
    return parseIni(text, mode);
  } catch {
    return null;
  }
};

const memoise = <K, V>(compute: (key: K) => V): ((key: K) => V) => {
  const cache = new Map<K, V>();
  return (key) => {
    if (!cache.has(key)) {
      cache.set(key, compute(key));
    }
    return cache.get(key) as V;
  };
};

export const separateProfileSpaces = (
  parsed: ParsedIni,
  context: ProfileSpaceContext,
): ParsedIni => {
  const spaceOf = new Map(
    parsed.profiles.map((profile) => [
      profile.name,
      profileSpaceOf(profile.values),
    ]),
  );
  if (![...spaceOf.values()].some((space) => space !== null)) {
    return parsed;
  }
  const keys: ReadonlySet<string> = new Set(spaceOf.keys());
  const graph0 = resolveConfiguration(parsed);
  const manualTolerant = parseOrNull(context.manualIni, "tolerant");
  const manualStrict = parseOrNull(context.manualIni, "strict");
  const sessionSources = new Map([
    [MANUAL_PROVIDER_ID, manualTolerant === null ? [] : [manualTolerant]],
  ]);
  const tie = memoise((key: string): string | null =>
    issuingProviderIdOf(
      context.settings,
      issuingConnectionOf(graph0, parsed, key),
      sessionSources,
    ),
  );
  const base = memoise((space: string): SpaceBase | null => {
    const entry = context.settings.providers.find(
      (candidate): candidate is Extract<ProviderEntry, { kind: "s3" }> =>
        candidate.kind === "s3" && candidate.id === space,
    );
    if (entry === undefined) {
      return null;
    }
    const identity = providerFetchIdentityOf(entry, manualStrict);
    return identity === null
      ? null
      : { accountId: identity.accountId, roleName: identity.roleName };
  });
  const candidates = memoise((space: string): string[] => {
    const wanted = base(space);
    if (wanted === null) {
      return [];
    }
    return parsed.profiles
      .map((profile) => profile.name)
      .filter((key) => {
        const keySpace = spaceOf.get(key);
        if (keySpace !== space && keySpace !== null) {
          return false;
        }
        const found = graph0.profilesByName[key]?.identityCenterBase;
        return (
          found !== null &&
          found !== undefined &&
          found.accountId === wanted.accountId &&
          found.roleName === wanted.roleName &&
          tie(key) === space
        );
      });
  });
  const resolvedKeyOf = (key: string, space: string, name: string): string => {
    if (keys.has(name) && spaceOf.get(name) === space) {
      return name;
    }
    if (name === "default" && base(space) !== null) {
      const match = candidates(space).find((candidate) => candidate !== key);
      if (match !== undefined) {
        return match;
      }
    } else if (keys.has(name) && spaceOf.get(name) === null) {
      const tiedTo = tie(name);
      if (tiedTo === null || tiedTo === space) {
        return name;
      }
    }
    return keys.has(name) ? freeSpaceQualifiedName(name, space, keys) : name;
  };
  let rewritten = false;
  const profiles = parsed.profiles.map((profile) => {
    const space = spaceOf.get(profile.name) ?? null;
    if (space === null) {
      return profile;
    }
    const name = normalizeProfileName(profile.values.source_profile ?? "");
    if (name === "") {
      return profile;
    }
    const key = resolvedKeyOf(profile.name, space, name);
    if (key === name) {
      return profile;
    }
    rewritten = true;
    return { ...profile, values: { ...profile.values, source_profile: key } };
  });
  return rewritten
    ? { profiles, sections: parsed.sections, diagnostics: parsed.diagnostics }
    : parsed;
};

export const separateProfileSpacesInIni = (
  rawIni: string,
  context: ProfileSpaceContext,
): string => {
  const parsed = parseIni(rawIni, "tolerant");
  const result = separateProfileSpaces(parsed, context);
  return result === parsed ? rawIni : formatIni(result);
};
