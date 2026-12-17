import {
  accountRefOfValues,
  isProfileTag,
  MAX_PROFILE_TAGS,
  readProfileTags,
} from "../domain/configuration";
import { parseIamName } from "../domain/iam-names";
import { profileSpaceOf } from "../domain/profile-space-key";
import { isEmittableIniName } from "../domain/ini";
import type { ScriptProfileEntry, ScriptSource } from "../domain/script";

export interface StageContext {
  readonly sources: readonly ScriptSource[];
}

export type Stage = (
  profiles: readonly ScriptProfileEntry[],
  context: StageContext,
) => readonly ScriptProfileEntry[] | Promise<readonly ScriptProfileEntry[]>;

export type Decorator = (profile: ScriptProfileEntry) => ScriptProfileEntry;

export const decorate =
  (...decorators: readonly Decorator[]): Stage =>
  (profiles) =>
    profiles.map((profile) =>
      decorators.reduce((carried, decorator) => decorator(carried), profile),
    );

export const defaults =
  (
    derivations: Readonly<
      Record<string, (profile: ScriptProfileEntry) => string | null | undefined>
    >,
  ): Stage =>
  (profiles) =>
    profiles.map((profile) => {
      const values = { ...profile.values };
      for (const [key, derive] of Object.entries(derivations)) {
        if (values[key]) continue;
        const derived = derive(profile);
        if (derived) values[key] = derived;
      }
      return { ...profile, values };
    });

export const assign =
  (
    derivations: Readonly<
      Record<string, (profile: ScriptProfileEntry) => string | null | undefined>
    >,
  ): Stage =>
  (profiles) =>
    profiles.map((profile) => {
      const values = { ...profile.values };
      for (const [key, derive] of Object.entries(derivations)) {
        const derived = derive(profile);
        if (derived) values[key] = derived;
      }
      return { ...profile, values };
    });

export type SourceParser = (
  source: ScriptSource,
) => readonly ScriptProfileEntry[] | null | undefined;

const profileNameOf = (text: string): string =>
  text.replace(/[^A-Za-z0-9._@/+=-]+/g, "-");

const withProviderTags = (
  values: Record<string, string>,
  tags: readonly string[],
): Record<string, string> => {
  if (tags.length === 0) return values;
  const own = values.sws_tags;
  if (own !== undefined && typeof own !== "string") return values;
  const have = readProfileTags(own).tags;
  const missing = tags.filter((tag) => !have.includes(tag));
  if (missing.length === 0) return values;
  const merged =
    own === undefined || own.trim() === ""
      ? missing.join(",")
      : `${own},${missing.join(",")}`;
  return { ...values, sws_tags: merged };
};

export const profilesFromSources = (
  sources: readonly ScriptSource[],
  parseSource: SourceParser | null = null,
): ScriptProfileEntry[] => {
  const collected: ScriptProfileEntry[] = [];
  for (const source of sources) {
    const tags = source.tags ?? [];
    if (source.kind === "identity-center") {
      for (const account of source.assignments)
        for (const permissionSet of account.roles)
          collected.push({
            name: profileNameOf(`${account.accountName}-${permissionSet}`),
            values: withProviderTags(
              {
                sso_account_id: account.accountId,
                sso_role_name: permissionSet,
                aws_account_name: account.accountName,
              },
              tags,
            ),
            source: source.providerId,
          });
      continue;
    }
    if (source.kind === "project") {
      for (const project of source.projects) {
        const parsed = parseIamName(project.roleArn);
        if (parsed?.kind !== "role-arn" || parsed.partition !== "aws") continue;
        const replaced = profileNameOf(project.accountName);
        const name =
          /[A-Za-z0-9]/.test(replaced) && isEmittableIniName(replaced)
            ? replaced
            : project.accountId;
        collected.push({
          name,
          values: withProviderTags(
            {
              aws_account_id: project.accountId,
              role_name: parsed.roleName,
              ...(project.accountName !== ""
                ? { aws_account_name: project.accountName }
                : {}),
            },
            tags,
          ),
          source: source.providerId,
        });
      }
      continue;
    }
    const read = source.profiles ?? parseSource?.(source) ?? [];
    for (const profile of read)
      if (
        tags.length > 0 &&
        typeof profile === "object" &&
        profile !== null &&
        typeof profile.values === "object" &&
        profile.values !== null &&
        !Array.isArray(profile.values)
      )
        collected.push({
          ...profile,
          values: withProviderTags(profile.values, tags),
          source: source.providerId,
        });
      else collected.push({ ...profile, source: source.providerId });
  }
  return collected;
};

