import type { UpdateNoticeCopy } from "../en/update-notice";

export const updateNoticeCopyKo: UpdateNoticeCopy = {
  ready: (version: string) => `버전 ${version} 준비가 끝났습니다.`,
  update: "업데이트",
  saveFirst:
    "업데이트하면 이 페이지가 닫힙니다. 편집한 내용은 먼저 저장하세요.",
  check: "업데이트 확인",
  upToDate: "최신 버전을 사용 중입니다.",
  downloading: "새 버전을 다운로드하고 있습니다.",
  throttled: "너무 자주 확인했습니다. 잠시 후 다시 시도하세요.",
  failed: "업데이트를 확인할 수 없습니다.",
};
