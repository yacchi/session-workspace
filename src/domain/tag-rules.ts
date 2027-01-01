import {
  MAX_PROFILE_TAGS,
  type ResolvedRoleProfile,
  type WorkflowGraph,
} from "./configuration";
import {
  parseTagMatch,
  tagMatchApplies,
  type TagMatchExpression,
  type TagMatchFunction,
} from "./tag-match";
import type { TagRuleSettings } from "./ui-settings";

const derivedFromTag = (profile: ResolvedRoleProfile): boolean =>
  profile.colorTag !== null ||
  profile.priorityTag !== null ||
  (profile.attachedTags?.length ?? 0) > 0;

const ACCOUNT_ID = /^\d{12}$/;

export type MatchSubject = Partial<
  Pick<ResolvedRoleProfile, "accountName" | "accountRef" | "roleOfName">
>;

const namesOf = (
  profile: MatchSubject,
  name: TagMatchFunction,
): readonly string[] => {
  const accountRef = profile.accountRef ?? "";
  const names =
    name === "Role"
      ? [profile.roleOfName ?? null]
      : [
          profile.accountName ?? null,
          ACCOUNT_ID.test(accountRef) ? accountRef : null,
        ];
  return names.filter((value): value is string => Boolean(value));
};

export const matchesProfile = (
  match: TagMatchExpression,
  profile: MatchSubject,
): boolean => tagMatchApplies(match, (name) => namesOf(profile, name));

interface Attachment {
  tag: string;
  match: TagMatchExpression;
}

const attachmentsOf = (settings: TagRuleSettings): Attachment[] =>
  settings.tagRules.flatMap((rule) => {
    const parsed = rule.match === undefined ? null : parseTagMatch(rule.match);
    return parsed?.ok ? [{ tag: rule.tag, match: parsed.expression }] : [];
  });

const applyToProfile = (
  profile: ResolvedRoleProfile,
  settings: TagRuleSettings,
  attachments: readonly Attachment[],
): ResolvedRoleProfile => {
  const previous = new Set(profile.attachedTags ?? []);
  const own = profile.tags.filter((tag) => !previous.has(tag));
  const attached = [
    ...new Set(
      attachments
        .filter((rule) => matchesProfile(rule.match, profile))
        .map((rule) => rule.tag),
    ),
  ]
    .filter((tag) => !own.includes(tag))
    .slice(0, Math.max(0, MAX_PROFILE_TAGS - own.length));
  const tags = [...own, ...attached];
  const ownColor = profile.colorTag === null ? profile.color : null;
  const ownPriority = profile.priorityTag === null ? profile.arwPriority : null;
  const matching = settings.tagRules.filter((rule) => tags.includes(rule.tag));
  const colorRule =
    ownColor === null || settings.preferTagColor
      ? matching.find((rule) => rule.color !== undefined)
      : undefined;
  const priorityRule =
    ownPriority === null
      ? matching.find((rule) => rule.priority !== undefined)
      : undefined;
  const settled: ResolvedRoleProfile = {
    ...profile,
    tags,
    color: colorRule?.color ?? ownColor ?? null,
    colorTag: colorRule?.tag ?? null,
    arwPriority: ownPriority ?? priorityRule?.priority ?? null,
    priorityTag: priorityRule?.tag ?? null,
  };
  delete settled.attachedTags;
  if (attached.length > 0) settled.attachedTags = attached;
  return settled;
};

export const applyTagRules = (
  graph: WorkflowGraph,
  settings: TagRuleSettings,
): WorkflowGraph => {
  if (
    settings.tagRules.length === 0 &&
    !Object.values(graph.profilesByName).some(derivedFromTag)
  )
    return graph;
  const attachments = attachmentsOf(settings);
  return {
    ...graph,
    profilesByName: Object.fromEntries(
      Object.entries(graph.profilesByName).map(([name, profile]) => [
        name,
        applyToProfile(profile, settings, attachments),
      ]),
    ),
  };
};
