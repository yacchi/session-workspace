import { applySessionDeclarations } from "./derived-identity-center-providers";
import { isEmittableIniValue, parseIni, type ParsedIni } from "./ini";
import {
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
  editSsoSession,
  type SsoSessionEdit,
  type SsoSessionEditFailure,
} from "./ini-text-edit";
import {
  canonicalProviderSourceKinds,
  providerEntryTags,
  type ProviderEntry,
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
  left.profileName === right.profileName;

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
  const entry: S3ProviderEntry = { ...edited, derivedFrom: to };

  const parsed = readIni(raw);
  if (parsed === null) return failure("unreadable", from);
  const section = connectionNamed(parsed, from);
  if (section === null) return failure("session-missing", from);

  const wantsS3 = entry.sources.includes("s3");
  const fetchIdentity = entry.fetchIdentity;
  const fetchProfile =
    fetchIdentity?.kind === "profile" ? fetchIdentity.profileName : null;
  const s3Source: DerivedS3Source | null =
    wantsS3 && fetchProfile !== null
      ? {
          region: entry.region,
          bucket: entry.bucket,
          key: entry.key,
          profileName: fetchProfile,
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
          [S3_SOURCE_INI_KEYS.profile]: s3Source.profileName,
        }
      : {};

  const s3Declared: DerivedS3Declaration =
    s3Source !== null ? { kind: "declared", source: s3Source } : section.s3;
  const yieldedSources = sessionSourceKinds({ ...section, s3: s3Declared });
  const sourcesKept =
    yieldedSources !== null &&
    sameList(yieldedSources, canonicalProviderSourceKinds(entry.sources));

  const tags = providerEntryTags(entry);
  const tagsKept =
    tags.length > 0 &&
    section.tags.kind === "declared" &&
    section.tags.invalid.length === 0 &&
    !section.tags.overflow &&
    sameList(section.tags.tags, tags);
  const set: Record<string, string> = {
    ...deploymentKeys,
    ...(sourcesKept
      ? {}
      : { [SESSION_INI_KEYS.sources]: entry.sources.join(",") }),
    ...s3Keys,
    ...(tags.length > 0 && !tagsKept
      ? { [SESSION_INI_KEYS.tags]: tags.join(",") }
      : {}),
  };
  const unset: string[] =
    tags.length === 0 && section.tags.kind !== "none"
      ? [SESSION_INI_KEYS.tags]
      : [];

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
