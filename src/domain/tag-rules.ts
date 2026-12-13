import type { ResolvedRoleProfile, WorkflowGraph } from "./configuration";
import type { TagRule } from "./ui-settings";

const derivedFromTag = (profile: ResolvedRoleProfile): boolean =>
  profile.colorTag !== null || profile.priorityTag !== null;

const applyToProfile = (
  profile: ResolvedRoleProfile,
  rules: readonly TagRule[],
): ResolvedRoleProfile => {
  const ownColor = profile.colorTag === null ? profile.color : null;
  const ownPriority = profile.priorityTag === null ? profile.arwPriority : null;
  const matching = rules.filter((rule) => profile.tags.includes(rule.tag));
  const colorRule =
    ownColor === null
      ? matching.find((rule) => rule.color !== undefined)
      : undefined;
  const priorityRule =
    ownPriority === null
      ? matching.find((rule) => rule.priority !== undefined)
      : undefined;
  return {
    ...profile,
    color: ownColor ?? colorRule?.color ?? null,
    colorTag: colorRule?.tag ?? null,
    arwPriority: ownPriority ?? priorityRule?.priority ?? null,
    priorityTag: priorityRule?.tag ?? null,
  };
};

export const applyTagRules = (
  graph: WorkflowGraph,
  rules: readonly TagRule[],
): WorkflowGraph => {
  if (
    rules.length === 0 &&
    !Object.values(graph.profilesByName).some(derivedFromTag)
  )
    return graph;
  return {
    ...graph,
    profilesByName: Object.fromEntries(
      Object.entries(graph.profilesByName).map(([name, profile]) => [
        name,
        applyToProfile(profile, rules),
      ]),
    ),
  };
};
