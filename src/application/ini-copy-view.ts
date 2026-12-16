import type { ParsedIni } from "../domain/ini";
import type {
  DerivedS3Problem,
  DerivedSessionProblem,
} from "../domain/identity-center-from-config";
import { MAX_PROFILE_TAGS } from "../domain/configuration";
import type { IniExportOmission } from "../domain/provider-ini-export";
import { providerIniExport } from "../domain/provider-ini-export";
import type { ProviderEntry } from "../domain/provider-integration";
import { tagRulesIni, uiSettingsIni } from "../domain/settings-ini";
import type { TagRule, UiSettings } from "../domain/ui-settings";
import type { ProviderCopy } from "./provider-ui";

export const describeIniS3Problems = (
  copy: ProviderCopy,
  problems: readonly DerivedS3Problem[],
): string =>
  problems
    .map((problem) =>
      problem.problem === "key-variable-invalid"
        ? copy.iniS3Problem(
            problem.sessionName,
            copy.iniS3KeyVariableInvalid(problem.token),
          )
        : copy.iniS3Problem(
            problem.sessionName,
            copy.iniS3ProblemNames[problem.problem],
          ),
    )
    .join(" ");

export const describeIniSessionProblems = (
  copy: ProviderCopy,
  problems: readonly DerivedSessionProblem[],
): string =>
  problems
    .map((problem) => {
      switch (problem.problem) {
        case "sources-empty":
        case "sources-s3-without-url":
          return copy.iniSourcesProblem(
            problem.sessionName,
            copy.iniSourcesProblemNames[problem.problem],
          );
        case "sources-unknown":
          return copy.iniSourcesProblem(
            problem.sessionName,
            copy.iniSourcesUnknown(problem.token),
          );
        case "tags-invalid":
          return copy.iniTagsInvalid(problem.sessionName, problem.token);
        case "tags-overflow":
          return copy.iniTagsOverflow(problem.sessionName, MAX_PROFILE_TAGS);
        default:
          return describeIniS3Problems(copy, [problem]);
      }
    })
    .join(" ");

export const describeIniOmissions = (
  copy: ProviderCopy,
  omissions: readonly IniExportOmission[],
): string =>
  omissions
    .map((omission) =>
      copy.iniOmissions[omission.kind]({
        provider: omission.providerName,
        session: omission.sessionName,
      }),
    )
    .join(" ");

export interface IniCopyOutcome {
  text: string;
  alert: boolean;
}

export type ClipboardWrite = (text: string) => Promise<void>;

const finishCopy = async (
  text: string,
  notes: string,
  copy: ProviderCopy,
  write: ClipboardWrite,
): Promise<IniCopyOutcome> => {
  if (text === "") {
    return {
      text: [copy.iniNothingToCopy, notes].join(" ").trim(),
      alert: true,
    };
  }
  try {
    await write(text);
  } catch {
    return { text: copy.iniCopyFailed, alert: true };
  }
  return {
    text: [copy.iniCopied, notes].join(" ").trim(),
    alert: notes !== "",
  };
};

export const copyProvidersAsIni = async (input: {
  entries: readonly ProviderEntry[];
  manual: ParsedIni | null;
  copy: ProviderCopy;
  write: ClipboardWrite;
}): Promise<IniCopyOutcome> => {
  const exported = providerIniExport(input.entries, input.manual);
  return finishCopy(
    exported.text,
    describeIniOmissions(input.copy, exported.omissions),
    input.copy,
    input.write,
  );
};

export const copyTagRulesAsIni = async (input: {
  rules: readonly TagRule[];
  copy: ProviderCopy;
  write: ClipboardWrite;
}): Promise<IniCopyOutcome> =>
  finishCopy(tagRulesIni(input.rules), "", input.copy, input.write);

export const copyAllAsIni = async (input: {
  entries: readonly ProviderEntry[];
  manual: ParsedIni | null;
  settings: UiSettings;
  copy: ProviderCopy;
  write: ClipboardWrite;
}): Promise<IniCopyOutcome> => {
  const exported = providerIniExport(input.entries, input.manual);
  const text = [exported.text, uiSettingsIni(input.settings)]
    .filter((part) => part !== "")
    .join("\n");
  return finishCopy(
    text,
    describeIniOmissions(input.copy, exported.omissions),
    input.copy,
    input.write,
  );
};
