import type { ProvidersCopy } from "../en/providers";

export const providersCopyKo: ProvidersCopy = {
  select: "동작 대상 Provider",
  selectHelp: "연결, 가져오기, 연결 해제가 적용되는 Provider입니다.",
  kindNames: {
    s3: "IAM Identity Center",
    loopback: "로컬 서비스",
    project: "AWS 프로젝트(Builder ID)",
  },
  projectProviderName: "AWS 프로젝트",
  sourceKindNames: {
    "identity-center": "Identity Center API(계정 및 역할)",
    s3: "S3 객체",
    loopback: "로컬 서비스",
    project: "프로젝트 목록",
  },
  authStateNames: {
    connected: "연결됨",
    unreachable: "AWS에 연결할 수 없음",
    expired: "만료됨",
    "not-connected": "연결되지 않음",
  },
  providersIntro: "구성을 가져오는 Provider 목록입니다.",
  providersHelp:
    "활성화된 Provider는 각각 데이터 소스로 스크립트에 전달됩니다.",
  providersEmpty: "아직 설정된 Provider가 없습니다.",
  providersUnreadable:
    "Provider 목록을 읽을 수 없습니다. 아무것도 삭제되지 않았습니다.",
  providersNone: "설정된 Provider가 없습니다.",
  providerAdd: "Provider 추가",
  providerRemove: "제거",
  providerRemoveTitle: "Provider 제거",
  providerRemoveConfirm: (name: string) =>
    `‘${name}’ Provider를 제거할까요? 로그인 정보와 가져온 데이터도 함께 제거됩니다.`,
  providerRemoveSession: (session: string) =>
    `구성 파일의 [sso-session ${session}] 섹션도 함께 삭제됩니다.`,
  rowDetails: "세부 정보",
  rowEnable: "켜기",
  rowRunning: "진행 중",
  rowSignIn: "로그인",
  listStatusScope: "Provider 목록:",
  refreshAll: "모두 가져오기",
  refreshRunning: "가져오는 중…",
  refreshSkipped: "건너뜀: 사용 안 함.",
  refreshNone: "활성화된 Provider가 없습니다. 먼저 하나를 켜세요.",
  refreshSummary: (result: {
    ok: number;
    failed: number;
    skipped: number;
  }): string => {
    const attempted = result.ok + result.failed;
    const parts = [
      `활성화된 Provider ${attempted}개 중 ${result.ok}개에서 가져왔습니다.`,
    ];
    if (result.failed > 0)
      parts.push(
        `${result.failed}개는 실패했습니다. 이유는 각 행에 표시됩니다.`,
      );
    if (result.skipped > 0)
      parts.push(`비활성화된 Provider ${result.skipped}개는 건너뛰었습니다.`);
    return parts.join(" ");
  },
  detailsEdit: "설정 편집",
  detailsClose: "닫기",
  discardTitle: "변경 사항 버리기",
  discardMessage:
    "저장되지 않은 변경 사항이 있습니다. 변경 사항을 버리고 세부 정보로 돌아갈까요?",
  discardKeep: "계속 편집",
  discardConfirm: "변경 사항 버리기",
  providerListFull: (limit: number) =>
    `Provider는 최대 ${limit}개까지입니다. 먼저 Provider를 제거하세요.`,
  columnName: "이름",
  columnKind: "종류",
  columnTarget: "대상",
  portal: "포털",
  columnAuth: "인증",
  columnSources: "데이터 소스",
  providerSources: "데이터 소스",
  providerSourcesHelp:
    "읽어 올 항목을 고릅니다. 고른 항목마다 데이터 소스로 스크립트에 전달됩니다.",
  providerSourcesRequired: "데이터 소스를 하나 이상 선택하세요.",
  providerSourcesNone: "없음",
  providerTags: "태그",
  editorAddTitle: "Provider 추가",
  detailsTitle: "Provider 세부 정보",
  detailsSettingsTitle: "설정",
  providerName: "이름",
  providerNameHelp: "목록에 표시되는 이름입니다.",
  providerNameFromSession:
    "[sso-session]의 이름입니다. 구성 파일에서 바꾸세요.",
  saveAndConnect: "저장 후 연결",
  s3ListAfterConnect:
    "연결하면 계정과 권한 세트를 목록에서 선택할 수 있습니다.",
  providerKind: "종류",
  projectKindHelp:
    "이 브라우저에서 로그인한 AWS 프로젝트(Builder ID) 목록을 읽어 옵니다.",
  providerEnabled: "사용",
  providerEnabledHelp:
    "꺼져 있는 동안에는 가져오지도, 스크립트에 전달하지도 않습니다.",
  cancel: "취소",
  stateDisabled: "사용 안 함",
  stateSignedOut: "로그인되지 않음",
  stateNotFetched: "아직 가져오지 않음",
  uri: "S3 URL(s3://bucket/key)",
  uriHelp:
    "s3://<버킷>/<키> 형식으로 입력합니다(https://<버킷>.s3.<리전>.amazonaws.com/<키>도 됩니다).",
  s3Region: "버킷 리전",
  s3RegionHelp: "버킷이 있는 리전입니다. 기본값은 sso_region입니다.",
  s3RegionDefaultChoice: (region: string) => `기본값 (${region})`,
  s3RegionOther: "리전 입력",
  s3RegionTyped: "입력할 리전",
  bucketRegionElsewhere: (region: string) =>
    `버킷은 ${region}에 있습니다. 리전을 수정한 뒤 다시 저장하세요.`,
  bucketRegionUnverified:
    "버킷의 리전을 확인할 수 없습니다. 버킷 이름과 리전을 확인한 뒤 다시 저장하세요.",
  startUrl: "IAM Identity Center 시작 URL",
  oidcRegion: "OIDC 리전",
  accountId: "AWS 계정 ID(12자리)",
  accountIdHelp: "객체를 읽는 역할을 소유한 계정입니다.",
  roleNameNote: "객체를 읽는 권한 세트입니다.",
  roleName: "권한 세트",
  accountChoice: "AWS 계정",
  accountChoicePlaceholder: "계정 선택",
  accountChoiceOther: "계정 ID 입력",
  s3UrlPerRole: "권한 세트마다 S3 URL을 따로 지정",
  s3UrlPerRoleNote: "할당된 권한 세트와 일치하는 첫 번째 행을 사용합니다.",
  s3UrlRowAdd: "권한 세트 추가",
  s3UrlsDiffer: "모든 S3 URL은 같은 버킷과 리전을 사용해야 합니다.",
  roleChoice: "할당된 권한 세트",
  roleChoicePlaceholder: "선택하면 아래 입력란에 채워집니다",
  identityCenterSession: "sso-session",
  identityCenterSessionSummary: (startUrl: string, region: string) =>
    `${startUrl}(${region})에 연결합니다.`,
  identityCenterSessionSummaryNamed: (
    sessionName: string,
    startUrl: string,
    region: string,
  ) =>
    `구성 파일의 [sso-session ${sessionName}]입니다. ${startUrl}(${region})에 연결합니다. 구성 파일에서 바꾸세요.`,
  identityCenterSessionHelp:
    "구성 파일에서 아직 추가하지 않은 IAM Identity Center의 [sso-session]을 고르세요.",
  identityCenterMethod: "연결 방식",
  identityCenterMethodHelp:
    "기본값은 포털 세션이며, 포털 API가 작동하지 않을 때 OIDC를 씁니다.",
  identityCenterMethodPortal: "포털 세션(기본값)",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "이 시작 URL에서는 OIDC만 사용할 수 있습니다. 포털 세션을 사용하려면 sso_start_url을 app.aws 형식으로 바꾸세요.",
  portalAwaitingSignIn:
    "AWS 액세스 포털을 별도 창에서 열었습니다. 로그인하면 창이 닫히고 작업이 이어집니다.",
  portalSessionRemaining: "포털 세션 남은 시간",
  portalBroken:
    "AWS 액세스 포털 API가 예상과 다른 응답을 반환했습니다. OIDC로 일시적으로 전환할 수 있습니다.",
  portalSwitchToOidc: "OIDC로 일시 전환",
  portalSwitchedToOidc:
    "OIDC로 전환했습니다. ‘연결’로 로그인하세요. 포털 세션으로 되돌리려면 ‘설정 편집’에서 ‘연결 방식’을 바꾸세요.",
  identityCenterNoSession:
    "추가할 수 있는 sso-session이 없습니다. 구성 파일에 [sso-session …] 섹션을 추가하고 먼저 활성화하세요.",
  portalTabNotice: (startUrl: string) =>
    `열려 있는 IAM Identity Center 포털(${startUrl})을 추가할 수 있습니다.`,
  portalTabAdd: "추가",
  portalTabDismiss: "추가 안 함",
  portalTabStop: "다시 표시 안 함",
  detectOpenPortalsLabel: "열려 있는 IAM Identity Center 포털 감지",
  detectOpenPortalsHelp:
    "아직 설정하지 않은 IAM Identity Center 포털이 탭에 열려 있으면 추가를 안내합니다.",
  providerCacheMaxAgeLabel: "목록을 다시 가져오기까지의 시간(분)",
  providerCacheManual: "수동으로만",
  providerCacheMaxAgeHelp:
    "팝업이나 이 페이지를 열 때 마지막으로 가져온 지 이 시간이 지난 Provider는 다시 가져옵니다.",
  portalTabDialogTitle: "포털 추가",
  portalTabDialogMessage: (startUrl: string) =>
    `이 IAM Identity Center 포털을 Provider로 추가하고 연결할까요? ${startUrl}`,
  providersRefreshed: (updated: string) =>
    `구성 파일에 맞춰 Provider ${updated}개를 업데이트했습니다.`,
  providersOrphaned: (orphaned: string) =>
    `Provider ${orphaned}개가 구성 파일에 더 이상 없는 sso-session을 사용합니다. 아무것도 삭제하지 않았습니다. 세션을 다시 추가하거나 Provider를 제거하세요.`,
  providersUnlinked: (unlinked: string) =>
    `Provider ${unlinked}개의 [sso-session]이 구성 파일에 더 이상 없습니다. Provider는 삭제하지 않고 남겨 두며, 저장하면 구성 파일에 다시 추가합니다.`,
  roleNameHelp: "*를 넣을 수 있고, 쉼표로 구분해 여러 개를 쓸 수 있습니다.",
  signedInAs: "로그인한 사용자",
  keyVariables: "S3 키에 쓸 수 있는 변수",
  keyVariablesHelp:
    "S3 키에 사용할 수 있습니다. 예: users/{sso_user_name}/roles.ini",
  iniS3Problem: (session: string, problem: string) =>
    `[sso-session ${session}]: ${problem} 이 문제를 고치기 전에는 해당 Provider가 S3를 읽지 않습니다.`,
  iniS3ProblemNames: {
    "key-unknown": "확장 프로그램이 모르는 sws_s3_ 키가 있습니다.",
    "url-invalid": "sws_s3_url이 S3 URL(s3://bucket/key) 형식이 아닙니다.",
    "url-count-differs":
      "sws_s3_url에는 URL을 하나만 쓰거나 sws_s3_role_name의 권한 세트와 같은 수만큼 써야 합니다.",
    "urls-differ":
      "sws_s3_url의 URL은 모두 같은 버킷과 리전을 사용해야 합니다.",
    "region-invalid": "확장 프로그램이 읽을 수 없는 S3 리전입니다.",
    "profile-retired":
      "sws_s3_profile은 더 이상 읽지 않습니다. 대신 sws_s3_account_id와 sws_s3_role_name을 사용하세요.",
    "pattern-incomplete":
      "sws_s3_account_id와 sws_s3_role_name은 함께 설정해야 합니다.",
    "pattern-invalid":
      "sws_s3_account_id가 12자리 계정 ID가 아니거나, sws_s3_role_name이 *를 포함할 수 있는 권한 세트 이름을 쉼표로 구분한 최대 8개의 목록이 아닙니다.",
  },
  fetchResolved: (roleName: string, pattern: string) =>
    `${roleName} (${pattern}와(과) 일치)`,
  fetchNoMatch: (patterns: string, candidates: string) =>
    `할당된 권한 세트 중 ${patterns}와(과) 일치하는 것이 없습니다. 할당됨: ${candidates}. S3 객체를 가져오지 않습니다.`,
  fetchAmbiguous: (pattern: string, candidates: string) =>
    `${pattern}와(과) 일치하는 권한 세트가 여러 개입니다: ${candidates}. S3 객체를 가져오지 않습니다.`,
  fetchNoneAssigned: "없음",
  fetchNotSet:
    "설정되지 않았습니다. 공급자를 편집해 계정과 권한 세트를 설정하세요. 그때까지 S3 객체는 가져오지 않습니다.",
  iniS3KeyVariableInvalid: (token: string) =>
    `sws_s3_url의 ${token}은(는) 사용할 수 있는 변수({sso_user_name}, {sso_email}, {sso_attr:<키>})가 아닙니다.`,
  iniSourcesProblem: (session: string, problem: string) =>
    `[sso-session ${session}]: ${problem} 이 문제를 고치기 전에는 sws_sources를 사용하지 않습니다.`,
  iniSourcesProblemNames: {
    "sources-empty": "sws_sources가 비어 있습니다.",
    "sources-s3-without-url":
      "sws_sources에 s3가 있지만 sws_s3_url이 없습니다.",
  },
  iniSourcesUnknown: (token: string) =>
    `sws_sources의 ${token}은(는) identity-center나 s3가 아닙니다.`,
  iniTagsInvalid: (session: string, token: string) =>
    `[sso-session ${session}]: sws_tags의 ${token}은(는) 태그로 쓸 수 없습니다(소문자, 숫자, 마침표(.), 밑줄(_), 하이픈(-)만 사용해 최대 32자). 이 값은 무시합니다.`,
  iniTagsOverflow: (session: string, max: number) =>
    `[sso-session ${session}]: sws_tags에 태그가 ${max}개보다 많습니다. 나머지는 무시합니다.`,
  iniS3Declared: (session: string) =>
    `구성 파일의 [sso-session ${session}]에서 지정했습니다. 변경은 거기서 하세요.`,
  iniWriteBack: (session: string) =>
    `구성 파일의 [sso-session ${session}]과(와) 동기화됩니다. 저장하면 구성 파일도 업데이트합니다.`,
  iniWriteBackRefused: (session: string) =>
    `이 변경은 구성 파일의 [sso-session ${session}]에 쓸 수 없어 저장하지 않았습니다.`,
  iniWriteBackFailed: (session: string) =>
    `변경 내용은 저장했지만 구성 파일의 [sso-session ${session}]을(를) 업데이트하지 못했습니다.`,
  iniSessionNameTaken: (name: string) =>
    `구성 파일에 이미 [sso-session ${name}]이(가) 있습니다. 다른 이름을 선택하세요.`,
  iniSessionNameUnusable:
    "이 이름은 구성 파일의 [sso-session]에 사용할 수 없습니다. ], #, ; 문자를 넣지 마세요.",
  iniNoticeOtherIdentityCenter: (session: string) =>
    `구성 파일의 [sso-session ${session}]은(는) 다른 IAM Identity Center를 가리키므로 이 Provider와 동기화하지 않습니다.`,
  iniNoticeNameDiffers: (session: string) =>
    `구성 파일의 [sso-session ${session}]은(는) 이 IAM Identity Center를 가리키지만 이름이 달라 사용하지 않습니다.`,
  pendingState: "연결 대기 중",
  pendingFromManual: (session: string) =>
    `구성 파일의 [sso-session ${session}]에서 가져왔습니다.`,
  pendingHelp: "연결하면 접근 권한을 요청한 뒤 로그인합니다.",
  iniSettingsWriteBackRefused: (section: string) =>
    `이 변경은 구성 파일의 [${section}]에 쓸 수 없어 저장하지 않았습니다.`,
  iniSettingsWriteBackFailed: (section: string) =>
    `변경은 저장했지만 구성 파일의 [${section}]을(를) 업데이트하지 못했습니다.`,
  iniSettingsUpdated: (count: number) =>
    `구성 파일에 맞춰 태그 규칙과 설정 ${count}개를 업데이트했습니다.`,
  iniTagRulesFull: (count: number, max: number) =>
    `태그 규칙이 이미 ${max}개 있어 구성 파일의 태그 규칙 ${count}개를 추가하지 않았습니다.`,
  iniSettingsProblem: (where: string) =>
    `구성 파일의 ${where}은(는) 이름이나 값을 인식할 수 없어 사용하지 않습니다.`,
  configFileFilled: (count: number) =>
    `Provider, 태그 규칙, 설정 ${count}개를 구성 파일에 추가했습니다.`,
  configFileSyncedMark: "동기화",
  configFilePasteKept: (count: number) =>
    `동기화된 섹션 ${count}개를 끝에 남겼습니다.`,
  configFilePasteUndo: "실행 취소",
  sessionRemaining: "세션 남은 시간",
  lastFetch: "마지막으로 가져온 시각",
  lastFetchNever: "아직 가져온 적이 없습니다.",
  lastFetchOk: (when: string) => `${when}에 성공했습니다.`,
  lastFetchFailed: (when: string, code: string) =>
    `${when}에 실패했습니다(${code}).`,
  lastFetchFailedBecause: (when: string, reason: string, code: string) =>
    `${when}에 실패했습니다. ${reason}(${code}).`,
  fetchFailureReasons: {
    STATUS_REJECTED:
      "서버가 오류 상태로 응답했습니다. S3라면 해당 버킷과 키에 객체가 있는지 확인하세요",
    ACCESS_DENIED:
      "접근이 거부되었습니다. 역할에 s3:GetObject 권한이 있는지 확인하세요. s3:ListBucket 권한이 없으면 S3는 객체가 없을 때도 이렇게 응답합니다",
    CONTENT_TYPE_REJECTED:
      "Content-Type이 텍스트로 읽는 형식(예: text/plain)이 아닙니다",
    CONTENT_LENGTH_REJECTED:
      "본문이 너무 크거나, 압축되어 있거나, 크기가 Content-Length와 맞지 않습니다",
    UTF8_REJECTED: "본문이 UTF-8 텍스트가 아닙니다",
  },
  lastFetchLastSuccess: (when: string) => `${when}에 마지막으로 성공했습니다.`,
  loopback: "로컬 서비스 URL",
  loopbackHelp: "예: http://127.0.0.1:8765/config",
  optionsTitle: "Session Workspace 설정",
  sectionProvider: "Provider",
  providerSettingsTitle: "Provider 설정",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "구성 파일",
  manualFieldLabel: "INI",
  sectionScript: "스크립트",
  sectionAssistant: "AI로 설정하기",
  sectionEffective: "실제 적용되는 설정",
  sectionTags: "태그",
  tagsIntro: "태그마다 프로필의 색상, 정렬 가중치, 목록 표시를 정합니다.",
  tagPreferColorLabel: "태그 색상을 프로필 자체의 color보다 우선 적용",
  tagPreferColorHelp: "켜면 규칙의 색이 프로필 자체의 color보다 우선합니다.",
  tagsDetail:
    "일치하는 규칙 중 가장 위의 규칙이 프로필의 색과 정렬 가중치를 정합니다. '검색할 때만 표시' 태그가 붙은 프로필은 검색하거나 태그를 고를 때만 표시됩니다.",
  tagRulesTitle: "규칙",
  tagRulesEmpty: "아직 규칙이 없습니다.",
  tagRuleTag: "태그",
  tagRuleActions: "작업",
  tagRuleListed: "목록 표시",
  tagListingNames: {
    always: "항상 표시",
    search: "검색할 때만 표시",
  },
  tagRuleColor: "색상",
  tagRuleNoColor: "색상 없음",
  tagRuleColorCode: "색상 코드",
  tagRuleColorInvalid: "#1a73e8 같은 색상 코드를 입력하세요.",
  tagRulePriority: "정렬 가중치",
  tagRulePriorityHelp:
    "구성 파일에 sws_priority로 기록됩니다. 가중치가 없으면 비워 두세요.",
  tagRulePriorityNone: "없음",
  tagMatch: "적용 조건",
  tagMatchNone: "자동으로 적용하지 않음",
  tagMatchProvider: "Provider 이름에서 적용됨",
  tagFromProvider: (names: string) =>
    `Provider ‘${names}’의 이름에서 적용됩니다.`,
  tagMatchHint:
    "조건에 맞는 역할에 태그를 자동으로 붙입니다. 예: Account(`*prod*`) && Role(`*Admin*`). * 는 임의의 문자열, && 는 그리고, || 는 또는, ! 는 부정입니다.",
  tagMatchCount: (count: number) => `일치하는 역할: ${count}개`,
  tagMatchProblems: {
    syntax: (position: number) =>
      `${position}번째 문자 근처를 확인하세요. 작성 예: Account(\`*prod*\`)`,
    function: (position: number) =>
      `${position}번째 문자의 이름은 사용할 수 없습니다. Account와 Role을 사용할 수 있습니다.`,
    limit: () => "조건이 너무 길거나 괄호가 너무 깊습니다.",
  },
  tagRuleControlFor: (control: string, tag: string) => `${tag}의 ${control}`,
  tagRulePriorityInvalid: (limit: number) =>
    `-${limit}부터 ${limit}까지의 정수를 입력하세요.`,
  tagRuleMoveUpFor: (tag: string) => `${tag} 규칙을 위로 이동`,
  tagRuleMoveDownFor: (tag: string) => `${tag} 규칙을 아래로 이동`,
  tagRuleDelete: "삭제",
  tagRuleDeleteFor: (tag: string) => `${tag} 규칙을 삭제`,
  tagRuleReorderFor: (tag: string) => `${tag} 규칙 순서 바꾸기`,
  tagRuleMovedTo: (tag: string, position: number) =>
    `${tag} 규칙을 ${position}번째로 옮겼습니다.`,
  tagAddLabel: "태그 이름",
  tagAddHelp: "영문 소문자, 숫자와 . _ -를 쓸 수 있습니다(최대 32자).",
  tagAddButton: "규칙 추가",
  tagAddInvalid:
    "태그 이름은 소문자, 숫자, 마침표(.), 밑줄(_), 하이픈(-)만 사용해 최대 32자까지 입력할 수 있습니다.",
  tagAddDuplicate: (tag: string) => `${tag} 규칙이 이미 있습니다.`,
  tagAddFull: (limit: number) => `규칙은 최대 ${limit}개까지 만들 수 있습니다.`,
  tagProfileCount: "프로필",
  tagProfileCountHelp: "실제 적용되는 설정에서 이 태그가 있는 프로필 수입니다.",
  tagAddRuleFor: (tag: string) => `${tag} 규칙 추가`,
  optionsMenu: "설정 섹션",
  optionsVersion: (version: string) => `버전 ${version}`,
  optionsProposalMark: "제안 대기 중",
  sectionAppearance: "일반",
  appearanceTitle: "화면",
  sectionSession: "세션",
  sectionDiagnostics: "진단",
  sessionDetailsIntro: "열려 있는 세션 목록을 별도의 창에서 엽니다.",
  sessionDetailsOpen: "열기",
  sectionConsole: "AWS Console",
  stateReportTitle: "이 확장 프로그램의 상태 공유",
  stateReportIntro:
    "문제를 보고할 때 이 내용을 공유해 주세요. 프로필, 계정, 역할, 사용자 이름은 profile-1 같은 임시 이름으로 바뀌어 있으며, 같은 것에는 항상 같은 임시 이름이 붙습니다. 자격 증명과 토큰은 포함되지 않습니다.",
  stateReportNames: "실제 이름 포함",
  stateReportNamesHint:
    "프로필 이름, 계정 ID, 역할 이름, 사용자의 이름이나 이메일 주소가 포함됩니다. 공개된 곳에는 붙여 넣지 마세요.",
  stateReportCopy: "복사",
  stateReportRefresh: "새로 고침",
  stateReportSave: "파일로 저장",
  stateReportProblem: "문제 보고",
  stateReportSaved: (name: string) =>
    `다운로드 폴더에 ${name} 파일로 저장했습니다.`,
  stateReportSavedNameCopied: (name: string) =>
    `다운로드 폴더에 ${name} 파일로 저장했습니다. 파일 이름을 클립보드에 복사했습니다.`,
  stateReportCopied: "복사했습니다.",
  stateReportCopyFailed:
    "클립보드에 쓸 수 없습니다. 아래 상자에서 텍스트를 복사하세요.",
  stateReportFailed: "상태를 읽을 수 없습니다.",
  themeLabel: "모양",
  themeNames: {
    system: "브라우저 설정에 맞춤",
    light: "밝게",
    dark: "어둡게",
  },
  localeLabel: "언어",
  localeSystem: "브라우저 설정에 맞춤",
  lifecycleAutomationLabel: "세션 자동화",
  lifecycleAutomationHelp:
    "확장 프로그램이 로그아웃, 만료된 세션 재개, 세션 목록에서의 작업을 할 수 있게 합니다.",
  helpButtonLabel: (name: string) => `‘${name}’ 설명`,
  featureHelp: {
    sameAccountRole:
      "같은 계정의 다른 역할을 고르면 현재 세션과 나란히 열지, 바꿀지 묻습니다.",
    sessionsSideBySide: (tabGroupingName: string) =>
      `다른 계정의 역할은 별도 세션으로 열리므로 여러 개를 함께 열어 둘 수 있습니다. '${tabGroupingName}'이(가) 켜져 있으면 계정마다 탭 그룹이 따로 생깁니다.`,
    tagFilter:
      "팝업 왼쪽 열 아래의 태그를 누르면 누른 태그를 모두 가진 프로필만 표시합니다.",
  },
  consoleEnhancementNames: {
    headerTint: "헤더를 프로필의 색상으로 표시",
    quietSignOut: "로그아웃할 때 현재 탭 유지",
    japaneseMenuFit: "일본어 화면에서 계정 메뉴를 내용에 맞게 넓히기",
    tabGrouping: "계정별로 Console 탭 묶기",
    sessionChooserNames: "AWS 세션 선택 화면에 프로필 이름 표시",
    askBeforeSoleSession:
      "세션이 하나뿐이어도 계정이 없는 링크를 열 때 세션 선택 화면 표시",
    signedOutDialogGuard:
      "만료된 세션 대화 상자를 닫아도 다른 세션으로 이동하지 않음",
    resumePrompt: "만료된 페이지에 재개 버튼 표시",
  },
  consoleEnhancementHelp: {
    headerTint: "전환한 프로필의 색으로 콘솔 헤더를 칠합니다.",
    quietSignOut:
      "로그아웃 후 AWS 세션 선택 페이지를 백그라운드 탭에서 열어 보고 있던 페이지를 남겨 둡니다.",
    japaneseMenuFit: "일본어 표시에서 AWS 계정 메뉴를 내용에 맞게 넓힙니다.",
    tabGrouping:
      "콘솔 탭을 계정별 탭 그룹으로 묶습니다. 직접 만든 그룹은 건드리지 않습니다.",
    sessionChooserNames:
      "AWS 세션 선택 페이지의 각 카드에 프로필 이름을 더합니다.",
    askBeforeSoleSession:
      "계정이 없는 Console 링크를 열 때 세션이 하나뿐이어도 그 세션으로 바로 들어가지 않고 AWS의 세션 선택 화면을 보여 줍니다.",
    signedOutDialogGuard:
      "만료 대화 상자 바깥을 클릭하거나 Esc를 눌러도 다른 세션으로 이동하지 않게 합니다.",
    resumePrompt:
      "만료된 페이지에 역할을 재개하는 버튼을 표시합니다. 누르기 전에는 아무것도 하지 않습니다.",
  },
  sameAccountSwitchingLabel: "열린 세션 중 같은 계정의 세션에서 전환",
  sameAccountSwitchingHelp:
    "source_profile 세션이 없으면 같은 계정에 열려 있는 세션에서 전환합니다.",
  sameAccountEntryLegend: "같은 계정의 다른 역할을 고를 때",
  sameAccountEntryNames: {
    ask: "매번 묻기",
    add: "세션 추가(이전과 같이)",
    replace: "세션 교체",
  },
  sameAccountEntryHelps: {
    add: "역할마다 별도의 세션으로 엽니다.",
    replace: "현재 세션을 닫고 전환한 뒤 보던 페이지를 다시 엽니다.",
  },
  spanMinutes: (minutes: number) => `${minutes}분`,
  spanHoursMinutes: (hours: number, minutes: number) =>
    `${hours}시간 ${minutes}분`,
  spanDays: (days: number) => `${days}일`,
  signedInNameEmail: (name: string, email: string) => `${name} (${email})`,
};
