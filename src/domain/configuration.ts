import { diagnostic, type Diagnostic } from "./diagnostics";
import { parseIamName, stripReservedRoleName } from "./iam-names";
import { PROJECT_PROVIDER_ID } from "./project-entry";
import {
  normalizeProfileName,
  parseIni,
  type IniParseMode,
  type IniProfile,
  type ParsedIni,
} from "./ini";

export interface SourceIdentityMatcher {
  accountRef: string;
  roleName: string | null;
}
const isSsoProfile = (values: Readonly<Record<string, string>>): boolean =>
  Boolean(values.sso_session) ||
  Boolean(values.sso_account_id && values.sso_role_name);
const PROFILE_TAG_PATTERN = /^[a-z0-9][a-z0-9._-]{0,31}$/;
export const isProfileTag = (value: unknown): value is string =>
  typeof value === "string" && PROFILE_TAG_PATTERN.test(value);
export const isProfileColor = (value: unknown): value is string =>
  typeof value === "string" && /^#[0-9a-f]{6}$/.test(value);

export interface ResolvedRoleProfile {
  profileName: string;
  accountRef: string;
  roleName: string;
  displayName: string | null;
  sourceProfileName: string | null;
  sourceIdentityMatcher: SourceIdentityMatcher | null;
  targetRoleName: string | null;
  region: string | null;
  color: string | null;
  colorTag: string | null;
  image: string | null;
  arwAutoRenew: boolean;
  identityCenter: boolean;
  identityCenterBase: { accountId: string; roleName: string } | null;
  roleSessionName: string | null;
  arwSource: string | null;
  arwPriority: number | null;
  priorityTag: string | null;
  tags: string[];
  accountName: string | null;
  usable: boolean;
  diagnostics: Diagnostic[];
}
export const CHAIN_BREAK_REASONS = ["missing", "unusable", "cycle"] as const;
export type ChainBreakReason = (typeof CHAIN_BREAK_REASONS)[number];
export interface ProfileChain {
  profileName: string;
  chain: string[];
  hopCount: number;
  rootProfileName: string;
  reachable: boolean;
  brokenLinkProfileName: string | null;
  brokenLinkReason: ChainBreakReason | null;
  cyclic: boolean;
}
export interface ProfileDependencyEdge {
  profileName: string;
  sourceProfileName: string;
}
export interface ProfileDependencyGraph {
  nodeNames: string[];
  edges: ProfileDependencyEdge[];
  chainsByProfile: Record<string, ProfileChain>;
  descendantsByProfile: Record<string, string[]>;
  cyclicProfileNames: string[];
}
export interface WorkflowGraph {
  profilesByName: Record<string, ResolvedRoleProfile>;
  entryProfileNames: string[];
  dependencyGraph: ProfileDependencyGraph;
  diagnostics: Diagnostic[];
}

const clean = (value: string | undefined): string | null =>
  value?.trim() || null;
const add = (
  out: Diagnostic[],
  code: Diagnostic["code"],
  profile: string,
  key?: string,
  severity: Diagnostic["severity"] = "error",
  detail?: string,
) =>
  out.push(
    diagnostic(
      code,
      detail ??
        (code === "PROFILE_REFERENCE_MISSING"
          ? "Referenced profile is missing."
          : code === "PROFILE_REFERENCE_CYCLE"
            ? "Profile reference cycle detected."
            : code === "PROFILE_UNUSABLE"
              ? "Profile is not usable."
              : "Invalid configuration value."),
      profile,
      key,
      severity,
    ),
  );
const strictBool = (
  value: string | undefined,
  profile: string,
  key: string,
  out: Diagnostic[],
): boolean => {
  if (value === undefined || value.trim() === "") return false;
  const normalized = value.trim().toLowerCase();
  if (normalized === "true") return true;
  if (normalized === "false") return false;
  out.push(
    diagnostic("INVALID_BOOLEAN", "Invalid boolean value.", profile, key),
  );
  return false;
};
export const MAX_PROFILE_PRIORITY = 1_000_000;
export const isProfilePriority = (value: unknown): value is number =>
  Number.isSafeInteger(value) &&
  Math.abs(value as number) <= MAX_PROFILE_PRIORITY;
