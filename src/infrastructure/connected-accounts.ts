import { diagnosticErrorCategory } from "../domain/diagnostic-error-category";
import { networkDeadline } from "../domain/network-deadline";
import {
  CONNECTED_ACCOUNTS_URL,
  connectedRolesOf,
  projectEntryMaterialFor,
  type ConnectedRole,
  type ProjectEntryLookup,
} from "../domain/project-entry";
import { readCappedJson } from "./capped-response";

export type ConnectedAccountsRead =
  | { kind: "listed"; roles: ConnectedRole[] }
  | { kind: "unavailable"; status: string };

export const readConnectedAccounts = async (
  fetcher: typeof fetch = (...args) => fetch(...args),
): Promise<ConnectedAccountsRead> => {
  let response: Response;
  try {
    response = await fetcher(CONNECTED_ACCOUNTS_URL, {
      method: "GET",
      credentials: "include",
      signal: networkDeadline(),
    });
  } catch (error) {
    return { kind: "unavailable", status: diagnosticErrorCategory(error) };
  }
  if (!response.ok)
    return { kind: "unavailable", status: String(response.status) };
  const read = await readCappedJson(response);
  if (!read.ok) return { kind: "unavailable", status: read.code };
  const roles = connectedRolesOf(read.value);
  return roles === null
    ? { kind: "unavailable", status: "RESPONSE_UNEXPECTED" }
    : { kind: "listed", roles };
};

export const readProjectEntry = async (
  target: { accountRef: string; roleName: string },
  fetcher?: typeof fetch,
): Promise<ProjectEntryLookup> => {
  const read = await readConnectedAccounts(fetcher);
  if (read.kind === "unavailable") return read;
  const material = projectEntryMaterialFor(read.roles, target);
  return material ? { kind: "listed", material } : { kind: "not-listed" };
};
