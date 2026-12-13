import type { PopupCopy } from "../en/popup";

export const popupCopyKo: PopupCopy = {
  openSettings: "설정 페이지 열기",
  statusConnectedFor: (span: string) => `연결됨 (${span} 남음)`,
  statusPortalBroken: "포털 API를 사용할 수 없습니다 (설정 페이지에서 전환)",
  statusConnecting: "연결 중…",
  statusAuth: "승인 만료됨 (역할을 누르면 다시 승인합니다)",
  statusAuthPortal: "로그인 필요 (역할을 누르면 로그인합니다)",
  statusNotConnected: "연결 안 됨 (설정 페이지에서 Connect를 누르세요)",
  statusFetchFailed: "설정 가져오기에 실패했습니다",
  statusProjectSignedOut: "프로젝트에 로그인되어 있지 않습니다",
  statusUnreadable: "상태를 확인할 수 없습니다",
  searchProfiles: "사용 가능한 Profile 검색",
  searchPlaceholder: "Profile, 역할 또는 계정",
  profileOrderLabel: "정렬",
  profileOrderNames: {
    name: "이름순",
    usage: "자주 사용한 순",
    priority: "sws_priority순",
  } as Record<string, string>,
  tagFilterLabel: "태그로 필터링",
  initialSelection: "초기 선택",
  sessionDetails: "세션 세부 정보",
  sessionWorkspace: "세션 작업 공간",
  refreshSessions: "세션 관찰 새로 고침",
  nativeMultiSession: "기본 멀티 세션 제어 열기",
  lifecycleTitle: "세션 수명 주기",
  noActiveConfiguration: "활성 설정이 없습니다",
  pasteConfiguration:
    "활성 설정이 없습니다. 설정 페이지에 INI를 붙여 넣거나 Provider에서 Fetch하세요.",
  noMatchingProfiles: "일치하는 사용 가능한 Profile이 없습니다.",
  hiddenUntilSearch: (count: number) =>
    `검색하면 Profile ${count}개가 표시됩니다.`,
  currentAccountGroup: (account: string) => `이 계정 (${account})`,
  otherAccountsGroup: "다른 계정",
  switchProfile: (name: string) => `역할 전환: ${name}`,
  enterSession: (name: string) => `${name} 세션으로 이동`,
  switchAlreadyStarting: (name: string) =>
    `${name} 전환이 이미 시작되었습니다. 완료될 때까지 기다려 주세요.`,
  sessionRemaining: (span: string) => `${span} 남음`,
  sessionParentClosed: "이동해 온 세션이 열려 있지 않습니다",
  sessionInferredProfile: "추론됨",
  sessionInferredProfileHelp:
    "이 Profile은 현재 적용 중인 설정에서 이 아이덴티티에 해당하는 유일한 Profile입니다. 기록된 전환으로 확인된 것은 아닙니다.",
  runningSessionsGroup: "열려 있는 세션",
  nativeFallback: (code: string) =>
    `AWS 기본 화면 또는 수동 작업이 필요합니다: ${code}.`,
  manualSwitchRole:
    "AWS Switch Role을 직접 열고 Source, 계정, IAM 역할을 확인하세요.",
  switchSubmitted: "AWS Console에서 역할 전환을 제출했습니다.",
  switchSubmittedInNewTab:
    "열려 있는 AWS Console 탭이 없어서 새 Console 탭을 열고 거기서 전환을 제출했습니다.",
  noConsoleTab:
    "AWS Console 페이지를 열 수 없습니다. Console을 연 다음 다시 시도하세요.",
  noSourceSession:
    "전환을 시작한 세션이 열려 있지 않습니다. 멀티 세션 Console은 그 세션에서 시작한 전환에만 응답하므로, 해당 탭을 연 다음 다시 시도하세요.",
  identityCenterUnavailable:
    "Identity Center에서 이 세션을 발급하지 못했습니다. Identity Center 연결을 확인한 다음 다시 시도하세요.",
  noConnection:
    "이 Profile의 sso-session에 연결(Provider)이 없습니다. 설정 페이지의 Provider에서 추가하세요.",
  projectListUnreadable:
    "AWS 프로젝트 목록을 읽을 수 없습니다. AWS에 로그인한 다음 다시 누르세요.",
  identityCenterAuthorizationStarted: (name: string) =>
    `Identity Center 로그인이 필요해서 승인 창을 열었습니다. 거기서 승인하면 ${name} 세션이 열립니다.`,
  sessionLimitReached:
    "AWS의 동시 세션 수가 한도에 도달했습니다(로그인한 세션을 포함해 5개). 하나를 로그아웃한 다음 전환하세요.",
  switchUnauthorized:
    "이 전환의 출발 세션은 그 역할을 맡을 수 없다고 AWS가 응답했습니다. source_profile 설정을 확인하거나, 그 역할을 맡을 수 있는 세션을 연 다음 다시 시도하세요.",
  endpointUnanswered:
    "AWS가 이 전환에 응답하지 않았습니다. 이것은 거절이 아닙니다. 거절은 즉시 문구로 돌아옵니다. 연결을 확인한 다음 다시 시도하세요.",
  multiSessionRequiredNotice:
    "이 AWS Console은 멀티 세션이 꺼져 있습니다. 이 확장 프로그램은 멀티 세션을 전제로 하므로, 켜기 전까지는 역할을 전환할 수 없습니다.",
  multiSessionRequired:
    "이 AWS Console은 멀티 세션이 꺼져 있습니다. 이 확장 프로그램은 멀티 세션을 전제로 하므로 전환을 수행하지 않았습니다. 설정 페이지의 ‘세션 세부 정보’에서 AWS 제어 화면을 열고 멀티 세션을 켜세요.",
  nativeFormFailure:
    "역할 전환을 제출할 수 없습니다. AWS 기본 흐름을 사용하세요.",
  observationsLoaded: "세션 관찰을 불러왔습니다.",
  noObservedSessions: "관찰된 세션이 없습니다.",
  unknown: "알 수 없음",
  unmatchedIdentity: "일치하지 않거나 모호한 AWS 아이덴티티",
  sessionHere: "현재 보고 있는 탭",
  shareConsoleUrl: "공유 URL 복사",
  shareConsoleUrlCopied:
    "슬롯을 뺀 URL을 복사했습니다. AWS가 이 URL을 여는 사람을 그 사람의 세션으로 연결합니다.",
  shareConsoleUrlFailure: (url: string) =>
    `클립보드에 쓸 수 없습니다. 이 URL을 직접 복사하세요: ${url}`,
  deadEndChooseRole: "이 링크를 열려면 오른쪽에서 역할을 고르세요",
  returnToBasis: "기준으로 돌아가기",
  returnToBasisHelp:
    "역할에서 빠져나와 그 역할을 맡기 전의 아이덴티티로 돌아갑니다.",
  returnToBasisFailure:
    "기준으로 돌아갈 수 없습니다. AWS Console의 스위치백을 사용하세요.",
  sessionMatchConfidence: {
    confirmed: "확인됨",
    "unique-inferred": "유일하게 추론됨",
  },
  sessionLoading: "세션 관찰을 불러오는 중…",
  sessionFailure: "세션 관찰에 실패했습니다. AWS 기본 메뉴를 사용하세요.",
  sessionFallback: "지원되는 AWS Console 탭에서 수동 작업을 할 수 있습니다.",
  nativeEnableGuidance: "AWS 기본 조작으로 멀티 세션을 켠 다음 새로 고치세요.",
  nativeEnableFallback: "AWS 기본 계정 메뉴를 열고 멀티 세션을 직접 켜세요.",
  verifyingNative: "AWS 기본 화면을 확인하는 중…",
  configurationLoading: "설정을 불러오는 중…",
  configurationLoaded: "설정을 불러왔습니다.",
  configurationUnreadable:
    "저장된 설정을 읽을 수 없습니다. 잠시 후 이 창을 다시 여세요. 아무것도 삭제되지 않았습니다.",
  configurationUnable: "설정을 불러올 수 없습니다.",
  activeRevision: (revision: number, mode: string) =>
    `활성 리비전 ${revision} · ${mode} 모드`,
  noActiveRevision: "활성 리비전이 없습니다",
  sameAccountDialogTitle: "현재 계정의 다른 역할입니다",
  sameAccountDialogMessage:
    "지금 보고 있는 세션을 닫고 그쪽으로 이동할까요? 열려 있는 페이지는 새 세션으로 옮겨지며 세션 수는 늘지 않습니다. 추가를 선택하면 이전처럼 별도 세션으로 엽니다.",
  sameAccountDialogRemember: "이 선택 기억하기",
  sameAccountDialogRememberHelp: "나중에 설정 페이지에서 바꿀 수 있습니다.",
  sameAccountDialogAdd: "함께 열기",
  sameAccountDialogMove: "닫고 이동",
};
