import type { SwitchRoleCopy } from "../en/switch-role";

export const switchRoleCopyKo: SwitchRoleCopy = {
  expectedSource: (name: string) => `소스: ${name}. `,
  expected: (source: string, account: string, role: string) =>
    `${source}계정: ${account}. IAM 역할: ${role}.`,
  fieldInvolved: (field: string) => `문제가 있는 필드: ${field}. `,
  prepared: (expected: string) =>
    `${expected} AWS 페이지에서 내용을 확인한 후 제출하세요.`,
  manualFallback: (code: string, where: string, expected: string) =>
    `Session Workspace가 역할 전환 양식을 채우지 못했습니다(${code}). ${where}${expected} AWS 페이지에서 직접 입력하고 제출하세요.`,
  configuredSource: "설정한 대로",
};
