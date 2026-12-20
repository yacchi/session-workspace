import { parseIni, type ParsedIni } from "../domain/ini";
import type {
  ProviderEntry,
  ProviderIntegrationSettings,
} from "../domain/provider-integration";
import {
  linkSameNamedProviders,
  refreshDerivedProviders,
} from "../domain/derived-identity-center-providers";
import { projectProviderFromIni } from "../domain/project-provider-from-ini";
import { describeIniSessionProblems } from "./ini-session-problems";
import type { ProviderCopy } from "./provider-ui";

export interface ManualProviderRefreshPorts {
  settings: () => ProviderIntegrationSettings | null;
  copy: () => ProviderCopy;
  setStatus: (text: string, alert?: boolean) => void;
  save: (
    providers: ProviderEntry[],
  ) => Promise<ProviderIntegrationSettings | null>;
  adopt: (settings: ProviderIntegrationSettings) => void;
  derivesProject: () => Promise<boolean>;
}

export const manualConfigurationOf = (rawIni: string): ParsedIni | null => {
  if (rawIni.trim() === "")
    return { profiles: [], sections: [], diagnostics: [] };
  try {
    return parseIni(rawIni, "tolerant", { allowNoProfiles: true });
  } catch {
    return null;
  }
};

export const appliedManualTextOf = (rawIni: string | null): string | null =>
  rawIni === null || rawIni.trim() === "" ? null : rawIni;

export const createManualProviderRefresh = (
  ports: ManualProviderRefreshPorts,
): ((parsed: ParsedIni | null, enabled?: boolean) => Promise<void>) => {
  let warned = false;
  return async (parsed, enabled = false) => {
    const current = ports.settings();
    const refreshed =
      current === null || parsed === null
        ? null
        : refreshDerivedProviders(current, parsed, enabled);
    const text = ports.copy();
    const warning =
      refreshed === null
        ? ""
        : [
            refreshed.orphaned.length > 0
              ? text.providersOrphaned(String(refreshed.orphaned.length))
              : "",
            describeIniSessionProblems(text, refreshed.problems),
          ]
            .filter((part) => part !== "")
            .join(" ");
    if (warning !== "") {
      ports.setStatus(warning, true);
      warned = true;
    } else if (warned) {
      ports.setStatus("");
      warned = false;
    }
    if (refreshed === null) return;
    const projected =
      enabled && (await ports.derivesProject())
        ? projectProviderFromIni(refreshed.settings, parsed)
        : null;
    if (
      refreshed.updated.length + refreshed.unlinked.length === 0 &&
      projected === null
    )
      return;
    const saved = await ports.save((projected ?? refreshed.settings).providers);
    if (saved === null) return;
    ports.adopt(saved);
    if (warning === "") {
      const status = [
        refreshed.updated.length > 0
          ? text.providersRefreshed(String(refreshed.updated.length))
          : "",
        refreshed.unlinked.length > 0
          ? text.providersUnlinked(String(refreshed.unlinked.length))
          : "",
      ]
        .filter((part) => part !== "")
        .join(" ");
      ports.setStatus(status);
    }
  };
};

export const createManualProviderLink = (
  ports: ManualProviderRefreshPorts,
): ((parsed: ParsedIni | null) => Promise<void>) => {
  return async (parsed) => {
    const current = ports.settings();
    if (current === null || parsed === null) return;
    const { settings, linked } = linkSameNamedProviders(current, parsed);
    const projected = (await ports.derivesProject())
      ? projectProviderFromIni(settings, parsed)
      : null;
    if (linked.length === 0 && projected === null) return;
    const saved = await ports.save((projected ?? settings).providers);
    if (saved === null) return;
    ports.adopt(saved);
    if (linked.length > 0)
      ports.setStatus(ports.copy().providersRefreshed(String(linked.length)));
  };
};
