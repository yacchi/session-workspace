import { hasExactKeys, keysOf } from "./exact-keys";
import { parseIamName } from "./iam-names";
import type { ConnectedRole } from "./project-entry";
import {
  isScriptAccountName,
  validateScriptProject,
  type ScriptProject,
} from "./script";

export const PROJECT_LISTING_SCHEMA_VERSION = 1 as const;
export const PROJECT_LISTING_KIND = "project-listing" as const;

export interface ProjectListing {
  schemaVersion: typeof PROJECT_LISTING_SCHEMA_VERSION;
  kind: typeof PROJECT_LISTING_KIND;
  projects: ScriptProject[];
}

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const LISTING_KEYS = keysOf<ProjectListing>({
  schemaVersion: "required",
  kind: "required",
  projects: "required",
});

const projectOf = (role: ConnectedRole): ScriptProject | null => {
  if (role.isProject !== true) return null;
  const name = parseIamName(role.roleArn);
  if (
    name?.kind !== "role-arn" ||
    name.partition !== "aws" ||
    name.accountId !== role.accountId
  ) {
    return null;
  }
  const trimmed = role.accountName.trim();
  const project = {
    accountId: role.accountId,
    accountName: isScriptAccountName(trimmed) ? trimmed : "",
    roleArn: role.roleArn,
    idcInstanceArn: role.idcInstanceArn,
  };
  return validateScriptProject(project) ? project : null;
};

const compareText = (left: string, right: string): number =>
  left < right ? -1 : left > right ? 1 : 0;

const byAccountThenRole = (left: ScriptProject, right: ScriptProject): number =>
  compareText(left.accountId, right.accountId) ||
  compareText(left.roleArn, right.roleArn);

export const projectListingOf = (
  roles: readonly ConnectedRole[],
): ProjectListing => {
  const projects: ScriptProject[] = [];
  for (const role of roles) {
    const project = projectOf(role);
    if (project === null) continue;
    const duplicate = projects.some(
      (kept) =>
        kept.accountId === project.accountId &&
        kept.roleArn === project.roleArn,
    );
    if (!duplicate) projects.push(project);
  }
  return {
    schemaVersion: PROJECT_LISTING_SCHEMA_VERSION,
    kind: PROJECT_LISTING_KIND,
    projects: projects.sort(byAccountThenRole),
  };
};

export const validateProjectListing = (
  value: unknown,
): value is ProjectListing =>
  plain(value) &&
  hasExactKeys(value, LISTING_KEYS) &&
  value.schemaVersion === PROJECT_LISTING_SCHEMA_VERSION &&
  value.kind === PROJECT_LISTING_KIND &&
  Array.isArray(value.projects) &&
  value.projects.every((project) => validateScriptProject(project));

export const projectListingText = (listing: ProjectListing): string =>
  JSON.stringify(listing);
