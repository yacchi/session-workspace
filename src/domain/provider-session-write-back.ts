import {
  applySessionDeclarations,
  iniLinkNotices,
} from "./derived-identity-center-providers";
import {
  isEmittableIniName,
  isEmittableIniValue,
  parseIni,
  type ParsedIni,
} from "./ini";
import { formatRolePatterns } from "./fetch-identity-pattern";
import {
  derivedS3FetchIdentity,
  identityCenterConnectionsOfIni,
  sameIdentityCenterConnection,
  sessionSourceKinds,
  sessionUsable,
  SESSION_INI_KEYS,
  type DerivedIdentityCenterConnection,
  type DerivedS3Declaration,
  type DerivedS3Source,
} from "./identity-center-from-config";
import {
  appendIniSections,
  editSsoSession,
  removeIniSection,
  type SsoSessionEdit,
  type SsoSessionEditFailure,
} from "./ini-text-edit";
import { providerIniExport } from "./provider-ini-export";
import {
  canonicalProviderSourceKinds,
  PROVIDER_INTEGRATION_SCHEMA_VERSION,
  type ProviderEntry,
  withSessionTags,
} from "./provider-integration";
import { formatS3Uri, S3_SOURCE_INI_KEYS } from "./s3-configuration";

type S3ProviderEntry = Extract<ProviderEntry, { kind: "s3" }>;

export type ProviderWriteBackFailure =
  | SsoSessionEditFailure
  | "unreadable"
  | "not-expressible";

export type ProviderWriteBack =
  | { ok: true; text: string; entry: S3ProviderEntry }
  | { ok: false; reason: ProviderWriteBackFailure; sessionName: string };

const failure = (
  reason: ProviderWriteBackFailure,
  sessionName: string,
): ProviderWriteBack => ({ ok: false, reason, sessionName });

const readIni = (raw: string): ParsedIni | null => {
  if (raw.trim() === "") return null;
  try {
    return parseIni(raw, "tolerant");
  } catch {
    return null;
  }
};

const connectionNamed = (
  parsed: ParsedIni,
  name: string,
): DerivedIdentityCenterConnection | null =>
  identityCenterConnectionsOfIni(parsed).find(
    (connection) => connection.sessionName === name,
  ) ?? null;

const sameList = (left: readonly string[], right: readonly string[]): boolean =>
  left.length === right.length &&
  left.every((value, index) => value === right[index]);

const sameS3Source = (left: DerivedS3Source, right: DerivedS3Source): boolean =>
  left.region === right.region &&
  left.bucket === right.bucket &&
  left.key === right.key &&
  JSON.stringify(derivedS3FetchIdentity(left)) ===
    JSON.stringify(derivedS3FetchIdentity(right));

export const sessionWriteBackable = (
  raw: string | null,
  sessionName: string,
): boolean => {
  if (raw === null) return false;
  const parsed = readIni(raw);
  if (parsed === null) return false;
  if (connectionNamed(parsed, sessionName) === null) return false;
  return editSsoSession(raw, sessionName, { set: {}, unset: [], rename: null })
    .ok;
};

export const writeProviderEditBack = (
  raw: string,
  current: S3ProviderEntry,
  edited: S3ProviderEntry,
): ProviderWriteBack => {
  const from = current.derivedFrom;
  if (from === null) return failure("session-missing", current.name);

  const to = edited.name !== current.name ? edited.name : from;

  const parsed = readIni(raw);
  if (parsed === null) return failure("unreadable", from);
  const section = connectionNamed(parsed, from);
  if (section === null) return failure("session-missing", from);

  const entry: S3ProviderEntry = withSessionTags(
    { ...edited, derivedFrom: to },
    section.tags.kind === "declared" ? section.tags.tags : null,
  );

  const wantsS3 = entry.sources.includes("s3");
  const fetchIdentity = entry.fetchIdentity;
  const s3Location = {
    region: entry.region,
    bucket: entry.bucket,
    key: entry.key,
  };
  const s3Source: DerivedS3Source | null =
    wantsS3 && fetchIdentity?.kind === "profile"
      ? { ...s3Location, profileName: fetchIdentity.profileName }
      : wantsS3 && fetchIdentity?.kind === "pattern"
        ? {
            ...s3Location,
            accountId: fetchIdentity.accountId,
            rolePatterns: fetchIdentity.rolePatterns,
          }
        : null;
  if (wantsS3 && s3Source === null) {
    return failure("not-expressible", from);
  }

  const deploymentKeys: Record<string, string> = sameIdentityCenterConnection(
    section.deployment,
    entry.awsDeployment,
  )
    ? {}
    : {
        sso_start_url: entry.awsDeployment.startUrl,
        sso_region: entry.awsDeployment.oidcRegion,
      };

  const s3Kept =
    s3Source !== null &&
    section.s3.kind === "declared" &&
    sameS3Source(section.s3.source, s3Source);
  const s3Keys: Record<string, string> =
    s3Source !== null && !s3Kept
      ? {
          [S3_SOURCE_INI_KEYS.url]: formatS3Uri(entry),
          [S3_SOURCE_INI_KEYS.region]: s3Source.region,
          ...("profileName" in s3Source
            ? { [S3_SOURCE_INI_KEYS.profile]: s3Source.profileName }
            : {
                [S3_SOURCE_INI_KEYS.accountId]: s3Source.accountId,
                [S3_SOURCE_INI_KEYS.roleName]: formatRolePatterns(
                  s3Source.rolePatterns,
                ),
              }),
        }
      : {};
  const s3Unset: string[] =
    s3Source !== null && !s3Kept
      ? "profileName" in s3Source
        ? [S3_SOURCE_INI_KEYS.accountId, S3_SOURCE_INI_KEYS.roleName]
        : [S3_SOURCE_INI_KEYS.profile]
      : [];

  const s3Declared: DerivedS3Declaration =
    s3Source !== null ? { kind: "declared", source: s3Source } : section.s3;
  const yieldedSources = sessionSourceKinds({ ...section, s3: s3Declared });
  const sourcesKept =
    yieldedSources !== null &&
    sameList(yieldedSources, canonicalProviderSourceKinds(entry.sources));

  const set: Record<string, string> = {
    ...deploymentKeys,
    ...(sourcesKept
      ? {}
      : { [SESSION_INI_KEYS.sources]: entry.sources.join(",") }),
    ...s3Keys,
  };
  const unset: string[] = [...s3Unset];

  if (Object.values(set).some((value) => !isEmittableIniValue(value))) {
    return failure("not-expressible", from);
  }

  const plan: SsoSessionEdit = {
    set,
    unset,
    rename: to !== from ? to : null,
  };
  const edit = editSsoSession(raw, from, plan);
  if (!edit.ok) {
    return failure(
      edit.reason,
      edit.reason === "name-unusable" || edit.reason === "name-taken"
        ? to
        : from,
    );
  }

  const written = readIni(edit.text);
  const connection = written === null ? null : connectionNamed(written, to);
  if (
    connection === null ||
    !sessionUsable(connection) ||
    !sameIdentityCenterConnection(connection.deployment, entry.awsDeployment) ||
    JSON.stringify(applySessionDeclarations(entry, connection)) !==
      JSON.stringify(entry)
  ) {
    return failure("not-expressible", from);
  }

  return { ok: true, text: edit.text, entry };
};

