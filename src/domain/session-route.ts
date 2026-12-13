import type { ProfileChain, ResolvedRoleProfile } from "./configuration";
import { opensByProjectEntry } from "./project-entry";
import { stripReservedRoleName } from "./iam-names";

export interface RoutableGraph {
  profilesByName: Record<
    string,
    | Pick<
        ResolvedRoleProfile,
        | "accountRef"
        | "roleName"
        | "identityCenterBase"
        | "sourceProfileName"
        | "usable"
        | "identityCenter"
        | "targetRoleName"
      >
    | undefined
  >;
  dependencyGraph?: {
    chainsByProfile?: Record<string, ProfileChain | undefined>;
  };
}

export type SessionEntryKind =
  | "assignment"
  | "assumed-from-assignment"
  | "chain"
  | "project"
  | "unreachable"
  | "unknown";

export interface SessionRoute {
  entry: SessionEntryKind;
  hops: number | null;
  lengthIsConfigurable: boolean;
}

const chainOf = (
  graph: RoutableGraph,
  profileName: string,
): ProfileChain | null => {
  const chain = graph.dependencyGraph?.chainsByProfile?.[profileName];
  return !chain || chain.cyclic || !chain.reachable ? null : chain;
};

const permissionSet = (role: string): string =>
  stripReservedRoleName(role).toLowerCase();

export const sessionRouteOf = (
  graph: RoutableGraph,
  profileName: string,
): SessionRoute => {
  const profile = graph.profilesByName[profileName];
  if (!profile)
    return { entry: "unreachable", hops: null, lengthIsConfigurable: false };
  if (opensByProjectEntry(profile))
    return { entry: "project", hops: 0, lengthIsConfigurable: false };
  const base = profile.identityCenterBase;
  if (base) {
    if (
      !profile.accountRef ||
      !profile.roleName ||
      !base.accountId ||
      !base.roleName
    )
      return { entry: "unknown", hops: null, lengthIsConfigurable: false };
    const sameAccount = profile.accountRef === base.accountId;
    const sameRole =
      permissionSet(profile.roleName) === permissionSet(base.roleName);
    return sameAccount && sameRole
      ? { entry: "assignment", hops: 0, lengthIsConfigurable: true }
      : {
          entry: "assumed-from-assignment",
          hops: 1,
          lengthIsConfigurable: false,
        };
  }
  const chain = chainOf(graph, profileName);
  if (chain === null)
    return { entry: "unreachable", hops: null, lengthIsConfigurable: false };
  if (graph.profilesByName[chain.rootProfileName]?.identityCenterBase) {
    const root = sessionRouteOf(graph, chain.rootProfileName);
    if (root.entry === "unknown") return root;
    const hops = (root.hops ?? 0) + chain.hopCount;
    return {
      entry: "assumed-from-assignment",
      hops,
      lengthIsConfigurable: hops === 0,
    };
  }
  return { entry: "chain", hops: chain.hopCount, lengthIsConfigurable: false };
};

export const enterableNow = (
  graph: RoutableGraph,
  profileName: string,
  running: ReadonlySet<string>,
): boolean => {
  const route = sessionRouteOf(graph, profileName);
  if (route.entry !== "assumed-from-assignment" || (route.hops ?? 0) < 2)
    return true;
  if (running.has(profileName)) return true;
  const source = graph.profilesByName[profileName]?.sourceProfileName;
  return !!source && running.has(source);
};

export const sessionRouteLabel = (route: SessionRoute): string =>
  route.entry === "project" || route.hops === null
    ? route.entry
    : `${route.entry}+${route.hops}`;
