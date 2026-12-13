import type { SwitchRoleCopy } from "../en/switch-role";

export const switchRoleCopyDe: SwitchRoleCopy = {
  expectedSource: (name: string) => `Erwartete Source: ${name}. `,
  expected: (source: string, account: string, role: string) =>
    `${source}Konto: ${account}. IAM-Rolle: ${role}.`,
  fieldInvolved: (field: string) => `Betroffenes Feld: ${field}. `,
  prepared: (expected: string) =>
    `Die Autorisierung führt AWS durch. ${expected} Prüfen Sie das native Formular und senden Sie es in AWS ab.`,
  manualFallback: (code: string, where: string, expected: string) =>
    `ARW konnte das native Formular nicht sicher ausfüllen (${code}). ${where}${expected} Schließen Sie den Vorgang manuell in AWS ab.`,
  configuredSource: "konfigurierte Source",
};