export type ProviderSessionAppend =
  | { kind: "skip" }
  | {
      kind: "refuse";
      reason: "name-taken" | "name-unusable" | "not-expressible";
      sessionName: string;
    }
  | {
      kind: "append";
      text: string;
      entry: S3ProviderEntry;
      sessionName: string;
    };

const sessionSectionExists = (parsed: ParsedIni, name: string): boolean =>
  parsed.sections.some(
    (section) => section.type === "sso-session" && section.name === name,
  );

export const planProviderSessionAppend = (
  raw: string,
  providers: readonly ProviderEntry[],
  entry: ProviderEntry,
): ProviderSessionAppend => {
  const parsed = readIni(raw);
  if (parsed === null) return { kind: "skip" };
  if (entry.kind !== "s3") return { kind: "skip" };
  if (entry.derivedFrom !== null) return { kind: "skip" };
  if (
    entry.sources.includes("s3") &&
    entry.fetchIdentity?.kind !== "profile" &&
    entry.fetchIdentity?.kind !== "pattern"
  ) {
    return { kind: "skip" };
  }
  const sessionName = entry.name;
  if (!isEmittableIniName(sessionName)) {
    return { kind: "refuse", reason: "name-unusable", sessionName };
  }

  const held = providers.some(
    (other) =>
      other.id !== entry.id &&
      other.kind === "s3" &&
      other.derivedFrom === sessionName,
  );
  if (sessionSectionExists(parsed, sessionName)) {
    const connection = connectionNamed(parsed, sessionName);
    if (
      connection !== null &&
      !held &&
      sameIdentityCenterConnection(entry.awsDeployment, connection.deployment)
    ) {
      return { kind: "skip" };
    }
    return { kind: "refuse", reason: "name-taken", sessionName };
  }
  if (held) return { kind: "refuse", reason: "name-taken", sessionName };

  const notices = iniLinkNotices(
    {
      schemaVersion: PROVIDER_INTEGRATION_SCHEMA_VERSION,
      providers: [...providers],
    },
    parsed,
  );
  if (notices.has(entry.id)) return { kind: "skip" };

  const linked: S3ProviderEntry = withSessionTags(
    { ...entry, derivedFrom: sessionName },
    null,
  );
  const text = appendIniSections(raw, providerIniExport([entry], parsed));
  const written = readIni(text);
  const connection =
    written === null ? null : connectionNamed(written, sessionName);
  if (
    written === null ||
    connection === null ||
    !sessionUsable(connection) ||
    !sameIdentityCenterConnection(connection.deployment, entry.awsDeployment) ||
    JSON.stringify(applySessionDeclarations(linked, connection)) !==
      JSON.stringify(linked)
  ) {
    return { kind: "refuse", reason: "not-expressible", sessionName };
  }

  return { kind: "append", text, entry: linked, sessionName };
};

export type ProviderSessionRemoval =
  | { ok: true; text: string | null }
  | { ok: false; reason: ProviderWriteBackFailure; sessionName: string };

export const removeProviderSession = (
  raw: string,
  sessionName: string,
): ProviderSessionRemoval => {
  if (readIni(raw) === null) return { ok: true, text: null };
  const edit = removeIniSection(raw, {
    type: "sso-session",
    name: sessionName,
  });
  if (!edit.ok) {
    if (edit.reason === "section-missing") return { ok: true, text: null };
    if (edit.reason === "section-repeated") {
      return { ok: false, reason: "session-repeated", sessionName };
    }
    return { ok: false, reason: "layout-unsupported", sessionName };
  }
  const written = readIni(edit.text);
  if (
    (written === null && edit.text.trim() !== "") ||
    (written !== null && sessionSectionExists(written, sessionName))
  ) {
    return { ok: false, reason: "not-expressible", sessionName };
  }
  return { ok: true, text: edit.text };
};
