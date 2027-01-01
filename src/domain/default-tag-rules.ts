import type { TagRule } from "./ui-settings";

export const ROLE_STRENGTH_TAG_RULES: readonly TagRule[] = [
  {
    tag: "admin",
    listed: "always",
    color: "#c0392b",
    match: "Role(`*admin*`)",
  },
  {
    tag: "poweruser",
    listed: "always",
    color: "#d68910",
    match: "Role(`*poweruser*`, `*power user*`)",
  },
  {
    tag: "readonly",
    listed: "always",
    color: "#1e8449",
    match: "Role(`*readonly*`, `*read only*`)",
  },
];

export const withDefaultMatch = <T extends TagRule>(rule: T): T => {
  if (rule.match !== undefined) return rule;
  const match = ROLE_STRENGTH_TAG_RULES.find(
    (own) => own.tag === rule.tag,
  )?.match;
  return match === undefined ? rule : { ...rule, match };
};
