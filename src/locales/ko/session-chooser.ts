import type { SessionChooserCopy } from "../en/session-chooser";

export const sessionChooserCopyKo: SessionChooserCopy = {
  title: "이 목록에 없는 역할로 열기",
  detail: (account: string) =>
    `Session Workspace에서 ${account}의 역할을 선택하세요`,
  detailWithoutAccount:
    "Session Workspace에서 역할을 선택하면 이 링크를 열 수 있습니다",
  button: "역할 선택",
  failed: "도구 모음의 Session Workspace 아이콘에서 역할을 선택하세요",
};
