import type {
  AssignmentAccount,
  AssignmentAccountPage,
  AssignmentRolePage,
} from "../domain/identity-center-access";
import {
  validateIdentityCenterAccountId,
  validateIdentityCenterRoleName,
  type IdentityCenterTransportResult,
} from "../domain/identity-center-authorization";
import {
  PORTAL_LIST_PAGE_SIZE,
  type IdentityCenterPortalTransport,
  type PortalAssignmentsListing,
} from "../domain/identity-center-portal";

export const PORTAL_ACCOUNT_RESOURCE_TYPE = "AWS_ACCOUNT";
export const PORTAL_APP_INSTANCES_PATH = "/api/portal/instance/appinstances";

const INSTANCE_ID_PATTERN = /^ins-[A-Za-z0-9]{1,64}$/;
const MAX_PAGE_ELEMENTS = 1_000;
const MAX_TOKEN_LENGTH = 4_096;

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

export const portalProfilesPath = (rolesRef: string): string | null =>
  INSTANCE_ID_PATTERN.test(rolesRef)
    ? "/api/portal/instance/appinstance/" + rolesRef + "/profiles"
    : null;

const isPageSize = (maxResults: number): boolean =>
  Number.isSafeInteger(maxResults) && maxResults > 0;

const readPage = (
  value: unknown,
): { elements: unknown[]; nextToken: string | null } | null => {
  if (
    !plain(value) ||
    !Array.isArray(value.result) ||
    value.result.length > MAX_PAGE_ELEMENTS
  ) {
    return null;
  }
  const token = value.paginationToken;
  if (token === undefined || token === null) {
    return { elements: value.result, nextToken: null };
  }
  if (
    typeof token !== "string" ||
    token.length < 1 ||
    token.length > MAX_TOKEN_LENGTH
  ) {
    return null;
  }
  return {
    elements: value.result,
    nextToken: value.result.length === 0 ? null : token,
  };
};

const accountOf = (element: unknown): AssignmentAccount | null => {
  if (!plain(element)) {
    return null;
  }
  const id = element.id;
  if (typeof id !== "string" || !INSTANCE_ID_PATTERN.test(id)) {
    return null;
  }
  const metadata = element.searchMetadata;
  if (!plain(metadata)) {
    return null;
  }
  const accountId = metadata.AccountId;
  if (!validateIdentityCenterAccountId(accountId)) {
    return null;
  }
  const accountName = metadata.AccountName;
  const emailAddress = metadata.AccountEmail;
  return {
    accountId,
    accountName: typeof accountName === "string" ? accountName : null,
    emailAddress: typeof emailAddress === "string" ? emailAddress : null,
    rolesRef: id,
  };
};

const roleNameOf = (element: unknown): string | null => {
  if (!plain(element)) {
    return null;
  }
  const name = element.name;
  return validateIdentityCenterRoleName(name) ? name : null;
};

export const parsePortalAccountPage = (
  value: unknown,
): AssignmentAccountPage | null => {
  const page = readPage(value);
  if (page === null) {
    return null;
  }
  return {
    accounts: page.elements
      .map(accountOf)
      .filter((account): account is AssignmentAccount => account !== null),
    nextToken: page.nextToken,
  };
};

export const parsePortalRolePage = (
  value: unknown,
): AssignmentRolePage | null => {
  const page = readPage(value);
  if (page === null) {
    return null;
  }
  return {
    roleNames: page.elements
      .map(roleNameOf)
      .filter((name): name is string => name !== null),
    nextToken: page.nextToken,
  };
};

const withoutRepeatedToken = <T extends { nextToken: string | null }>(
  result: IdentityCenterTransportResult<T>,
  nextToken: string | null,
): IdentityCenterTransportResult<T> => {
  if (
    !result.ok ||
    result.value.nextToken === null ||
    result.value.nextToken !== nextToken
  ) {
    return result;
  }
  return { ok: true, value: { ...result.value, nextToken: null } };
};

export class PortalApiAssignmentsListing implements PortalAssignmentsListing {
  constructor(
    private readonly transport: Pick<IdentityCenterPortalTransport, "getJson">,
  ) {}

  async accounts({
    origin,
    maxResults,
    nextToken,
  }: {
    origin: string;
    maxResults: number;
    nextToken: string | null;
  }): Promise<IdentityCenterTransportResult<AssignmentAccountPage>> {
    if (!isPageSize(maxResults)) {
      return { ok: false, code: "CLIENT_REJECTED" };
    }
    const query = new URLSearchParams();
    query.append(
      "max_result",
      String(Math.min(maxResults, PORTAL_LIST_PAGE_SIZE)),
    );
    query.append("resource_type", PORTAL_ACCOUNT_RESOURCE_TYPE);
    if (nextToken !== null) {
      query.append("next_token", nextToken);
    }
    const result = await this.transport.getJson(
      { origin, path: PORTAL_APP_INSTANCES_PATH, query },
      parsePortalAccountPage,
    );
    return withoutRepeatedToken(result, nextToken);
  }

  async roles({
    origin,
    rolesRef,
    maxResults,
    nextToken,
  }: {
    origin: string;
    rolesRef: string;
    maxResults: number;
    nextToken: string | null;
  }): Promise<IdentityCenterTransportResult<AssignmentRolePage>> {
    const path = portalProfilesPath(rolesRef);
    if (path === null || !isPageSize(maxResults)) {
      return { ok: false, code: "CLIENT_REJECTED" };
    }
    const query = new URLSearchParams();
    query.append(
      "max_result",
      String(Math.min(maxResults, PORTAL_LIST_PAGE_SIZE)),
    );
    if (nextToken !== null) {
      query.append("next_token", nextToken);
    }
    const result = await this.transport.getJson(
      { origin, path, query },
      parsePortalRolePage,
    );
    return withoutRepeatedToken(result, nextToken);
  }
}
