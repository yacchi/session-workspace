import type { ParsedIni } from "../domain/ini";
import {
  defaultIdentityCenterMethod,
  withIdentityCenterMethod,
} from "../domain/identity-center-authorization";
import { planProviderSave } from "../domain/provider-save-write-back";
import {
  portalSessionIni,
  portalSessionName,
} from "../domain/portal-tab-session";
import type { ProviderEntry } from "../domain/provider-integration";
import type { ProviderCopy } from "./provider-ui";
import { buildProviderEntry } from "./provider-ui";

export interface ManualWrite {
  text: string;
  failed: (text: ProviderCopy) => string;
}

export interface GrantedSave {
  saved: ProviderEntry;
  next: ProviderEntry[];
  manualWrite: ManualWrite | null;
}

export interface GrantedSaveHooks {
  giveBack(): Promise<unknown>;
  publish(providers: ProviderEntry[]): Promise<boolean>;
  saved(entry: ProviderEntry): void;
  writeManual(write: ManualWrite): Promise<void>;
  connect(providerId: string): Promise<void>;
}

export const saveGrantedProvider = async (
  plan: GrantedSave,
  hooks: GrantedSaveHooks,
): Promise<void> => {
  if (!(await hooks.publish(plan.next))) {
    await hooks.giveBack();
    return;
  }
  hooks.saved(plan.saved);
  if (plan.manualWrite !== null) await hooks.writeManual(plan.manualWrite);
  await hooks.connect(plan.saved.id);
};

export interface PortalTarget {
  startUrl: string;
  sessionName: string | null;
  deployment: Parameters<typeof withIdentityCenterMethod>[0] | null;
}

export interface PortalSaveContext {
  providers: readonly ProviderEntry[];
  manual: ParsedIni | null;
  appliedText: string | null;
}

export type PortalPlan =
  | ({ kind: "planned"; name: string } & GrantedSave)
  | { kind: "refused"; sessionName: string };

export const refusedPortalSave = (
  startUrl: string,
  providers: readonly ProviderEntry[],
): Extract<PortalPlan, { kind: "refused" }> => ({
  kind: "refused",
  sessionName: portalSessionName(startUrl, providers, null),
});

export const planPortalSave = (
  target: PortalTarget,
  context: PortalSaveContext,
): PortalPlan | null => {
  const { providers, manual, appliedText } = context;
  const name =
    target.sessionName ?? portalSessionName(target.startUrl, providers, manual);
  const blank = (appliedText ?? "").trim() === "";
  if (!blank && manual === null) return { kind: "refused", sessionName: name };
  const { deployment } = target;
  if (deployment === null) return null;
  const raw = blank
    ? portalSessionIni(name, target.startUrl, deployment.oidcRegion)
    : (appliedText ?? "");
  const built = buildProviderEntry(
    {
      id: null,
      name,
      kind: "s3",
      enabled: true,
      sources: ["identity-center"],
      s3: null,
      deployment: withIdentityCenterMethod(
        deployment,
        defaultIdentityCenterMethod(deployment.startUrl),
      ),
      fetchIdentity: null,
      endpoint: "",
      derivedFrom: blank ? name : target.sessionName,
    },
    providers.map((entry) => entry.id),
  );
  if (built === null) return null;
  const plan = planProviderSave(raw, [...providers, built], null, built);
  if (plan.kind === "refuse")
    return { kind: "refused", sessionName: plan.sessionName };
  return {
    kind: "planned",
    name,
    saved: plan.entry,
    next: [...providers, plan.entry],
    manualWrite:
      plan.kind === "write" || blank
        ? {
            text: plan.kind === "write" ? plan.text : raw,
            failed: (text) => text.iniWriteBackFailed(name),
          }
        : null,
  };
};
