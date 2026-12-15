import { connectPermissionOrigins } from "./provider-connect-permissions";
import type { ProviderIntegrationSettings } from "../domain/provider-integration";

export interface HostPermissionLedger {
  granted(): Promise<string[]>;
  remove(origin: string): Promise<boolean>;
  optionalPatterns(): string[];
  watch(listener: () => void): void;
}

export class ChromeHostPermissionLedger implements HostPermissionLedger {
  async granted(): Promise<string[]> {
    return (await chrome.permissions.getAll()).origins ?? [];
  }

  async remove(origin: string): Promise<boolean> {
    return chrome.permissions.remove({ origins: [origin] });
  }

  optionalPatterns(): string[] {
    try {
      const manifest = chrome.runtime.getManifest();
      return "optional_host_permissions" in manifest
        ? (manifest.optional_host_permissions ?? [])
        : [];
    } catch {
      return [];
    }
  }

  watch(listener: () => void): void {
    try {
      if (
        typeof chrome.permissions?.onAdded?.addListener !== "function" ||
        typeof chrome.permissions?.onRemoved?.addListener !== "function"
      ) {
        return;
      }
      chrome.permissions.onAdded.addListener(listener);
      chrome.permissions.onRemoved.addListener(listener);
    } catch {
      return;
    }
  }
}

const ORIGIN_PATTERN =
  /^([a-z*][a-z0-9+.-]*):\/\/(\*|(?:\*\.)?[^/:*]+)(?::(\*|[0-9]+))?(\/.*)$/i;

interface ParsedOrigin {
  scheme: string;
  host: string;
  port: string | undefined;
  path: string;
}

const parseOrigin = (value: unknown): ParsedOrigin | null => {
  if (typeof value !== "string") return null;
  const match = ORIGIN_PATTERN.exec(value);
  if (!match) return null;
  const [, scheme, host, port, path] = match;
  return {
    scheme: scheme.toLowerCase(),
    host: host.toLowerCase(),
    port,
    path,
  };
};

const schemeCovers = (pattern: string, origin: string): boolean =>
  pattern === "*"
    ? ["http", "https", "*"].includes(origin)
    : pattern === origin;

const hostCovers = (pattern: string, origin: string): boolean => {
  if (pattern === "*") return true;
  if (pattern.startsWith("*.")) {
    const suffix = pattern.slice(2);
    if (origin.startsWith("*.")) {
      const host = origin.slice(2);
      return host === suffix || host.endsWith(`.${suffix}`);
    }
    if (origin === "*") return false;
    return origin === suffix || origin.endsWith(`.${suffix}`);
  }
  return pattern === origin;
};

const portCovers = (
  pattern: string | undefined,
  origin: string | undefined,
): boolean => pattern === undefined || pattern === "*" || pattern === origin;

const pathCovers = (pattern: string, origin: string): boolean => {
  if (pattern === "/*") return true;
  if (pattern.endsWith("*")) return origin.startsWith(pattern.slice(0, -1));
  return pattern === origin;
};

export const originPatternCovers = (
  pattern: string,
  origin: string,
): boolean => {
  const covering = parseOrigin(pattern);
  const covered = parseOrigin(origin);
  if (!covering || !covered) return false;
  return (
    schemeCovers(covering.scheme, covered.scheme) &&
    hostCovers(covering.host, covered.host) &&
    portCovers(covering.port, covered.port) &&
    pathCovers(covering.path, covered.path)
  );
};

export interface GrantedOrigin {
  origin: string;
  providerIds: string[];
  organization?: true;
}

export interface GrantedHostAccess {
  installTime: string[];
  optional: GrantedOrigin[];
}

const unique = (values: readonly string[]): string[] => [...new Set(values)];

const requiredOriginsOf = (
  settings: ProviderIntegrationSettings,
  providerId: string,
): string[] => connectPermissionOrigins(settings, providerId);

export const describeGrantedHostAccess = (
  granted: readonly string[],
  optionalPatterns: readonly string[],
  settings: ProviderIntegrationSettings,
  organizationOrigin: string | null = null,
): GrantedHostAccess => {
  const installTime: string[] = [];
  const optional: GrantedOrigin[] = [];
  for (const origin of unique(granted)) {
    if (
      optionalPatterns.some((pattern) => originPatternCovers(pattern, origin))
    ) {
      optional.push({
        origin,
        providerIds: settings.providers
          .filter((entry) =>
            requiredOriginsOf(settings, entry.id).some((required) =>
              originPatternCovers(origin, required),
            ),
          )
          .map((entry) => entry.id),
        ...(organizationOrigin !== null &&
        originPatternCovers(origin, organizationOrigin)
          ? { organization: true as const }
          : {}),
      });
    } else {
      installTime.push(origin);
    }
  }
  return { installTime, optional };
};

export const originsNoProviderNeeds = (
  candidates: readonly string[],
  settings: ProviderIntegrationSettings,
): string[] => {
  const required = settings.providers.flatMap((entry) =>
    requiredOriginsOf(settings, entry.id),
  );
  return unique(candidates).filter(
    (candidate) =>
      !required.some((origin) => originPatternCovers(candidate, origin)),
  );
};

export const originsReturnedBy = (
  previous: ProviderIntegrationSettings,
  next: ProviderIntegrationSettings,
): string[] => {
  const dropped = previous.providers.flatMap((entry) => {
    const kept = requiredOriginsOf(next, entry.id);
    return requiredOriginsOf(previous, entry.id).filter(
      (origin) => !kept.includes(origin),
    );
  });
  return originsNoProviderNeeds(unique(dropped), next);
};

export const returnHostPermissions = async (
  origins: readonly string[],
  settings: ProviderIntegrationSettings | null,
  ledger: HostPermissionLedger,
): Promise<string[]> => {
  const removed: string[] = [];
  if (settings === null || origins.length === 0) return removed;
  try {
    const candidates = originsNoProviderNeeds(origins, settings);
    if (candidates.length === 0) return removed;
    const granted = await ledger.granted();
    const patterns = ledger.optionalPatterns();
    for (const candidate of candidates) {
      if (!granted.includes(candidate)) continue;
      if (!patterns.some((pattern) => originPatternCovers(pattern, candidate)))
        continue;
      if (await ledger.remove(candidate)) removed.push(candidate);
    }
  } catch {
    return removed;
  }
  return removed;
};