const separatorsOf = (names: readonly string[]): Set<string> => {
  const separators = new Set<string>();
  for (const name of names)
    for (const character of name)
      if (!/[\p{L}\p{N}]/u.test(character)) separators.add(character);
  return separators;
};

const wordsOf = (
  name: string,
  separators: ReadonlySet<string>,
): Array<{ text: string; at: number }> => {
  const words: Array<{ text: string; at: number }> = [];
  let current = "";
  let at = 0;
  for (let index = 0; index < name.length; index += 1) {
    if (separators.has(name[index])) {
      if (current) words.push({ text: current, at });
      current = "";
      at = index + 1;
      continue;
    }
    if (!current) at = index;
    current += name[index];
  }
  if (current) words.push({ text: current, at });
  return words.length > 0 ? words : [{ text: name, at: 0 }];
};

const NOT_A_NAME = new Set(["default"]);

const sameWord = (left: string, right: string): boolean =>
  left.toLowerCase() === right.toLowerCase();

const agreedPrefixOf = (
  names: ReadonlyArray<{ name: string; words: ReturnType<typeof wordsOf> }>,
): string | null => {
  const tally = new Map<string, number>();
  for (const entry of names) {
    const word = entry.words[0].text.toLowerCase();
    tally.set(word, (tally.get(word) ?? 0) + 1);
  }
  const [first, held] =
    [...tally].sort(([, left], [, right]) => right - left)[0] ?? [];
  if (!first || held * 2 <= names.length) return null;
  let group = names.filter((entry) => sameWord(entry.words[0].text, first));
  let depth = 1;
  for (;;) {
    const alive = group.filter((entry) => entry.words.length > depth);
    const agreed =
      alive.length === group.length &&
      alive.length >= 2 &&
      alive.every((entry) =>
        sameWord(entry.words[depth].text, alive[0].words[depth].text),
      );
    if (!agreed) {
      const cut = group[0];
      return cut.name
        .slice(0, cut.words[depth].at)
        .replace(/[^\p{L}\p{N}]+$/u, "");
    }
    group = alive;
    depth += 1;
  }
};

export const accountNamesFrom = (
  entries: ReadonlyArray<{ name: string; accountId: string }>,
): Map<string, string> => {
  const separators = separatorsOf(entries.map((entry) => entry.name));
  const byAccount = new Map<
    string,
    Array<{ name: string; words: ReturnType<typeof wordsOf> }>
  >();
  for (const entry of entries) {
    if (NOT_A_NAME.has(entry.name.toLowerCase())) continue;
    const key = entry.accountId || entry.name;
    const list = byAccount.get(key) ?? [];
    list.push({ name: entry.name, words: wordsOf(entry.name, separators) });
    byAccount.set(key, list);
  }
  const agreed = new Map<string, string>();
  for (const [accountId, profiles] of byAccount) {
    if (profiles.length < 2) continue;
    const fewest = Math.min(...profiles.map((entry) => entry.words.length));
    const shortest = profiles.filter((entry) => entry.words.length === fewest);
    const name =
      shortest.length === 1 ? shortest[0].name : agreedPrefixOf(profiles);
    if (name) agreed.set(accountId, name);
  }
  const used = new Map<string, number>();
  for (const name of agreed.values()) used.set(name, (used.get(name) ?? 0) + 1);
  const derived = new Map<string, string>();
  for (const entry of entries) {
    const name = agreed.get(entry.accountId || entry.name);
    if (name && used.get(name) === 1) derived.set(entry.name, name);
  }
  return derived;
};

export const nameAccounts: Stage = (profiles) => {
  const spaces = new Map<string, number[]>();
  profiles.forEach((profile, index) => {
    if (profile.values.aws_account_name) return;
    const space = profileSpaceOf({ sws_source: profile.source }) ?? "";
    const members = spaces.get(space) ?? [];
    members.push(index);
    spaces.set(space, members);
  });
  const named = new Map<number, string>();
  for (const members of spaces.values()) {
    const derived = accountNamesFrom(
      members.map((index) => ({
        name: profiles[index].name,
        accountId: accountRefOfValues(profiles[index].values) ?? "",
      })),
    );
    for (const index of members) {
      const name = derived.get(profiles[index].name);
      if (name) named.set(index, name);
    }
  }
  return profiles.map((profile, index) => {
    const name = named.get(index);
    return name
      ? { ...profile, values: { ...profile.values, aws_account_name: name } }
      : profile;
  });
};

