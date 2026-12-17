import type {
  DerivedS3Problem,
  DerivedSessionProblem,
} from "../domain/identity-center-from-config";
import { MAX_PROFILE_TAGS } from "../domain/configuration";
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
