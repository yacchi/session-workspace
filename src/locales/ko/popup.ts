import type { PopupCopy } from "../en/popup";

export const popupCopyKo: PopupCopy = {
  openSettings: "설정 페이지 열기",
  statusConnectedFor: (span: string) => `연결됨 (${span} 남음)`,
  statusPortalBroken:
    "AWS 액세스 포털을 사용할 수 없음 (설정에서 연결 방식 변경)",
  statusConnecting: "연결 중…",
  statusAuth: "로그인 만료됨 (역할을 선택해 다시 로그인)",
  statusAuthPortal: "로그인 필요 (역할을 선택해 로그인)",
  statusNotConnected: "연결 안 됨 (설정 페이지에서 ‘연결’을 누르세요)",
  statusFetchFailed: "설정을 가져오지 못했습니다",
  statusProjectSignedOut: "프로젝트에 로그인되어 있지 않습니다",
  statusUnreadable: "상태를 확인할 수 없습니다",
  statusUpdateRequired:
    "동기화 데이터가 더 새로운 버전의 것입니다. 확장 프로그램을 업데이트하세요",
  portalOfferAdd: "이 포털을 Provider로 추가할 수 있습니다",
  searchProfiles: "사용 가능한 프로필 검색",
  searchPlaceholder: "프로필, 역할 또는 계정",
  profileOrderLabel: "정렬",
  profileOrderNames: {
    name: "이름순",
    usage: "자주 사용한 순",
    priority: "sws_priority순",
  } as Record<string, string>,
  tagFilterLabel: "태그로 필터링",
  initialSelection: "초기 선택",
  sessionDetails: "세션 세부 정보",
  sessionWorkspace: "AWS Console 세션",
  refreshSessions: "세션 새로 고침",
  nativeMultiSession: "AWS 멀티 세션 설정 열기",
  lifecycleTitle: "세션 수명 주기",
  noActiveConfiguration: "활성 설정이 없습니다",
  pasteConfiguration:
    "활성 설정이 없습니다. 설정 페이지에 INI를 붙여 넣거나 Provider에서 가져오세요.",
  noMatchingProfiles: "일치하는 사용 가능한 프로필이 없습니다.",
  hiddenUntilSearch: (count: number) =>
    `검색하면 프로필 ${count}개가 표시됩니다.`,
  noProfileWithAllTags: "선택한 태그를 모두 가진 프로필이 없습니다.",
  matchesOutsideTags: (count: number) =>
    `선택한 태그 밖에 프로필 ${count}개가 일치합니다.`,
  currentAccountGroup: (account: string) => `이 계정 (${account})`,
  otherAccountsGroup: "다른 계정",
  switchProfile: (name: string) => `역할 전환: ${name}`,
  enterSession: (name: string) => `${name} 세션으로 이동`,
  switchAlreadyStarting: (name: string) =>
    `${name} 전환이 이미 시작되었습니다. 완료될 때까지 기다려 주세요.`,
  sessionRemaining: (span: string) => `${span} 남음`,
  sessionParentClosed: "전환하기 전의 세션이 열려 있지 않습니다",
  sessionInferredProfile: "추론됨",
  sessionInferredProfileHelp:
    "현재 설정에서 이 세션과 일치하는 유일한 프로필입니다. 기록된 전환으로 확인된 것은 아닙니다.",
  runningSessionsGroup: "열려 있는 세션",
  nativeFallback: (code: string) =>
    `여기서는 전환할 수 없습니다. AWS Console의 ‘역할 전환’을 사용하세요 (${code}).`,
  manualSwitchRole:
    "AWS Console에서 ‘역할 전환’을 열고 소스, 계정, IAM 역할을 확인하세요.",
  switchSubmitted: "AWS Console에서 역할 전환을 요청했습니다.",
  switchSubmittedInNewTab:
    "열려 있는 AWS Console 탭이 없어서 새 탭을 열어 전환했습니다.",
  noConsoleTab:
    "AWS Console을 열 수 없습니다. Console을 연 다음 다시 시도하세요.",
  noSourceSession:
    "전환을 시작할 세션이 열려 있지 않습니다. 해당 탭을 연 다음 다시 시도하세요.",
  identityCenterUnavailable:
    "IAM Identity Center에서 자격 증명을 가져오지 못했습니다. 설정 페이지에서 연결을 확인한 다음 다시 시도하세요.",
  noConnection:
    "이 프로필의 sso-session에 Provider가 없습니다. 설정 페이지의 Provider에서 추가하세요.",
  projectListUnreadable:
    "AWS 프로젝트를 읽을 수 없습니다. AWS에 로그인한 다음 다시 시도하세요.",
  identityCenterAuthorizationStarted: (name: string) =>
    `IAM Identity Center 로그인 창을 열었습니다. 거기서 승인하면 ${name} 세션이 열립니다.`,
  sessionLimitReached:
    "AWS에서는 로그인한 세션을 포함해 세션을 동시에 5개까지 열 수 있습니다. 하나에서 로그아웃한 다음 전환하세요.",
  switchUnauthorized:
    "전환을 시작한 세션은 이 역할을 맡을 수 없다고 AWS가 응답했습니다. 프로필의 source_profile을 확인하거나, 이 역할을 맡을 수 있는 세션을 여세요.",
  endpointUnanswered:
    "AWS가 전환에 응답하지 않았습니다. 네트워크를 확인한 다음 다시 시도하세요.",
  multiSessionRequiredNotice:
    "이 AWS Console은 멀티 세션이 꺼져 있습니다. 역할을 전환하려면 멀티 세션을 켜세요.",
  multiSessionRequired:
    "이 AWS Console은 멀티 세션이 꺼져 있어 역할을 전환하지 않았습니다. 설정 페이지에서 ‘세션 세부 정보’를 열고 멀티 세션을 켜세요.",
  nativeFormFailure:
    "역할 전환을 요청할 수 없습니다. AWS Console의 ‘역할 전환’을 사용하세요.",
  observationsLoaded: "세션을 불러왔습니다.",
  noObservedSessions: "열려 있는 세션이 없습니다.",
  unknown: "알 수 없음",
  unmatchedIdentity: "일치하는 프로필 없음",
  sessionHere: "현재 보고 있는 탭",
  shareConsoleUrl: "공유 URL 복사",
  shareConsoleUrlCopied:
    "URL을 복사했습니다. 여는 사람마다 자신의 세션으로 열립니다.",
  shareConsoleUrlFailure: (url: string) =>
    `클립보드에 복사할 수 없습니다. 이 URL을 직접 복사하세요: ${url}`,
  deadEndChooseRole: "이 링크를 열려면 오른쪽에서 역할을 고르세요",
  returnToBasis: "다시 전환",
  returnToBasisHelp:
    "이 역할에서 나와 처음 로그인한 사용자나 역할로 돌아갑니다.",
  returnToBasisFailure:
    "다시 전환할 수 없습니다. AWS Console의 ‘다시 전환’을 사용하세요.",
  sessionMatchConfidence: {
    confirmed: "확인됨",
    "unique-inferred": "추론됨",
  },
  sessionLoading: "세션을 불러오는 중…",
  sessionFailure:
    "세션을 불러오지 못했습니다. AWS Console의 계정 메뉴를 사용하세요.",
  sessionFallback: "AWS Console 탭에서 직접 역할을 전환할 수 있습니다.",
  nativeEnableGuidance: "AWS Console에서 멀티 세션을 켠 다음 새로 고치세요.",
  nativeEnableFallback: "AWS Console의 계정 메뉴를 열고 멀티 세션을 켜세요.",
  verifyingNative: "AWS Console을 확인하는 중…",
  configurationLoading: "설정을 불러오는 중…",
  configurationLoaded: "설정을 불러왔습니다.",
  configurationUnreadable:
    "저장된 설정을 읽을 수 없습니다. 잠시 후 이 창을 다시 여세요. 아무것도 삭제되지 않았습니다.",
  configurationUnable: "설정을 불러올 수 없습니다.",
  activeRevision: (revision: number, mode: string) =>
    `활성 리비전 ${revision} · ${mode} 모드`,
  noActiveRevision: "활성 리비전이 없습니다",
  sameAccountDialogTitle: "이 계정의 다른 역할",
  sameAccountDialogMessage:
    "이 세션을 닫고 그 자리에 이 역할을 열까요? 열려 있는 페이지는 새 세션으로 옮겨지고 세션 수는 그대로입니다. ‘함께 열기’를 선택하면 별도 세션으로 엽니다.",
  sameAccountDialogRemember: "이 선택 기억하기",
  sameAccountDialogRememberHelp: "나중에 설정 페이지에서 바꿀 수 있습니다.",
  sameAccountDialogAdd: "함께 열기",
  sameAccountDialogMove: "닫고 이동",
};
