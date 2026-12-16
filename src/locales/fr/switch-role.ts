import type { SwitchRoleCopy } from "../en/switch-role";

export const switchRoleCopyFr: SwitchRoleCopy = {
  expectedSource: (name: string) => `Source : ${name}. `,
  expected: (source: string, account: string, role: string) =>
    `${source}Compte : ${account}. Rôle IAM : ${role}.`,
  fieldInvolved: (field: string) => `Champ en cause : ${field}. `,
  prepared: (expected: string) =>
    `${expected} Vérifiez les informations sur la page AWS, puis envoyez le formulaire.`,
  manualFallback: (code: string, where: string, expected: string) =>
    `Session Workspace n'a pas pu remplir le formulaire de changement de rôle (${code}). ${where}${expected} Remplissez-le et envoyez-le sur la page AWS.`,
  configuredSource: "selon la configuration",
};
