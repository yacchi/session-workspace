import type { SwitchRoleCopy } from "../en/switch-role";

export const switchRoleCopyPtBR: SwitchRoleCopy = {
  expectedSource: (name: string) => `Source esperada: ${name}. `,
  expected: (source: string, account: string, role: string) =>
    `${source}Conta: ${account}. Função do IAM: ${role}.`,
  fieldInvolved: (field: string) => `Campo envolvido: ${field}. `,
  prepared: (expected: string) =>
    `A AWS realiza a autorização. ${expected} Revise o formulário nativo e envie-o na AWS.`,
  manualFallback: (code: string, where: string, expected: string) =>
    `O ARW não conseguiu concluir o formulário nativo com segurança (${code}). ${where}${expected} Conclua-o manualmente na AWS.`,
  configuredSource: "Source configurada",
};
