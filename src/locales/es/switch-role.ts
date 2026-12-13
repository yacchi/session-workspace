import type { SwitchRoleCopy } from "../en/switch-role";

export const switchRoleCopyEs: SwitchRoleCopy = {
  expectedSource: (name: string) => `Source esperada: ${name}. `,
  expected: (source: string, account: string, role: string) =>
    `${source}Cuenta: ${account}. Rol de IAM: ${role}.`,
  fieldInvolved: (field: string) => `Campo afectado: ${field}. `,
  prepared: (expected: string) =>
    `AWS realiza la autorización. ${expected} Revisa el formulario nativo y envíalo en AWS.`,
  manualFallback: (code: string, where: string, expected: string) =>
    `ARW no pudo completar el formulario nativo de forma segura (${code}). ${where}${expected} Complétalo manualmente en AWS.`,
  configuredSource: "Source configurada",
};