export type Expectation = (
  profiles: readonly ScriptProfileEntry[],
) => string | null;

type NamePattern = string | RegExp;

const patternOf = (pattern: unknown, builder: string): NamePattern => {
  if (typeof pattern === "string" && pattern.length > 0) return pattern;
  if (pattern instanceof RegExp) return pattern;
  throw new TypeError(
    `${builder} takes a non-empty string or a RegExp naming the profile.`,
  );
};

const namesProfile = (name: string, pattern: NamePattern): boolean =>
  typeof pattern === "string" ? name === pattern : name.search(pattern) >= 0;

const describePattern = (pattern: NamePattern): string =>
  typeof pattern === "string" ? `"${pattern}"` : String(pattern);

export const expectProfile = (pattern: NamePattern): Expectation => {
  const named = patternOf(pattern, "arw.expectProfile");
  return (profiles) =>
    profiles.some((profile) => namesProfile(profile.name, named))
      ? null
      : `no profile matches ${describePattern(named)}`;
};

export const expectNoProfile = (pattern: NamePattern): Expectation => {
  const named = patternOf(pattern, "arw.expectNoProfile");
  return (profiles) =>
    profiles.some((profile) => namesProfile(profile.name, named))
      ? `a profile matches ${describePattern(named)}`
      : null;
};

export const expectCount = (
  min: number,
  max: number = Number.POSITIVE_INFINITY,
): Expectation => {
  if (!Number.isInteger(min) || min < 0)
    throw new TypeError(
      "arw.expectCount takes a minimum that is a whole number, 0 or more.",
    );
  if (max !== Number.POSITIVE_INFINITY && (!Number.isInteger(max) || max < min))
    throw new TypeError(
      "arw.expectCount takes a maximum that is a whole number at least the minimum, or Infinity.",
    );
  const expected =
    max === Number.POSITIVE_INFINITY ? `at least ${min}` : `${min} to ${max}`;
  return (profiles) =>
    profiles.length >= min && profiles.length <= max
      ? null
      : `expected ${expected} profiles, found ${profiles.length}`;
};

type TagMatcher = (profile: ScriptProfileEntry) => boolean;

const tagNameOf = (tagName: unknown): string => {
  const normalised =
    typeof tagName === "string" ? tagName.trim().toLowerCase() : "";
  if (!isProfileTag(normalised))
    throw new TypeError(
      'arw.tag takes a tag name: lowercase letters, digits, ".", "_" and "-", 1 to 32 characters, starting with a letter or digit.',
    );
  return normalised;
};

const matchingName =
  (pattern: NamePattern): TagMatcher =>
  (profile) =>
    namesProfile(profile.name, pattern);

const tagMatcherOf = (match: unknown): TagMatcher => {
  if (typeof match === "function") return match as TagMatcher;
  if (match instanceof RegExp) return matchingName(match);
  if (typeof match === "string" && match.length > 0) return matchingName(match);
  throw new TypeError(
    "arw.tag takes a match that is a non-empty string, a RegExp, or a function of the profile.",
  );
};

const tagListOf = (value: string | undefined): string[] =>
  (value ?? "")
    .split(",")
    .map((element) => element.trim())
    .filter((element) => element !== "");

export const tag = (
  tagName: unknown,
  match: NamePattern | TagMatcher,
): Stage => {
  const name = tagNameOf(tagName);
  const matches = tagMatcherOf(match);
  return (profiles) =>
    profiles.map((profile) => {
      if (!matches(profile)) return profile;
      const kept = readProfileTags(profile.values.sws_tags).tags;
      if (kept.includes(name)) return profile;
      if (kept.length >= MAX_PROFILE_TAGS)
        throw new TypeError(
          `arw.tag cannot add "${name}" to profile "${profile.name}": it already has ${MAX_PROFILE_TAGS} tags, the most a profile keeps.`,
        );
      const tags = tagListOf(profile.values.sws_tags);
      return {
        ...profile,
        values: { ...profile.values, sws_tags: [...tags, name].join(",") },
      };
    });
};
