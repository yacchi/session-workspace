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
  sourceKindHelp: {
    "identity-center":
      "이 IAM Identity Center에서 사용자에게 할당된 계정과 역할을 읽습니다. 설정 항목은 없습니다.",
    s3: "S3에서 설정 객체 하나를 읽습니다. 아래에 S3 URL을 입력하세요.",
  },
  authStateNames: {
    connected: "연결됨",
    unreachable: "AWS에 연결할 수 없음",
    expired: "만료됨",
    "not-connected": "연결되지 않음",
  },
  providersIntro:
    "Provider는 스크립트에 쓸 설정을 가져옵니다. 활성화된 Provider는 각각 데이터 소스로 스크립트에 전달됩니다. 구성 파일은 Provider가 아니며 메뉴에 별도 항목이 있습니다.",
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
  refreshAllHelp:
    "활성화된 모든 Provider에서 가져오고 스크립트를 다시 실행합니다. 결과는 각 행에 표시됩니다.",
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
  providerTooLarge:
    "Provider 목록이 너무 커서 동기화할 수 없습니다. 이름, S3 키 또는 시작 URL을 줄이거나 Provider를 제거하세요.",
  columnName: "이름",
  columnKind: "종류",
  columnTarget: "대상",
  portal: "포털",
  columnAuth: "인증",
  columnSources: "데이터 소스",
  providerSources: "데이터 소스",
  providerSourcesHelp:
    "이 연결에서 가져올 항목입니다. 둘 다 선택하면 스크립트는 이 Provider에서 데이터 소스 두 개를 받습니다.",
  providerSourcesRequired: "데이터 소스를 하나 이상 선택하세요.",
  providerSourcesNone: "없음",
  providerTags: "태그",
  editorAddTitle: "Provider 추가",
  detailsTitle: "Provider 세부 정보",
  detailsSettingsTitle: "설정",
  providerName: "이름",
  providerNameHelp:
    "목록에 표시되는 이름입니다. 이름을 바꿔도 로그인 정보와 가져온 데이터는 유지됩니다.",
  providerNameFromSession:
    "구성 파일의 sso-session 이름입니다. 이름을 바꾸려면 구성 파일을 편집하세요.",
  saveAndConnect: "저장 후 연결",
  s3ListAfterConnect:
    "연결하면 계정과 권한 세트를 목록에서 선택할 수 있습니다.",
  providerKind: "종류",
  providerKindHelp:
    "S3는 IAM Identity Center로 로그인합니다. 로컬 서비스는 127.0.0.1의 HTTP 엔드포인트입니다.",
  projectKindHelp:
    "이 브라우저가 로그인한 AWS 프로젝트(Builder ID)를 읽습니다. 토큰은 저장하지 않습니다. 브라우저당 하나만 둘 수 있으며 이름은 항상 ‘AWS 프로젝트’입니다. 저장하면 한 번 가져옵니다.",
  providerEnabled: "사용",
  providerEnabledHelp:
    "비활성화된 Provider는 설정이 유지되지만, 가져오지 않으며 스크립트에도 전달되지 않습니다.",
  cancel: "취소",
  stateDisabled: "사용 안 함",
  stateSignedOut: "로그인되지 않음",
  stateNotFetched: "아직 가져오지 않음",
  uri: "S3 URL(s3://bucket/key)",
  uriHelp:
    "설정 객체입니다. s3://<버킷>/<키> 또는 https://<버킷>.s3.<리전>.amazonaws.com/<키> 형식으로 입력합니다. 저장하면 해당 버킷의 리전별 호스트에 대한 접근 권한만 요청합니다.",
  s3Region: "버킷 리전",
  s3RegionHelp:
    "버킷이 있는 리전입니다. 기본값은 sso-session의 sso_region입니다. https://<버킷>.s3.<리전>.amazonaws.com/<키> 형식의 URL이면 URL의 리전을 사용합니다.",
  s3RegionDefaultChoice: (region: string) => `기본값 (${region})`,
  s3RegionOther: "리전 입력",
  s3RegionTyped: "입력할 리전",
  bucketRegionElsewhere: (region: string) =>
    `버킷은 ${region}에 있습니다. 리전을 수정한 뒤 다시 저장하세요.`,
  bucketRegionUnverified:
    "버킷의 리전을 확인할 수 없습니다. 버킷 이름과 리전을 확인한 뒤 다시 저장하세요.",
  startUrl: "IAM Identity Center 시작 URL",
  startUrlHelp: "예: https://example.awsapps.com/start",
  oidcRegion: "OIDC 리전",
  oidcRegionHelp:
    "IAM Identity Center 인스턴스의 리전입니다. 예: ap-northeast-1",
  accountId: "AWS 계정 ID(12자리)",
  accountIdHelp: "객체를 읽는 역할을 소유한 계정입니다.",
  roleName: "권한 세트",
  accountChoice: "AWS 계정",
  accountChoicePlaceholder: "계정 선택",
  accountChoiceOther: "계정 ID 입력",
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
    "구성 파일의 [sso-session …] 섹션에서 고르세요. IAM Identity Center가 이미 추가된 세션은 표시되지 않습니다.",
  identityCenterMethod: "연결 방식",
  identityCenterMethodHelp:
    "포털 세션은 브라우저의 AWS 액세스 포털 로그인을 사용하며, 확장 프로그램은 토큰을 저장하지 않습니다. OIDC도 브라우저의 IAM Identity Center 로그인을 사용하며, 클라이언트 등록 정보와 1시간짜리 액세스 토큰만 저장하고 리프레시 토큰은 저장하지 않습니다. 토큰이 만료되면 다음 작업 때 승인 창이 다시 열리고, 로그인되어 있는 동안에는 저절로 닫힙니다. 포털 API가 동작하지 않으면 일시적으로 OIDC로 전환할 수 있습니다.",
  identityCenterMethodPortal: "포털 세션(기본값)",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "이 시작 URL은 awsapps.com 형식이므로 OIDC만 사용할 수 있습니다. 포털 세션을 사용하려면 구성 파일의 sso_start_url을 app.aws 형식(https://ssoins-….portal.<리전>.app.aws)으로 바꾸세요. 이 URL은 ~/.aws/config의 sso_start_url 또는 IAM Identity Center 콘솔의 설정에서 확인할 수 있습니다.",
  identityCenterPortalUnavailable:
    "포털 세션에는 app.aws 형식의 시작 URL(https://ssoins-….portal.<리전>.app.aws)이 필요합니다.",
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
    "아직 설정하지 않은 IAM Identity Center 포털이 탭에 열려 있으면 여기, 도구 모음 아이콘, 팝업에서 추가를 안내합니다.",
  providerCacheMaxAgeLabel: "목록을 다시 가져오기까지의 시간(분)",
  providerCacheManual: "수동으로만",
  providerCacheMaxAgeHelp:
    "팝업이나 설정 페이지를 열 때, 마지막으로 가져온 뒤 이 시간이 지난 Provider는 다시 가져옵니다. 로그인이나 연결 직후와 수동으로 가져올 때는 항상 가져옵니다.",
  portalTabDialogTitle: "포털 추가",
  portalTabDialogMessage: (startUrl: string) =>
    `구성 파일에 sso_start_url이 ${startUrl}인 [sso-session …] 섹션을 추가한 다음 Provider 추가로 넘어갑니다.`,
  portalTabSessionName: "sso-session 이름",
  portalTabAddFailed: (name: string) =>
    `구성 파일에 [sso-session ${name}]을(를) 추가하지 못했습니다.`,
  providersRefreshed: (updated: string) =>
    `구성 파일에 맞춰 Provider ${updated}개를 업데이트했습니다.`,
  providersOrphaned: (orphaned: string) =>
    `Provider ${orphaned}개가 구성 파일에 더 이상 없는 sso-session을 사용합니다. 아무것도 삭제하지 않았습니다. 세션을 다시 추가하거나 Provider를 제거하세요.`,
  providersUnlinked: (unlinked: string) =>
    `Provider ${unlinked}개의 [sso-session]이 구성 파일에 더 이상 없습니다. Provider는 삭제하지 않고 남겨 두며, 저장하면 구성 파일에 다시 추가합니다.`,
  roleNameHelp:
    "객체를 읽는 IAM Identity Center 권한 세트의 이름입니다. *를 포함할 수 있고, 쉼표로 구분해 여러 개를 적을 수 있습니다. 할당된 권한 세트 중 정확히 하나와 일치하는 첫 번째 패턴이 사용됩니다.",
  signedInAs: "로그인한 사용자",
  keyVariables: "S3 키에 쓸 수 있는 변수",
  keyVariablesHelp:
    "S3 URL의 키에 사용합니다. 예: users/{sso_user_name}/roles.ini. 가져올 때마다 로그인한 사용자의 값으로 바뀝니다.",
  iniS3Problem: (session: string, problem: string) =>
    `[sso-session ${session}]: ${problem} 이 문제를 고치기 전에는 해당 Provider가 S3를 읽지 않습니다.`,
  iniS3ProblemNames: {
    "key-unknown": "확장 프로그램이 모르는 sws_s3_ 키가 있습니다.",
    "url-invalid": "sws_s3_url이 S3 URL(s3://bucket/key) 형식이 아닙니다.",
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
  pendingHelp:
    "연결하면 IAM Identity Center와 S3 버킷에 대한 접근 권한을 요청한 뒤 로그인합니다. 허용하기 전에는 아무것도 저장하거나 가져오지 않습니다.",
  pendingHelpIdentityCenter:
    "연결하면 IAM Identity Center에 대한 접근 권한을 요청한 뒤 로그인합니다. 허용하기 전에는 아무것도 저장하거나 가져오지 않습니다.",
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
  lastFetchLocal: "이 브라우저에만 기록되며 동기화되지 않습니다.",
  loopback: "로컬 서비스 URL",
  loopbackHelp: "예: http://127.0.0.1:8765/config",
  optionsTitle: "Session Workspace 설정",
  optionsIntro:
    "Provider, 구성 파일, 진단 로그를 여기서 관리합니다. 팝업에는 연결 상태와 작업만 표시됩니다.",
  sectionProvider: "Provider",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "구성 파일",
  manualFieldLabel: "INI",
  sectionScript: "스크립트",
  sectionAssistant: "AI로 설정하기",
  sectionEffective: "실제 적용되는 설정",
  sectionTags: "태그",
  tagsIntro:
    "규칙은 위에서부터 적용됩니다. 프로필의 태그와 일치하는 규칙 중 가장 위에 있는 규칙이 색상과 정렬 가중치를 정합니다. 프로필 자체의 color와 sws_priority는 모든 규칙보다 우선하며, 색상은 아래 설정으로 규칙이 우선하게 할 수 있습니다.",
  tagPreferColorLabel: "태그 색상을 프로필 자체의 color보다 우선 적용",
  tagPreferColorHelp:
    "켜면 색상이 있는 규칙과 일치하는 프로필은 자체 color가 있어도 규칙의 색상으로 표시됩니다. AESR에서 가져온 설정처럼 모든 프로필에 color가 있을 때 사용하세요. 정렬 가중치는 바뀌지 않습니다.",
  tagsDetail:
    "태그가 ‘검색할 때만 표시’로 설정된 프로필은 검색하거나 팝업에서 그 태그를 고르기 전까지 팝업 목록에 표시되지 않습니다. 색상은 팝업 목록과 AWS Console 헤더에 표시됩니다. 정렬 가중치는 팝업이 ‘sws_priority순’으로 정렬될 때만 적용됩니다.",
  tagRulesTitle: "규칙",
  tagRulesEmpty:
    "아직 규칙이 없습니다. 아래 목록에서 태그를 고르거나 태그 이름을 입력해 추가하세요.",
  tagRuleListed: "목록 표시",
  tagListingNames: {
    always: "항상 표시",
    search: "검색할 때만 표시",
  },
  tagRuleListedSearchHint:
    "이 태그가 붙은 프로필은 검색하거나 팝업에서 이 태그를 고르기 전까지 팝업 목록에 표시되지 않습니다.",
  tagRuleColor: "색상",
  tagRuleNoColor: "색상 없음",
  tagRuleColorCode: "색상 코드",
  tagRuleColorInvalid: "#1a73e8 같은 색상 코드를 입력하세요.",
  tagRulePriority: "정렬 가중치(sws_priority)",
  tagRulePriorityHelp: "가중치가 없으면 비워 두세요.",
  tagRulePriorityInvalid: (limit: number) =>
    `-${limit}부터 ${limit}까지의 정수를 입력하세요.`,
  tagRuleMoveUp: "위로",
  tagRuleMoveUpFor: (tag: string) => `${tag} 규칙을 위로 이동`,
  tagRuleMoveDown: "아래로",
  tagRuleMoveDownFor: (tag: string) => `${tag} 규칙을 아래로 이동`,
  tagRuleDelete: "삭제",
  tagRuleDeleteFor: (tag: string) => `${tag} 규칙을 삭제`,
  tagAddLabel: "태그 이름",
  tagAddHelp:
    "소문자, 숫자, 마침표(.), 밑줄(_), 하이픈(-)만 사용해 최대 32자까지 입력할 수 있습니다. 새 규칙은 ‘항상 표시’로 시작합니다.",
  tagAddButton: "규칙 추가",
  tagAddInvalid:
    "태그 이름은 소문자, 숫자, 마침표(.), 밑줄(_), 하이픈(-)만 사용해 최대 32자까지 입력할 수 있습니다.",
  tagAddDuplicate: (tag: string) => `${tag} 규칙이 이미 있습니다.`,
  tagAddFull: (limit: number) => `규칙은 최대 ${limit}개까지 만들 수 있습니다.`,
  tagsInConfigTitle: "설정에 있는 태그",
  tagsInConfigHelp:
    "실제 적용되는 설정의 프로필에 붙은 태그와 태그별 프로필 수입니다. 어떤 태그에도 규칙을 추가할 수 있습니다.",
  tagsInConfigEmpty:
    "설정에 태그가 아직 없습니다. 프로필의 sws_tags에 작성하면 여기에 표시됩니다.",
  tagCount: (count: number) => `프로필 ${count}개`,
  tagHasRule: "규칙 있음",
  tagAddRuleFor: (tag: string) => `${tag} 규칙 추가`,
  optionsMenu: "설정 섹션",
  optionsVersion: (version: string) => `버전 ${version}`,
  optionsProposalMark: "제안 대기 중",
  sectionAppearance: "일반",
  appearanceTitle: "화면",
  appearanceIntro: "이 설정 페이지와 팝업의 모양입니다.",
  sectionSession: "세션",
  sessionIntro: "역할을 전환할 때 세션을 만들고 유지하는 방법입니다.",
  sectionConsole: "AWS Console",
  stateReportTitle: "이 확장 프로그램의 상태 공유",
  stateReportIntro:
    "문제를 보고할 때 이 내용을 붙여 넣으세요. 프로필 이름, 계정 ID, 역할 이름이 그대로 포함됩니다. 자격 증명과 토큰은 포함되지 않습니다.",
  stateReportCopy: "복사",
  stateReportRefresh: "새로 고침",
  stateReportSave: "파일로 저장",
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
    "전환한 역할의 세션을 자동으로 이어 가고 만료되기 전에 갱신합니다. 끄면 요청할 때만 세션을 갱신하고 이어 갑니다.",
  detailsSummary: "세부 정보",
  helpButtonLabel: (name: string) => `‘${name}’ 설명`,
  featureHelp: {
    sameAccountRole:
      "팝업에서 같은 계정의 다른 역할을 고르면, 현재 세션과 나란히 열지 현재 세션을 닫고 이동할지 묻습니다. 나란히 열면 두 세션이 함께 열려 있습니다.",
    resume:
      "세션이 만료되면 페이지에 역할을 재개하는 버튼이 표시됩니다. 누르기 전에는 아무 일도 일어나지 않습니다. 누르면 역할을 재개하고 같은 페이지를 다시 엽니다.",
    sessionsSideBySide: (tabGroupingName: string) =>
      `다른 계정의 역할로 전환하면 새 세션으로 열리므로 운영과 개발을 동시에 열어 둘 수 있습니다. AWS Console 헤더에는 각 프로필의 색상이 표시됩니다. ‘${tabGroupingName}’이(가) 켜져 있으면 계정별 탭을 각각의 탭 그룹으로 묶습니다.`,
    tagFilter:
      "규칙이 있는 태그는 팝업 왼쪽 열 아래쪽에 표시됩니다. 태그를 누르면 누른 태그를 모두 가진 프로필만 표시하고, 다시 누르면 그 태그가 빠집니다. 선택은 이 기기에 유지됩니다.",
  },
  consoleEnhancementsLabel: "AWS Console에 적용되는 변경 사항",
  consoleEnhancementsHelp:
    "이 확장 프로그램이 AWS Console 페이지에 적용하는 변경입니다. 항목마다 끌 수 있습니다.",
  consoleEnhancementNames: {
    headerTint: "헤더를 프로필의 색상으로 표시",
    quietSignOut: "로그아웃할 때 현재 탭 유지",
    renewalNotice: "백그라운드에서 세션이 갱신되면 알림 표시",
    japaneseMenuFit: "일본어 화면에서 계정 메뉴를 내용에 맞게 넓히기",
    tabGrouping: "계정별로 Console 탭 묶기",
    sessionChooserNames: "AWS 세션 선택 화면에 프로필 이름 표시",
    signedOutDialogGuard:
      "만료된 세션 대화 상자를 닫아도 다른 세션으로 이동하지 않음",
    resumePrompt: "만료된 페이지에 재개 버튼 표시",
  },
  consoleEnhancementHelp: {
    headerTint: "프로필에 색상이 있으면 Console 헤더에 그 색상을 사용합니다.",
    quietSignOut:
      "AWS는 로그아웃할 때마다 세션 선택 화면을 엽니다. 켜면 이 화면이 백그라운드 탭에서 열리고 현재 페이지는 그대로 열려 있습니다.",
    renewalNotice:
      "세션을 갱신해도 페이지에는 아무 변화가 없습니다. 켜면 세션이 갱신되었다는 알림을 페이지에 표시합니다.",
    japaneseMenuFit:
      "일본어 화면에서는 AWS의 계정 메뉴가 상자보다 넓어서, 가장자리의 버튼은 스크롤하지 않으면 누를 수 없습니다. 켜면 메뉴가 내용에 맞게 넓어집니다.",
    tabGrouping:
      "탭을 계정별로 묶습니다. 그룹 이름은 aws_account_name이며, 없으면 AWS 계정 별칭을 사용합니다. 둘 다 없는 계정은 묶지 않습니다.",
    sessionChooserNames:
      "AWS 세션 선택 화면은 세션을 계정 ID와 역할로 나열합니다. 각 카드 위쪽에 프로필 이름을 추가하며, 그 밖에는 바꾸지 않습니다.",
    signedOutDialogGuard:
      "세션이 만료되면 AWS가 대화 상자를 표시합니다. 바깥을 클릭하거나 Esc를 누르면 확인 없이 탭이 열려 있는 다른 세션으로 옮겨집니다. 켜면 이 동작은 아무 일도 하지 않습니다. 대화 상자의 로그인 버튼은 같은 페이지를 다시 불러옵니다.",
    resumePrompt:
      "세션이 만료된 페이지에 ‘이 역할로 재개’ 버튼을 표시합니다. 꺼도 팝업에서 재개할 수 있습니다.",
  },
  consoleEnhancementDetail: {
    renewalNotice:
      "알림은 세션이 만료된다는 사실을 기억하도록 하기 위해 있습니다.",
    tabGrouping: "직접 만든 그룹의 탭은 옮기지 않습니다.",
  } as Record<string, string | undefined>,
  sameAccountSwitchingLabel: "열린 세션 중 같은 계정의 세션에서 전환",
  sameAccountSwitchingHelp:
    "source_profile 세션이 열려 있지 않고 같은 계정에 열린 세션이 정확히 하나 있으면, 그 세션에서 전환합니다.",
  sameAccountSwitchingDetail:
    "~/.aws/config에서 role_arn은 source_profile을 통해 도달하며, 기본적으로 전환은 그 세션에서 이루어집니다. 이 설정은 권한을 추가로 주지 않습니다. 요청은 Console의 역할 전환 페이지가 보내는 것과 같고, 허용 여부는 여전히 역할의 신뢰 정책이 정합니다. 바뀌는 것은 여러 세션 중 어느 세션이 요청을 보내는지뿐입니다.",
  sameAccountEntryLegend: "같은 계정의 다른 역할을 고를 때",
  sameAccountEntryHelp:
    "현재 탭과 같은 계정의 역할을 고를 때 어떻게 할지 정합니다. 다른 계정의 역할을 고르면 항상 세션을 추가합니다.",
  sameAccountEntryNames: {
    ask: "매번 묻기",
    add: "세션 추가(이전과 같이)",
    replace: "세션 교체",
  },
  sameAccountEntryHelps: {
    ask: "매번 추가할지 교체할지 고릅니다. 기본값입니다.",
    add: "AWS의 기본 동작입니다. 역할마다 별도 세션으로 열리므로 세션이 하나 늘어납니다.",
    replace:
      "현재 세션을 닫고 전환한 뒤 같은 페이지를 새 세션에서 엽니다. 세션 수는 그대로입니다.",
  },
  sameAccountEntryDetail: {
    ask: "교체하면 세션이 닫히므로 묻지 않고 교체해서는 안 됩니다.",
    replace:
      "전환은 원본 세션에서 시작하므로 역할끼리 서로 신뢰할 필요가 없습니다.",
  } as Record<string, string | undefined>,
  spanMinutes: (minutes: number) => `${minutes}분`,
  spanHoursMinutes: (hours: number, minutes: number) =>
    `${hours}시간 ${minutes}분`,
  spanDays: (days: number) => `${days}일`,
  signedInNameEmail: (name: string, email: string) => `${name} (${email})`,
};
