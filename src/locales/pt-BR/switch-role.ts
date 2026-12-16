import type { SwitchRoleCopy } from "../en/switch-role";

export const switchRoleCopyPtBR: SwitchRoleCopy = {
  expectedSource: (name: string) => `Fonte: ${name}. `,
  expected: (source: string, account: string, role: string) =>
    `${source}Conta: ${account}. Função do IAM: ${role}.`,
  fieldInvolved: (field: string) => `Campo com o problema: ${field}. `,
  prepared: (expected: string) =>
    `${expected} Confira os dados na página da AWS e depois envie.`,
  manualFallback: (code: string, where: string, expected: string) =>
    `O Session Workspace não conseguiu preencher o formulário Alternar função (${code}). ${where}${expected} Preencha-o e envie-o na página da AWS.`,
  configuredSource: "conforme configurado",
};