export const MAX_MANUAL_INI_CHARS = 2_000_000;
const priority = (
  value: string | undefined,
  profile: string,
  out: Diagnostic[],
): number | null => {
  const v = clean(value);
  if (v === null) return null;
  const parsed = Number(v);
  if (!/^-?\d+$/.test(v) || !isProfilePriority(parsed)) {
    out.push(
      diagnostic(
        "INVALID_PRIORITY",
        "sws_priority must be a whole number.",
        profile,
        "sws_priority",
        "warning",
      ),
    );
    return null;
  }
  return parsed;
};
const clipped = (text: string, max: number): string => {
  const points = [...text];
  return points.length > max ? points.slice(0, max - 1).join("") + "…" : text;
};
const MAX_SHOWN_TAG = 40;
const MAX_SHOWN_PROFILE_NAME = 120;
const MAX_LISTED_INVALID_TAGS = 3;
export const MAX_PROFILE_TAGS = 16;
export interface ProfileTagsReading {
  tags: string[];
  invalid: string[];
  overflow: boolean;
}
export const readProfileTags = (
  value: string | undefined,
): ProfileTagsReading => {
  const tags: string[] = [];
  const invalid: string[] = [];
  let overflow = false;
  for (const element of (value ?? "").split(",")) {
    const tag = element.trim().toLowerCase();
    if (tag === "") continue;
    if (!isProfileTag(tag)) {
      invalid.push(tag);
      continue;
    }
    if (tags.includes(tag)) continue;
    if (tags.length >= MAX_PROFILE_TAGS) {
      overflow = true;
      continue;
    }
    tags.push(tag);
  }
  return { tags, invalid, overflow };
};
const profileTags = (
  value: string | undefined,
  profile: string,
  out: Diagnostic[],
): string[] => {
  const reading = readProfileTags(value);
  for (const tag of reading.invalid.slice(0, MAX_LISTED_INVALID_TAGS))
    out.push(
      diagnostic(
        "INVALID_TAG",
        `sws_tags: "${clipped(tag, MAX_SHOWN_TAG)}" is not a tag (lowercase letters, digits, ".", "_", "-"; up to 32 characters).`,
        profile,
        "sws_tags",
        "warning",
      ),
    );
  if (reading.invalid.length > MAX_LISTED_INVALID_TAGS)
    out.push(
      diagnostic(
        "INVALID_TAG",
        `sws_tags holds ${reading.invalid.length - MAX_LISTED_INVALID_TAGS} more values that are not tags; they are ignored.`,
        profile,
        "sws_tags",
        "warning",
      ),
    );
  if (reading.overflow)
    out.push(
      diagnostic(
        "INVALID_TAG",
        `sws_tags holds more than ${MAX_PROFILE_TAGS} tags; the rest are ignored.`,
        profile,
        "sws_tags",
        "warning",
      ),
    );
  return reading.tags;
};
const MAX_ACCOUNT_NAME = 64;
const accountDisplayName = (
  value: string | undefined,
  profile: string,
  out: Diagnostic[],
): string | null => {
  const written = clean(value);
  if (!written) return null;
  if (written.length > MAX_ACCOUNT_NAME) {
    add(out, "INVALID_VALUE", profile, "aws_account_name", "warning");
    return null;
  }
  return written;
};
const sessionName = (
  value: string | undefined,
  profile: string,
  out: Diagnostic[],
): string | null => {
  const written = clean(value);
  if (!written) return null;
  if (!/^[\w+=,.@-]{2,64}$/.test(written)) {
    add(out, "INVALID_VALUE", profile, "role_session_name", "warning");
    return null;
  }
  return written;
};
const validColor = (
  value: string | undefined,
  profile: string,
  out: Diagnostic[],
): string | null => {
  const v = clean(value);
  if (!v) return null;
  if (/^#?[0-9a-f]{6}$/i.test(v))
    return "#" + v.replace(/^#/, "").toLowerCase();
  if (/^#?[0-9a-f]{3}$/i.test(v))
    return (
      "#" +
      v
        .replace(/^#/, "")
        .split("")
        .map((c) => c + c)
        .join("")
        .toLowerCase()
    );
  add(out, "INVALID_VALUE", profile, "color", "warning");
  return null;
};
const validImage = (
  value: string | undefined,
  profile: string,
  out: Diagnostic[],
): string | null => {
  const v = clean(value);
  if (!v) return null;
  if (/^(?:https?:|data:image\/|chrome-extension:)/i.test(v)) return v;
  add(out, "INVALID_VALUE", profile, "image", "warning");
  return null;
};
const arnTarget = (
  value: string | undefined,
): { account: string; role: string } | null => {
  const text = clean(value) ?? "";
  const parsed = parseIamName(text);
  if (parsed)
    return parsed.kind === "role-arn" && parsed.partition === "aws"
      ? {
          account: parsed.accountId,
          role: `${parsed.path.slice(1)}${parsed.roleName}`,
        }
      : null;
  const match = text.match(/^arn:aws:iam::(\d{12}):role\/(\S+)$/);
  return match ? { account: match[1], role: match[2] } : null;
};
const accountToken = (value: string | undefined): string | null => {
  const v = clean(value);
  return v && /^(?:\d{12}|[A-Za-z0-9][A-Za-z0-9+=,.@_-]*)$/.test(v) ? v : null;
};
const LOGIN_SESSION_BLOCKERS = [
  "source_profile",
  "aws_account_id",
  "role_name",
  "role_arn",
  "sso_session",
  "sso_account_id",
] as const;
const acceptedLoginSession = (
  v: Record<string, string | undefined>,
): { account: string; role: string } | null => {
  if (LOGIN_SESSION_BLOCKERS.some((key) => v[key] !== undefined)) return null;
  const parsed = parseIamName(v.login_session ?? "");
  return parsed?.kind === "assumed-role-arn" && parsed.partition === "aws"
    ? { account: parsed.accountId, role: parsed.roleName }
    : null;
};
const readTargetParts = (v: Record<string, string | undefined>) => {
  const arn = arnTarget(v.role_arn);
  const login = acceptedLoginSession(v);
  const id =
    login?.account ??
    (v.aws_account_id === undefined ? null : accountToken(v.aws_account_id));
  const ssoId =
    v.sso_account_id === undefined ? null : accountToken(v.sso_account_id);
  const ssoRole = clean(v.sso_role_name);
  const splitRole = login?.role ?? clean(v.role_name);
  const assignmentRole = ssoId && ssoRole ? ssoRole : null;
  return {
    arn,
    login: login !== null,
    id,
    ssoId,
    ssoRole,
    splitRole,
    assignmentRole,
    account: arn?.account ?? id ?? (assignmentRole ? ssoId : null),
    role: arn?.role ?? splitRole ?? assignmentRole,
  };
};
export const accountRefOfValues = (
  values: Record<string, string | undefined>,
): string | null => readTargetParts(values).account;
export const roleOfValues = (
  values: Record<string, string | undefined>,
): { accountRef: string; roleName: string } | null => {
  const { account, role } = readTargetParts(values);
  return account && role ? { accountRef: account, roleName: role } : null;
};
const matcherRole = (role: string): string => stripReservedRoleName(role);
const empty = (raw: IniProfile): ResolvedRoleProfile => ({
  profileName: raw.name,
  accountRef: "",
  roleName: "",
  displayName: null,
  sourceProfileName: clean(raw.values.source_profile),
  sourceIdentityMatcher: null,
  identityCenter: isSsoProfile(raw.values),
  identityCenterBase: null,
  roleSessionName: null,
  targetRoleName: null,
  region: null,
  color: null,
  colorTag: null,
  image: null,
  arwAutoRenew: false,
  arwSource: null,
  arwPriority: null,
  priorityTag: null,
  tags: [],
  accountName: null,
  usable: false,
  diagnostics: [],
});

const buildDependencyGraph = (
  resolved: ReadonlyMap<string, ResolvedRoleProfile>,
  usableAsSource: ReadonlyMap<string, boolean>,
): ProfileDependencyGraph => {
  const chains = new Map<string, ProfileChain>();
  const cyclic = new Set<string>();
  const node = (
    profileName: string,
    chain: string[],
    rootProfileName: string,
    brokenLinkProfileName: string | null,
    brokenLinkReason: ChainBreakReason | null,
    isCyclic = false,
  ): ProfileChain => ({
    profileName,
    chain,
    hopCount: chain.length - 1,
    rootProfileName,
    reachable: brokenLinkProfileName === null,
    brokenLinkProfileName,
    brokenLinkReason,
    cyclic: isCyclic,
  });
  const walk = (start: string): void => {
    const path: string[] = [];
    const seen = new Map<string, number>();
    let parent: ProfileChain | null = null;
    let cursor = start;
    for (;;) {
      const known = chains.get(cursor);
      if (known) {
        parent = known;
        break;
      }
      const revisit = seen.get(cursor);
      if (revisit !== undefined) {
        for (const name of path.splice(revisit)) {
          cyclic.add(name);
          chains.set(name, node(name, [name], name, name, "cycle", true));
        }
        parent = chains.get(cursor) ?? null;
        break;
      }
      seen.set(cursor, path.length);
      path.push(cursor);
      const source = resolved.get(cursor)?.sourceProfileName ?? null;
      if (source === null || !resolved.has(source)) break;
      cursor = source;
    }
    for (let index = path.length - 1; index >= 0; index -= 1) {
      const name = path[index];
      const source = resolved.get(name)?.sourceProfileName ?? null;
      if (parent === null)
        parent =
          source === null
            ? node(name, [name], name, null, null)
            : node(name, [name], name, source, "missing");
      else {
        const broken = parent.brokenLinkProfileName;
        const usable = source !== null && usableAsSource.get(source) === true;
        parent = node(
          name,
          [...parent.chain, name],
          parent.rootProfileName,
          broken ?? (usable ? null : source),
          broken ? parent.brokenLinkReason : usable ? null : "unusable",
        );
      }
      chains.set(name, parent);
    }
  };
  for (const name of resolved.keys()) walk(name);
  const nodeNames = [...resolved.keys()].sort();
  const edges: ProfileDependencyEdge[] = [];
  const descendantsByProfile: Record<string, string[]> = {};
  const chainsByProfile: Record<string, ProfileChain> = {};
  for (const profileName of nodeNames) {
    const chain = chains.get(profileName)!;
    chainsByProfile[profileName] = chain;
    descendantsByProfile[profileName] = [];
    const source = resolved.get(profileName)!.sourceProfileName;
    if (source !== null && resolved.has(source) && !cyclic.has(profileName))
      edges.push({ profileName, sourceProfileName: source });
  }
  for (const profileName of nodeNames)
    for (const ancestor of chainsByProfile[profileName].chain.slice(0, -1))
      descendantsByProfile[ancestor].push(profileName);
  return {
    nodeNames,
    edges,
    chainsByProfile,
    descendantsByProfile,
    cyclicProfileNames: nodeNames.filter((name) => cyclic.has(name)),
  };
};

export function resolveConfiguration(parsed: ParsedIni): WorkflowGraph {
  const graphDiagnostics: Diagnostic[] = [...parsed.diagnostics];
  const byName = new Map(parsed.profiles.map((p) => [p.name, p]));
  const sourceNames = new Set<string>();
  for (const p of parsed.profiles) {
    const source = clean(p.values.source_profile);
    if (source) sourceNames.add(normalizeProfileName(source));
  }
  const resolved = new Map<string, ResolvedRoleProfile>();
  const targetRegions = new Map<string, string | null>();
  const baseValid = new Map<string, boolean>();
  const visiting = new Set<string>();
  const cyclic = new Set<string>();
  const resolve = (raw: IniProfile): ResolvedRoleProfile => {
    const cached = resolved.get(raw.name);
    if (cached) return cached;
    if (visiting.has(raw.name)) {
      cyclic.add(raw.name);
      const cyc = empty(raw);
      resolved.set(raw.name, cyc);
      baseValid.set(raw.name, false);
      return cyc;
    }
    visiting.add(raw.name);
    const out: Diagnostic[] = [],
      v = raw.values;
    const {
      arn,
      login,
      id,
      ssoId,
      ssoRole,
      splitRole,
      assignmentRole,
      account: directAccount,
      role: directRole,
    } = readTargetParts(v);
    if (v.role_arn !== undefined && !arn)
      add(out, "INVALID_VALUE", raw.name, "role_arn");
    if (v.aws_account_id !== undefined && !id)
      add(out, "INVALID_VALUE", raw.name, "aws_account_id");
    const baseAlias =
      v.aws_account_alias === undefined
        ? null
        : accountToken(v.aws_account_alias);
    if (v.aws_account_alias !== undefined && !baseAlias)
      add(out, "INVALID_VALUE", raw.name, "aws_account_alias");
    if (v.sso_account_id !== undefined && !ssoId)
      add(out, "INVALID_VALUE", raw.name, "sso_account_id");
    const splitAccount = id;
    if (
      arn &&
      splitAccount &&
      splitRole &&
      (splitAccount !== arn.account || splitRole !== arn.role)
    )
      add(out, "PROFILE_TARGET_CONFLICT", raw.name);
    const sourceName = clean(v.source_profile)
      ? normalizeProfileName(v.source_profile as string)
      : null;
    const source = sourceName ? byName.get(sourceName) : undefined;
    if (sourceName && !source)
      add(
        out,
        "PROFILE_REFERENCE_MISSING",
        raw.name,
        "source_profile",
        "error",
        `source_profile "${clipped(sourceName, MAX_SHOWN_PROFILE_NAME)}" is not defined in this configuration.`,
      );
    const base = source ? resolve(source) : null;
    if (cyclic.has(raw.name))
      add(out, "PROFILE_REFERENCE_CYCLE", raw.name, "source_profile");
    const sourceOkay =
      !sourceName || Boolean(source && baseValid.get(sourceName));
    if (sourceName && !sourceOkay)
      add(
        out,
        "PROFILE_UNUSABLE",
        raw.name,
        "source_profile",
        "error",
        source
          ? `source_profile "${clipped(sourceName, MAX_SHOWN_PROFILE_NAME)}" cannot be used as a base: it has no account of its own, or its own definition is rejected.`
          : `source_profile "${clipped(sourceName, MAX_SHOWN_PROFILE_NAME)}" is not defined in this configuration.`,
      );
    const projectMade = clean(v.sws_source) === PROJECT_PROVIDER_ID;
    const isBase = sourceNames.has(raw.name) || login || projectMade;
    const projectRoot =
      (projectMade || login) &&
      sourceName === null &&
      !isSsoProfile(v) &&
      v.role_arn === undefined &&
      /^\d{12}$/.test(id ?? "") &&
      splitRole !== null &&
      clean(v.target_role_name) === null;
    const targetRoleName = isBase
      ? (clean(v.target_role_name) ?? assignmentRole)
      : (clean(v.target_role_name) ??
        directRole ??
        base?.targetRoleName ??
        null);
    const targetRegion =
      clean(v.target_region) ??
      (sourceName ? (targetRegions.get(sourceName) ?? null) : null);
    const ownIdentity = isBase ? (id ?? ssoId ?? baseAlias) : directAccount;
    const profile: ResolvedRoleProfile = {
      profileName: raw.name,
      accountRef: (isBase ? ownIdentity : directAccount) ?? "",
      roleName: directRole ?? targetRoleName ?? "",
      displayName: clean(v.role_name_display ?? v.display_name),
      sourceProfileName: sourceName,
      sourceIdentityMatcher:
        isBase && ownIdentity
          ? {
              accountRef: ownIdentity,
              roleName: splitRole ? matcherRole(splitRole) : null,
            }
          : (base?.sourceIdentityMatcher ??
            (base &&
            baseValid.get(sourceName ?? "") &&
            (base.accountRef || base.sourceIdentityMatcher)
              ? {
                  accountRef:
                    base.accountRef || base.sourceIdentityMatcher!.accountRef,
                  roleName: base.roleName ? matcherRole(base.roleName) : null,
                }
              : null)),
      targetRoleName,
      region: clean(v.region) ?? targetRegion,
      color: validColor(v.color, raw.name, out),
      colorTag: null,
      image: validImage(v.image, raw.name, out),
      arwAutoRenew: strictBool(
        v.sws_auto_renew,
        raw.name,
        "sws_auto_renew",
        out,
      ),
      arwSource: clean(v.sws_source),
      arwPriority: priority(v.sws_priority, raw.name, out),
      priorityTag: null,
      tags: profileTags(v.sws_tags, raw.name, out),
      accountName: accountDisplayName(v.aws_account_name, raw.name, out),
      usable: false,
      identityCenter: isSsoProfile(v),
      identityCenterBase:
        ssoId && ssoRole ? { accountId: ssoId, roleName: ssoRole } : null,
      roleSessionName: sessionName(v.role_session_name, raw.name, out),
      diagnostics: out,
    };
    const invalid = out.some(
      (d) => d.severity === "error" && d.code !== "INVALID_BOOLEAN",
    );
    const validIdentity = Boolean(isBase ? ownIdentity : directAccount);
    const validBase = Boolean(ownIdentity) && !invalid && sourceOkay;
    profile.usable = projectRoot
      ? validBase
      : validIdentity && Boolean(targetRoleName) && sourceOkay && !invalid;
    baseValid.set(raw.name, validBase);
    targetRegions.set(raw.name, targetRegion);
    if (
      !profile.usable &&
      !(isBase && validBase) &&
      !isSsoProfile(v) &&
      !out.some((d) => d.code === "PROFILE_UNUSABLE")
    )
      add(
        out,
        "PROFILE_UNUSABLE",
        raw.name,
        undefined,
        "error",
        isBase && !ownIdentity && directAccount
          ? `Referenced as a source_profile, so it has to say which identity it is: role_arn names the role to assume, not the account this profile is reached from. Write it as aws_account_id + role_name, and put the role it assumes in target_role_name.`
          : !validIdentity && !targetRoleName
            ? "No account and no role: give it role_arn, or aws_account_id and role_name."
            : !validIdentity
              ? "No account: give it role_arn, or aws_account_id."
              : !targetRoleName
                ? "No role to assume: give it role_arn, or role_name."
                : "Profile is not usable.",
      );
    resolved.set(raw.name, profile);
    visiting.delete(raw.name);
    return profile;
  };
  for (const raw of parsed.profiles) resolve(raw);
  let changed = true;
  while (changed) {
    changed = false;
    for (const raw of parsed.profiles) {
      const p = resolved.get(raw.name)!;
      const source = p.sourceProfileName;
      if (source && !baseValid.get(source) && p.usable) {
        p.usable = false;
        add(
          p.diagnostics,
          "PROFILE_UNUSABLE",
          p.profileName,
          "source_profile",
          "error",
          `source_profile "${clipped(source, MAX_SHOWN_PROFILE_NAME)}" is not usable, so nothing can be assumed through it.`,
        );
        changed = true;
      }
    }
  }
  const profilesByName: Record<string, ResolvedRoleProfile> = {};
  for (const raw of parsed.profiles)
    profilesByName[raw.name] = resolved.get(raw.name)!;
  const entries: string[] = [];
  for (const raw of parsed.profiles) {
    const p = profilesByName[raw.name];
    if (p.usable) entries.push(p.profileName);
    graphDiagnostics.push(...p.diagnostics);
  }
  return {
    profilesByName,
    entryProfileNames: entries,
    dependencyGraph: buildDependencyGraph(resolved, baseValid),
    diagnostics: graphDiagnostics,
  };
}
export function resolveIni(
  input: string,
  mode: IniParseMode = "strict",
): WorkflowGraph {
  return resolveConfiguration(parseIni(input, mode));
}
export function describesIdentityCenter(graph: WorkflowGraph): boolean {
  return Object.values(graph.profilesByName).some(
    (profile) => profile.identityCenter,
  );
}

export function hasUsableSwitchableProfile(graph: WorkflowGraph): boolean {
  const bases = new Set(
    Object.values(graph.profilesByName).flatMap((p) =>
      p.sourceProfileName ? [p.sourceProfileName] : [],
    ),
  );
  return Object.values(graph.profilesByName).some(
    (p) => p.usable && !bases.has(p.profileName),
  );
}
