import type { OrganizationCopy } from "../en/organization";

export const organizationCopyKo: OrganizationCopy = {
  title: "조직",
  intro: "조직의 관리자가 배포하는 설정입니다.",
  setupCodeSummary: "설정 링크를 열 수 없을 때",
  setupCodeLabel: "관리자가 준 링크를 붙여 넣으세요",
  setupCodeContinue: "계속",
  fromSetup: (accountId: string, startUrl: string) =>
    `${startUrl}에서 로그인한 후 계정 ${accountId}에서 읽습니다`,
  fromPolicy: "브라우저 정책에서 가져옴",
  policyOffer: "브라우저 정책에 조직의 설정 위치가 지정되어 있습니다.",
  iniOffer: (sessionName: string) =>
    `구성 파일의 [sso-session ${sessionName}] 섹션에 조직의 설정 위치가 지정되어 있습니다.`,
  discoveredOffer:
    "관리자가 조직의 설정을 제공하는 권한 세트를 회원님께 할당했습니다.",
  permissionSets: (patterns: string) => `권한 세트: ${patterns}`,
  setUp: "설정하기",
  connectFirst: (sessionName: string) =>
    `먼저 Provider ${sessionName}에 연결한 뒤 설정하세요.`,
  status: {
    "waiting-for-sign-in": "Provider에 로그인하여 조직의 설정을 읽으세요.",
    "not-assigned":
      "설정 계정이 사용자에게 할당되어 있지 않아 설정을 읽지 않습니다.",
    "permission-set-ambiguous":
      "설정 계정에서 사용자의 권한 세트 중 둘 이상이 일치하여 설정을 읽지 않습니다.",
    unreadable: "조직의 설정을 읽을 수 없습니다.",
    "no-document": "조직이 설정을 게시하지 않았습니다.",
    "document-invalid":
      "조직의 설정 형식이 올바르지 않습니다. 아무것도 적용되지 않았습니다.",
    "document-newer":
      "조직의 설정을 사용하려면 이 확장 프로그램을 새 버전으로 업데이트하세요.",
    "awaiting-review": "조직의 설정이 검토를 기다리고 있습니다.",
    applied: "적용됨.",
  },
  checkedAt: (time: string) => `마지막 확인 ${time}`,
  refresh: "다시 확인",
  forget: "사용 중지",
  forgetHelp: "Provider와 이미 적용된 값은 남습니다.",
  reviewIntro:
    "'고정' 값은 적용 중에 바꿀 수 없고, '권장' 값은 나중에 바꿀 수 있습니다.",
  apply: "적용",
  notConnected:
    "조직의 Provider 중 연결되지 않은 것이 있습니다. 설정의 Provider 목록에서 연결하세요.",
  fixed: "고정",
  recommended: "권장",
  settingsHeading: "설정",
  tagRulesHeading: "태그 규칙",
  providersHeading: "Provider",
  scriptHeading: "스크립트",
  scriptOffered:
    "조직이 이 스크립트를 제공합니다. 스크립트 편집기에서 채택한 후에만 실행됩니다.",
  scriptAdopted: "내 스크립트는 조직이 제공하는 스크립트와 같습니다.",
  openScript: "스크립트 편집기에서 열기",
  skipped: (count: number) =>
    `한도를 초과하여 ${count}개 항목을 추가하지 않았습니다.`,
  administered: "관리자가 설정함",
  fromOrganization: "조직에서 제공",
  popupReview: "조직 설정이 검토를 기다리고 있습니다",
  popupDiscovered: "조직이 이 확장 프로그램의 설정을 제공합니다",
  setup: {
    title: "조직 설정하기",
    intro:
      "조직에서 배포하는 설정을 확장 프로그램이 읽을 수 있게 합니다. 승인하기 전에는 아무것도 바뀌지 않습니다.",
    details: "세부 정보",
    startUrl: "시작 URL",
    region: "리전",
    account: "설정 계정",
    role: "권한 세트",
    bucket: "버킷",
    adding: "이 시작 URL의 Provider를 추가합니다.",
    existing: "이 시작 URL의 Provider가 이미 있으며, 그대로 사용됩니다.",
    approve: "승인하고 로그인",
    cancel: "취소",
    invalid: "이 설정 링크는 유효하지 않습니다.",
    newer:
      "이 설정 링크를 사용하려면 이 확장 프로그램을 새 버전으로 업데이트하세요.",
    permissionDenied: "권한이 거부되었습니다. 아무것도 추가되지 않았습니다.",
    full: "Provider 목록이 가득 찼습니다. Provider를 제거한 뒤 설정 링크를 다시 여세요.",
    disabled:
      "이 시작 URL의 Provider가 꺼져 있습니다. 설정 페이지에서 켠 뒤 설정 링크를 다시 여세요.",
    failed: "Provider를 추가할 수 없습니다.",
    signingIn: "열린 창에서 로그인하세요.",
    signInAgain: "다시 로그인",
    reading: "조직의 설정을 읽는 중…",
    portalIntro:
      "아래 포털을 확장 프로그램에 추가합니다. 승인하기 전에는 아무것도 바뀌지 않습니다.",
    portalAdding: "포털을 추가합니다. 승인한 뒤 이 포털에 로그인합니다.",
    portalExisting:
      "이 포털은 이미 추가되어 있어 그대로 사용합니다. 승인한 뒤 이 포털에 로그인합니다.",
    portalAdded: "포털을 추가했습니다. 열린 창에서 로그인하세요.",
    portalConnected: "포털에 연결했습니다.",
  },
  check: {
    title: "링크 확인",
    intro:
      "이 링크로 설정을 읽을 수 있는지 확인합니다. 저장하거나 적용하지 않습니다.",
    portalOnly: "이 링크는 포털만 추가하므로 확인할 내용이 없습니다.",
    needsPortal:
      "먼저 포털을 추가하고 로그인하세요. 그전에는 아무것도 확인하지 않습니다.",
    addPortal: "포털 추가",
    button: "확인",
    checking: "확인하는 중…",
    notSignedIn: "먼저 포털에 로그인한 뒤 다시 확인하세요.",
    assignmentsUnreadable:
      "회원님에게 할당된 권한 세트를 읽을 수 없습니다. 다시 확인하세요.",
    refused:
      "연결된 Provider가 이 링크의 포털과 일치하지 않아 아무것도 읽지 않았습니다.",
    failed: "확인을 끝낼 수 없습니다.",
    patternsHeading: "링크의 권한 세트",
    notAssigned: "회원님에게 할당되지 않아 확인하지 않았습니다.",
    ambiguousPattern:
      "이 패턴에 둘 이상의 권한 세트가 일치합니다. 같은 권한 세트를 가진 구성원은 여기서 멈춥니다.",
    readsHeading: "확인한 권한 세트",
    readable: "읽을 수 있습니다.",
    truncated: (max: number) => `처음 ${max}개의 권한 세트만 확인했습니다.`,
    selectedUsed: (roleName: string) =>
      `회원님은 ${roleName}을(를) 사용합니다.`,
    selectedNone: "링크의 권한 세트 중 회원님에게 할당된 것이 없습니다.",
    selectedAmbiguous:
      "회원님의 권한 세트 둘 이상이 일치하므로 여기서 멈추게 됩니다.",
    success: "이 링크로 설정을 읽을 수 있습니다.",
    warning: "설정을 읽을 수 없는 권한 세트가 있습니다. 아래를 확인하세요.",
    closing:
      "구성원마다 권한 세트가 할당되어 있는지는 여기서 확인할 수 없습니다.",
  },
  site: {
    shareTitle: "설정 전달",
    shareIntro: (site: string) =>
      `${site}의 설정 페이지가 내 설정을 요청하고 있습니다. "전달"을 누르면 아래에 표시된 모든 내용이 그 페이지로 전달됩니다. 페이지는 받은 설정을 이 브라우저 안에서만 사용하며, 다른 곳으로 보내거나 저장하지 않습니다.`,
    shareParts: "전달할 내용",
    shareLeftOut: (count: number) =>
      `포함되지 않는 Provider: ${count}개(꺼져 있거나 조직에서 배포할 수 없는 종류)`,
    shareContent: "전달할 데이터",
    shareApprove: "전달",
    shareApproved: "전달했습니다. 이전 페이지로 돌아가세요.",
    shareDeclined: "아무것도 전달하지 않았습니다. 이전 페이지로 돌아가세요.",
    previewTitle: "초안 미리 보기",
    previewIntro:
      "이 초안만 사용하는 구성원의 목록에서 내 역할이 어떻게 보이는지 현재 내 목록과 비교해 표시합니다. 저장하거나 적용하지 않습니다.",
    previewRoles: "내 역할",
    previewChanged: (count: number) => `바뀌는 역할: ${count}개`,
    previewUnchanged: (count: number) => `바뀌지 않는 역할: ${count}개`,
    previewTagsAdded: (names: string) => `붙는 태그: ${names}`,
    previewTagsRemoved: (names: string) => `떨어지는 태그: ${names}`,
    previewUnknown: (names: string) =>
      `다음 Provider의 역할은 아직 불러오지 않아 여기에 표시되지 않습니다: ${names}`,
    previewRenamed: (names: string) =>
      `다음 Provider는 이름이 바뀝니다. 이름에서 붙는 태그의 변화는 여기에 반영되지 않습니다: ${names}`,
    previewNoScript:
      "초안의 스크립트는 실행하지 않으므로 미리 보기에 반영되지 않습니다.",
    previewContent: "초안 내용",
    gone: "이 요청은 만료되었거나 유효하지 않습니다. 이전 페이지에서 다시 시작하세요.",
    unreadable: "설정을 읽을 수 없습니다.",
  },
};
