import type { IniSection, ParsedIni } from "./ini";
import { formatIni, isEmittableIniName, isEmittableIniValue } from "./ini";
import { formatS3Uri, S3_SOURCE_INI_KEYS } from "./s3-configuration";
import { SESSION_INI_KEYS } from "./identity-center-from-config";
import {
  defaultIdentityCenterMethod,
  identityCenterMethodOf,
} from "./identity-center-authorization";
import type { ProviderEntry } from "./provider-integration";
import { providerEntryTags } from "./provider-integration";

export type IniExportOmissionKind =
  | "not-identity-center"
  | "s3-profile-missing"
  | "method-not-default"
  | "name-not-kept";

export interface IniExportOmission {
  kind: IniExportOmissionKind;
  providerName: string;
  sessionName: string;
}

export interface ProviderIniExport {
  text: string;
  omissions: readonly IniExportOmission[];
}

type S3ProviderEntry = Extract<ProviderEntry, { kind: "s3" }>;

const sanitizeSessionName = (name: string): string =>
  name.replace(/[\]#;\r\n]/g, "-").trim();

const uniqueSessionName = (base: string, used: ReadonlySet<string>): string => {
  const candidate = isEmittableIniName(base) ? base : "provider";
  if (!used.has(candidate)) {
    return candidate;
  }
  let suffix = 2;
  while (used.has(`${candidate}-${suffix}`)) {
    suffix += 1;
  }
  return `${candidate}-${suffix}`;
};

const registrationScopesOf = (
  entry: S3ProviderEntry,
  manual: ParsedIni | null,
): string | null => {
  if (manual === null || entry.derivedFrom === null) {
    return null;
  }
  const source = manual.sections.find(
    (section) =>
      section.type === "sso-session" && section.name === entry.derivedFrom,
  );
  const scopes = source?.values.sso_registration_scopes;
  return scopes !== undefined &&
    scopes.length > 0 &&
    isEmittableIniValue(scopes)
    ? scopes
    : null;
};

const sectionFor = (
  entry: S3ProviderEntry,
  sessionName: string,
  order: number,
  manual: ParsedIni | null,
  omissions: IniExportOmission[],
): IniSection => {
  const values: Record<string, string> = {
    sso_start_url: entry.awsDeployment.startUrl,
    sso_region: entry.awsDeployment.oidcRegion,
  };
  const scopes = registrationScopesOf(entry, manual);
  if (scopes !== null) {
    values.sso_registration_scopes = scopes;
  }
  if (entry.sources.length === 1 && entry.sources[0] === "s3") {
    values[SESSION_INI_KEYS.sources] = "s3";
  }
  if (entry.sources.includes("s3")) {
    values[S3_SOURCE_INI_KEYS.url] = formatS3Uri(entry);
    values[S3_SOURCE_INI_KEYS.region] = entry.region;
    if (entry.fetchIdentity?.kind === "profile") {
      values[S3_SOURCE_INI_KEYS.profile] = entry.fetchIdentity.profileName;
    } else {
      omissions.push({
        kind: "s3-profile-missing",
        providerName: entry.name,
        sessionName,
      });
    }
  }
  const tags = providerEntryTags(entry);
  if (tags.length > 0) {
    values[SESSION_INI_KEYS.tags] = tags.join(",");
  }
  if (
    identityCenterMethodOf(entry.awsDeployment) !==
    defaultIdentityCenterMethod(entry.awsDeployment.startUrl)
  ) {
    omissions.push({
      kind: "method-not-default",
      providerName: entry.name,
      sessionName,
    });
  }
  if (sessionName !== entry.name) {
    omissions.push({
      kind: "name-not-kept",
      providerName: entry.name,
      sessionName,
    });
  }
  return {
    type: "sso-session",
    name: sessionName,
    values,
    subsections: {},
    order,
    line: 0,
  };
};

export const providerIniExport = (
  entries: readonly ProviderEntry[],
  manual: ParsedIni | null,
): ProviderIniExport => {
  const omissions: IniExportOmission[] = [];
  const sections: IniSection[] = [];
  const usedNames = new Set<string>();
  for (const entry of entries) {
    if (entry.kind !== "s3") {
      omissions.push({
        kind: "not-identity-center",
        providerName: entry.name,
        sessionName: "",
      });
      continue;
    }
    const sessionName = uniqueSessionName(
      sanitizeSessionName(entry.derivedFrom ?? entry.name),
      usedNames,
    );
    usedNames.add(sessionName);
    sections.push(
      sectionFor(entry, sessionName, sections.length, manual, omissions),
    );
  }
  return {
    text: formatIni({ profiles: [], sections }),
    omissions,
  };
};
