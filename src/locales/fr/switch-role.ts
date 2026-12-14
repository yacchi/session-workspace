import type { SwitchRoleCopy } from "../en/switch-role";

export const switchRoleCopyFr: SwitchRoleCopy = {
  expectedSource: (name: string) => `Source attendue : ${name}. `,
  expected: (source: string, account: string, role: string) =>
    `${source}Compte : ${account}. Rôle IAM : ${role}.`,
  fieldInvolved: (field: string) => `Champ concerné : ${field}. `,
  prepared: (expected: string) =>
    `L'autorisation est effectuée par AWS. ${expected} Vérifiez le formulaire natif et envoyez-le dans AWS.`,
  manualFallback: (code: string, where: string, expected: string) =>
    `ARW n'a pas pu remplir le formulaire natif en toute sécurité (${code}). ${where}${expected} Terminez l'opération manuellement dans AWS.`,
  configuredSource: "source configurée",
};
