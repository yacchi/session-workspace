import type { SwitchRoleCopy } from "../en/switch-role";

export const switchRoleCopyKo: SwitchRoleCopy = {
  expectedSource: (name: string) => `예상 Source: ${name}. `,
  expected: (source: string, account: string, role: string) =>
    `${source}계정: ${account}. IAM 역할: ${role}.`,
  fieldInvolved: (field: string) => `관련 필드: ${field}. `,
  prepared: (expected: string) =>
    `권한 부여는 AWS가 수행합니다. ${expected} 기본 양식을 확인한 후 AWS에서 제출하세요.`,
  manualFallback: (code: string, where: string, expected: string) =>
    `ARW가 기본 양식을 안전하게 완료하지 못했습니다(${code}). ${where}${expected} AWS에서 직접 완료하세요.`,
  configuredSource: "설정된 Source",
};
