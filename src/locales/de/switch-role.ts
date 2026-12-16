import type { SwitchRoleCopy } from "../en/switch-role";

export const switchRoleCopyDe: SwitchRoleCopy = {
  expectedSource: (name: string) => `Quelle: ${name}. `,
  expected: (source: string, account: string, role: string) =>
    `${source}Konto: ${account}. IAM-Rolle: ${role}.`,
  fieldInvolved: (field: string) => `Problem im Feld: ${field}. `,
  prepared: (expected: string) =>
    `${expected} Prüfen Sie die Angaben auf der AWS-Seite und senden Sie das Formular dann ab.`,
  manualFallback: (code: string, where: string, expected: string) =>
    `Session Workspace konnte das Formular „Switch Role“ nicht ausfüllen (${code}). ${where}${expected} Füllen Sie es auf der AWS-Seite aus und senden Sie es ab.`,
  configuredSource: "wie konfiguriert",
};
