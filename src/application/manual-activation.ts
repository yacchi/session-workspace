import {
  carriesProfilesOf,
  changesOnlySettings,
} from "../domain/settings-only-change";
import type { WorkflowGraph } from "../domain/configuration";
import {
  inspectConfiguration,
  type ActiveConfiguration,
} from "./configuration-service";

export interface ManualActivationPorts {
  readManualIni(): Promise<string | null>;
  writeManualIni(rawIni: string): Promise<boolean>;
  readActive(): Promise<ActiveConfiguration | null>;
  applyTagRules(graph: WorkflowGraph): Promise<WorkflowGraph>;
  recompose(): Promise<boolean>;
}

export type ManualActivationOutcome =
  | { kind: "settings-only"; active: ActiveConfiguration }
  | { kind: "recomposed"; active: ActiveConfiguration }
  | { kind: "recompose-failed" }
  | { kind: "not-handled" };

export const activateManualThroughComposition = async (
  ports: ManualActivationPorts,
  rawIni: string,
): Promise<ManualActivationOutcome> => {
  const inspection = inspectConfiguration(rawIni, "strict", true);
  if (!inspection.ok) return { kind: "not-handled" };
  const [previousManualIni, current] = await Promise.all([
    ports.readManualIni().catch(() => null),
    ports.readActive().catch(() => null),
  ]);
  const settingsOnly =
    current !== null &&
    previousManualIni !== null &&
    changesOnlySettings(previousManualIni, rawIni) &&
    carriesProfilesOf(current.rawIni, rawIni);
  if (!(await ports.writeManualIni(rawIni).catch(() => false)))
    return { kind: "not-handled" };
  const manualView = async (
    revision: number,
  ): Promise<ActiveConfiguration> => ({
    schemaVersion: 1,
    rawIni,
    revision,
    graph: await ports.applyTagRules(inspection.graph),
    diagnostics: inspection.graph.diagnostics,
  });
  if (settingsOnly)
    return {
      kind: "settings-only",
      active: await manualView(current.revision),
    };
  if (!(await ports.recompose().catch(() => false)))
    return { kind: "recompose-failed" };
  const composed = await ports.readActive().catch(() => null);
  return {
    kind: "recomposed",
    active: await manualView(composed?.revision ?? current?.revision ?? 0),
  };
};
