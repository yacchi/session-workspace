export const SWITCH_ROLE_LOOKUP_FIELDS = [
  "form",
  "account",
  "roleName",
  "displayName",
  "color",
  "sessionSelector",
  "sessionCard",
] as const;

export type SwitchRoleLookupField = (typeof SWITCH_ROLE_LOOKUP_FIELDS)[number];

export const isSwitchRoleLookupField = (
  value: unknown,
): value is SwitchRoleLookupField =>
  typeof value === "string" &&
  (SWITCH_ROLE_LOOKUP_FIELDS as readonly string[]).includes(value);

export const SWITCH_ROLE_CONTENT_DIAGNOSTIC_CODES = [
  "SWITCH_ROLE_CONTENT_PREPARED",
  "SWITCH_ROLE_CONTENT_REFUSED",
] as const;

export type SwitchRoleContentDiagnosticCode =
  (typeof SWITCH_ROLE_CONTENT_DIAGNOSTIC_CODES)[number];

export const isSwitchRoleContentDiagnosticCode = (
  value: unknown,
): value is SwitchRoleContentDiagnosticCode =>
  typeof value === "string" &&
  (SWITCH_ROLE_CONTENT_DIAGNOSTIC_CODES as readonly string[]).includes(value);
