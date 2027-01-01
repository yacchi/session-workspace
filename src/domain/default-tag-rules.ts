import type { TagRule } from "./ui-settings";

export const ROLE_STRENGTH_TAG_RULES: readonly TagRule[] = [
  { tag: "admin", listed: "always", color: "#c0392b" },
  { tag: "poweruser", listed: "always", color: "#d68910" },
  { tag: "readonly", listed: "always", color: "#1e8449" },
];
