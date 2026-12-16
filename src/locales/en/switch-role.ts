export const switchRoleCopyEn = {
  expectedSource: (name: string) => `Source: ${name}. `,
  expected: (source: string, account: string, role: string) =>
    `${source}Account: ${account}. IAM role: ${role}.`,
  fieldInvolved: (field: string) => `Field with the problem: ${field}. `,
  prepared: (expected: string) =>
    `${expected} Check the details on the AWS page, then submit.`,
  manualFallback: (code: string, where: string, expected: string) =>
    `Session Workspace could not fill in the Switch Role form (${code}). ${where}${expected} Fill it in and submit it on the AWS page.`,
  configuredSource: "as configured",
};
export type SwitchRoleCopy = typeof switchRoleCopyEn;
