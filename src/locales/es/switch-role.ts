import type { SwitchRoleCopy } from "../en/switch-role";

export const switchRoleCopyEs: SwitchRoleCopy = {
  expectedSource: (name: string) => `Source: ${name}. `,
  expected: (source: string, account: string, role: string) =>
    `${source}Cuenta: ${account}. Rol de IAM: ${role}.`,
  fieldInvolved: (field: string) => `Campo con problemas: ${field}. `,
  prepared: (expected: string) =>
    `${expected} Revisa los datos en la página de AWS y después envía el formulario.`,
  manualFallback: (code: string, where: string, expected: string) =>
    `Session Workspace no pudo rellenar el formulario de Cambiar rol (${code}). ${where}${expected} Rellénalo y envíalo en la página de AWS.`,
  configuredSource: "según la configuración",
};
