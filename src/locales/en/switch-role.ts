export const switchRoleCopyEn = {
  expectedSource: (name: string) => `Expected source: ${name}. `,
  expected: (source: string, account: string, role: string) =>
    `${source}Account: ${account}. IAM role: ${role}.`,
  fieldInvolved: (field: string) => `Field involved: ${field}. `,
  prepared: (expected: string) =>
    `AWS performs authorization. ${expected} Review the native form and submit it in AWS.`,
  manualFallback: (code: string, where: string, expected: string) =>
    `ARW could not safely complete the native form (${code}). ${where}${expected} Complete it manually in AWS.`,
  configuredSource: "configured source",
};
export type SwitchRoleCopy = typeof switchRoleCopyEn;
