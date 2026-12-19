import { diagnostic, type Diagnostic } from "../domain/diagnostics";
import {
  resolveProfileRolePatterns,
  type AssignedRolesLookup,
} from "../domain/profile-role-patterns";
import { IniParseError, parseIni, type IniParseMode } from "../domain/ini";
import {
  separateProfileSpacesInIni,
  type ProfileSpaceContext,
} from "../domain/profile-spaces";
import {
  describesIdentityCenter,
  hasUsableSwitchableProfile,
  resolveConfiguration,
  type WorkflowGraph,
} from "../domain/configuration";
import { applyTagRules } from "../domain/tag-rules";
import {
  DEFAULT_UI_SETTINGS,
  type TagRuleSettings,
} from "../domain/ui-settings";
export interface ActiveConfiguration {
  schemaVersion: 1;
  rawIni: string;
  revision: number;
  graph: WorkflowGraph;
  diagnostics: Diagnostic[];
}
export interface ConfigurationRepository {
  read(): Promise<ActiveConfiguration | null>;
  write(value: ActiveConfiguration): Promise<void>;
}
export type ActivationResult =
  | { ok: true; active: ActiveConfiguration }
  | {
      ok: false;
      diagnostics: Diagnostic[];
      active: ActiveConfiguration | null;
    };
export type ConfigurationInspection =
  | { ok: true; graph: WorkflowGraph }
  | { ok: false; diagnostics: Diagnostic[] };
const parseFailed = (): Diagnostic =>
  diagnostic("CONFIG_PARSE_FAILED", "Configuration could not be activated.");
export const inspectConfiguration = (
  rawIni: string,
  mode: IniParseMode,
): ConfigurationInspection => {
  try {
    const graph = resolveConfiguration(parseIni(rawIni, mode));
    if (hasUsableSwitchableProfile(graph) || describesIdentityCenter(graph))
      return { ok: true, graph };
    return {
      ok: false,
      diagnostics: [
        ...graph.diagnostics,
        diagnostic(
          "NO_USABLE_PROFILE",
          "No usable switchable profile is available.",
        ),
      ],
    };
  } catch (error) {
    return {
      ok: false,
      diagnostics:
        error instanceof IniParseError
          ? [...error.diagnostics]
          : [parseFailed()],
    };
  }
};
export type TagRulesReader = () => Promise<TagRuleSettings>;

export interface TagRulesCache {
  read: TagRulesReader;
  set(settings: TagRuleSettings): void;
}

export const cacheTagRules = (read: TagRulesReader): TagRulesCache => {
  let entry: Promise<TagRuleSettings> | null = null;
  return {
    read: () => {
      if (entry) return entry;
      const pending = read();
      entry = pending;
      pending.catch(() => {
        if (entry === pending) entry = null;
      });
      return pending;
    },
    set: (settings) => {
      entry = Promise.resolve(settings);
    },
  };
};
export class ConfigurationService {
  private activationQueue: Promise<void> = Promise.resolve();
  constructor(
    private readonly repository: ConfigurationRepository,
    private readonly tagRules?: TagRulesReader,
    private readonly profileSpaces?: () => Promise<ProfileSpaceContext>,
    private readonly assignedRoles?: AssignedRolesLookup,
  ) {}
  async getActive(): Promise<ActiveConfiguration | null> {
    const active = await this.repository.read();
    return active && this.withTagRules(active);
  }
  async applyTagRules(graph: WorkflowGraph): Promise<WorkflowGraph> {
    return applyTagRules(graph, await this.readTagRules());
  }
  private async readTagRules(): Promise<TagRuleSettings> {
    try {
      return (await this.tagRules?.()) ?? DEFAULT_UI_SETTINGS;
    } catch {
      return DEFAULT_UI_SETTINGS;
    }
  }
  private async withTagRules(
    active: ActiveConfiguration,
  ): Promise<ActiveConfiguration> {
    return { ...active, graph: await this.applyTagRules(active.graph) };
  }
  activateManual(rawIni: string): Promise<ActivationResult> {
    return this.activate(rawIni, "strict", false);
  }
  activateProvided(rawIni: string): Promise<ActivationResult> {
    return this.activate(rawIni, "tolerant", true);
  }
  private async separated(rawIni: string): Promise<string> {
    if (!this.profileSpaces) return rawIni;
    const context = await this.profileSpaces();
    try {
      return separateProfileSpacesInIni(rawIni, context);
    } catch (error) {
      if (error instanceof IniParseError) return rawIni;
      throw error;
    }
  }
  private activate(
    rawIni: string,
    mode: IniParseMode,
    separate: boolean,
  ): Promise<ActivationResult> {
    const operation = async (): Promise<ActivationResult> => {
      const previous = await this.getActive();
      try {
        const patterns = this.assignedRoles
          ? await resolveProfileRolePatterns(rawIni, this.assignedRoles)
          : { text: rawIni, diagnostics: [] };
        const text = separate
          ? await this.separated(patterns.text)
          : patterns.text;
        const inspection = inspectConfiguration(text, mode);
        if (!inspection.ok)
          return {
            ok: false,
            active: previous,
            diagnostics: inspection.diagnostics,
          };
        const active: ActiveConfiguration = {
          schemaVersion: 1,
          rawIni: text,
          revision: (previous?.revision ?? 0) + 1,
          graph:
            patterns.diagnostics.length === 0
              ? inspection.graph
              : {
                  ...inspection.graph,
                  diagnostics: [
                    ...inspection.graph.diagnostics,
                    ...patterns.diagnostics,
                  ],
                },
          diagnostics: [
            ...inspection.graph.diagnostics,
            ...patterns.diagnostics,
          ],
        };
        await this.repository.write(active);
        return { ok: true, active: await this.withTagRules(active) };
      } catch {
        return {
          ok: false,
          active: previous,
          diagnostics: [parseFailed()],
        };
      }
    };
    const queued = this.activationQueue.then(operation, operation);
    this.activationQueue = queued.then(
      () => undefined,
      () => undefined,
    );
    return queued;
  }
}
