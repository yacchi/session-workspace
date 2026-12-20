import { diagnostic, type Diagnostic } from "../domain/diagnostics";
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
export interface ConditionalActivation {
  changed: boolean;
  result: ActivationResult;
}
export type ConfigurationInspection =
  | { ok: true; graph: WorkflowGraph }
  | { ok: false; diagnostics: Diagnostic[] };
const parseFailed = (): Diagnostic =>
  diagnostic("CONFIG_PARSE_FAILED", "Configuration could not be activated.");
export const inspectConfiguration = (
  rawIni: string,
  mode: IniParseMode,
  allowNoProfiles = false,
): ConfigurationInspection => {
  try {
    const parsed = parseIni(rawIni, mode, { allowNoProfiles });
    const graph = resolveConfiguration(parsed);
    if (
      (allowNoProfiles && parsed.profiles.length === 0) ||
      hasUsableSwitchableProfile(graph) ||
      describesIdentityCenter(graph)
    )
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
  async activateManual(rawIni: string): Promise<ActivationResult> {
    return (await this.activate(rawIni, "strict", false, true, false)).result;
  }
  async activateProvided(rawIni: string): Promise<ActivationResult> {
    return (await this.activate(rawIni, "tolerant", true, false, false)).result;
  }
  activateProvidedIfChanged(rawIni: string): Promise<ConditionalActivation> {
    return this.activate(rawIni, "tolerant", true, false, true);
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
    allowNoProfiles: boolean,
    onlyIfChanged: boolean,
  ): Promise<ConditionalActivation> {
    const unchanged = (result: ActivationResult): ConditionalActivation => ({
      changed: false,
      result,
    });
    const operation = async (): Promise<ConditionalActivation> => {
      const previous = await this.getActive();
      try {
        const text = separate ? await this.separated(rawIni) : rawIni;
        if (onlyIfChanged && previous !== null && previous.rawIni === text)
          return unchanged({ ok: true, active: previous });
        const inspection = inspectConfiguration(text, mode, allowNoProfiles);
        if (!inspection.ok)
          return unchanged({
            ok: false,
            active: previous,
            diagnostics: inspection.diagnostics,
          });
        const active: ActiveConfiguration = {
          schemaVersion: 1,
          rawIni: text,
          revision: (previous?.revision ?? 0) + 1,
          graph: inspection.graph,
          diagnostics: inspection.graph.diagnostics,
        };
        await this.repository.write(active);
        return {
          changed: true,
          result: { ok: true, active: await this.withTagRules(active) },
        };
      } catch {
        return unchanged({
          ok: false,
          active: previous,
          diagnostics: [parseFailed()],
        });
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
