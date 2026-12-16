import type { ProvidersCopy } from "../en/providers";

export const providersCopyKo: ProvidersCopy = {
  select: "동작 대상 Provider",
  selectHelp: "연결, 가져오기, 연결 해제가 적용되는 Provider입니다.",
  kindNames: {
    s3: "IAM Identity Center",
    loopback: "네이티브 로컬 서비스",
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
      "이 연결이 인증하는 IAM Identity Center에 할당된 계정과 역할을 읽습니다. 자체 설정은 없습니다.",
    s3: "S3에서 설정 객체 하나를 읽습니다. 읽을 주소는 아래에서 설정합니다.",
  },
  authStateNames: {
    connected: "연결됨",
    unreachable: "AWS에 연결할 수 없음",
    expired: "만료됨",
    "not-connected": "연결되지 않음",
  },
  providersIntro:
    "설정된 Provider입니다. 활성화된 Provider는 각각 스크립트에 데이터 소스를 하나씩 제공합니다. 수동 설정은 메뉴에 별도 항목으로 있습니다.",
  providersEmpty: "아직 설정된 Provider가 없습니다.",
  providersUnreadable:
    "Provider 목록을 읽을 수 없습니다. 아무것도 삭제되지 않았습니다.",
  providersNone: "설정된 Provider가 없습니다.",
  providerAdd: "Provider 추가",
  providerRemove: "제거",
  providerRemoveTitle: "Provider 제거",
  providerRemoveConfirm: (name: string) =>
    `‘${name}’ Provider를 제거할까요? 인증 정보와 가져온 데이터도 함께 제거됩니다.`,
  rowDetails: "세부 정보",
  rowEnable: "켜기",
  rowRunning: "진행 중",
  rowSignIn: "로그인",
  listStatusScope: "Provider 목록:",
  refreshAll: "모두 가져오기",
  refreshAllHelp:
    "활성화된 모든 Provider에서 가져오고 스크립트를 다시 실행합니다. 각 Provider의 결과는 해당 행에 표시됩니다.",
  refreshRunning: "가져오는 중…",
  refreshSkipped: "건너뜀: 사용 안 함.",
  refreshNone:
    "가져올 수 있는 활성화된 Provider가 없습니다. 먼저 하나를 켜세요.",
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
        `${result.failed}개는 실패했습니다. 각 실패는 해당 행에 표시됩니다.`,
      );
    if (result.skipped > 0)
      parts.push(`비활성화된 Provider ${result.skipped}개는 건너뛰었습니다.`);
    return parts.join(" ");
  },
  detailsEdit: "설정 편집",
  detailsClose: "닫기",
  discardTitle: "변경 사항 버리기",
  discardMessage:
    "이 편집에는 저장되지 않은 변경 사항이 있습니다. 변경 사항을 버리고 세부 정보로 돌아갈까요?",
  discardKeep: "계속 편집",
  discardConfirm: "변경 사항 버리기",
  providerTooLarge:
    "Provider 목록이 동기화할 수 있는 크기를 넘습니다. 이름, S3 키 또는 시작 URL을 줄이거나 Provider를 제거하세요.",
  columnName: "이름",
  columnKind: "종류",
  columnTarget: "대상",
  portal: "포털",
  columnAuth: "인증",
  columnSources: "데이터 소스",
  providerSources: "데이터 소스",
  providerSourcesHelp:
    "이 연결이 읽는 항목입니다. 사용하도록 설정한 데이터 소스마다 스크립트에 항목이 하나씩 추가되므로, 두 가지를 모두 쓰는 연결은 항목이 두 개가 됩니다.",
  providerSourcesRequired:
    "데이터 소스를 하나 이상 선택하세요. 아무것도 읽지 않는 연결은 가져올 데이터가 없습니다.",
  providerSourcesNone: "없음",
  editorAddTitle: "Provider 추가",
  detailsTitle: "Provider 세부 정보",
  detailsSettingsTitle: "설정",
  providerName: "이름",
  providerNameHelp:
    "목록에 표시되는 이름입니다. 이름을 바꿔도 Provider의 인증이나 가져온 데이터는 유지됩니다.",
  providerKind: "종류",
  providerKindHelp:
    "S3는 IAM Identity Center를 통해 인증합니다. 네이티브 로컬 서비스는 127.0.0.1의 HTTP 엔드포인트입니다.",
  projectKindHelp:
    "이 브라우저에 로그인된 AWS 프로젝트(Builder ID)를 읽습니다. 토큰은 보관하지 않습니다. 브라우저당 하나만 있을 수 있으며 이름은 항상 ‘AWS 프로젝트’입니다. 저장하면 바로 한 번 가져옵니다.",
  providerEnabled: "사용",
  providerEnabledHelp:
    "비활성화된 Provider도 정의는 유지되지만 가져오지 않으며 스크립트에도 전달되지 않습니다.",
  cancel: "취소",
  stateDisabled: "사용 안 함",
  stateSignedOut: "로그인되지 않음",
  stateNotFetched: "아직 가져오지 않음",
  uri: "S3 URI(s3://bucket/key)",
  uriHelp:
    "정확한 설정 객체입니다. s3://<버킷>/<키> 또는 https://<버킷>.s3.<리전>.amazonaws.com/<키> 형식으로 씁니다. 저장하면 버킷의 리전별 호스트에 대한 권한만 요청합니다.",
  s3Region: "버킷 리전",
  s3RegionHelp:
    "버킷이 있는 리전입니다. 처음에는 sso-session의 sso_region으로 설정됩니다. S3 위치가 https://<버킷>.s3.<리전>.amazonaws.com/<키> 형식이면 그 URL의 리전을 사용합니다.",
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
  roleName: "역할 이름",
  identityCenterSession: "sso-session",
  identityCenterSessionSummary: (startUrl: string, region: string) =>
    `${startUrl}(${region})에 연결합니다.`,
  identityCenterSessionSummaryNamed: (
    sessionName: string,
    startUrl: string,
    region: string,
  ) =>
    `수동 설정의 [sso-session ${sessionName}]입니다. ${startUrl}(${region})에 연결합니다. 수동 설정에서 바꾸세요.`,
  identityCenterSessionHelp:
    "수동 설정의 [sso-session …] 섹션에서 고릅니다. IAM Identity Center가 이미 추가된 sso-session은 표시되지 않습니다.",
  identityCenterMethod: "연결 방식",
  identityCenterMethodHelp:
    "포털 세션은 브라우저에 이미 있는 AWS 액세스 포털 세션을 빌려 쓰며, 확장 프로그램은 토큰을 보관하지 않습니다. OIDC도 브라우저의 IAM Identity Center 로그인을 빌려 씁니다. 다만 클라이언트 등록 정보와 1시간짜리 액세스 토큰만 보관하며, 리프레시 토큰은 보관하지 않습니다. 토큰이 만료되면 다음 작업 때 승인 창이 다시 열리고, 로그인이 유지되는 동안에는 저절로 닫힙니다. 포털 API가 동작하지 않으면 OIDC로 일시적으로 전환할 수 있습니다.",
  identityCenterMethodPortal: "포털 세션(기본값)",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "이 시작 URL은 awsapps.com 형식이므로 OIDC만 사용할 수 있습니다. 포털 세션을 사용하려면 수동 설정의 sso_start_url을 app.aws 형식(https://ssoins-….portal.<리전>.app.aws)으로 설정하세요. 이 URL은 ~/.aws/config의 sso_start_url 또는 IAM Identity Center 콘솔 설정에서 확인할 수 있습니다.",
  identityCenterPortalUnavailable:
    "포털 세션은 app.aws 형식의 시작 URL(https://ssoins-….portal.<리전>.app.aws)에서만 동작합니다.",
  portalAwaitingSignIn:
    "AWS 액세스 포털을 별도 창에서 열었습니다. 로그인하면 창이 저절로 닫히고 작업이 이어집니다.",
  portalSessionRemaining: "포털 세션 남은 시간",
  portalBroken:
    "AWS 액세스 포털 API가 예상과 다른 응답을 반환했습니다. AWS 쪽 변경 후 동작하지 않게 되었을 수 있습니다. OIDC 방식으로 일시적으로 전환할 수 있습니다.",
  portalSwitchToOidc: "OIDC로 일시 전환",
  portalSwitchedToOidc:
    "OIDC 방식으로 전환했습니다. ‘연결’로 로그인하세요. 포털 세션으로 되돌리려면 세부 정보 편집에서 ‘연결 방식’을 다시 선택하세요.",
  identityCenterNoSession:
    "추가할 수 있는 sso-session이 없습니다. 수동 설정에 작성한 뒤 먼저 활성화하세요.",
  fetchAssignmentLegacy: (accountId: string, roleName: string) =>
    `이전 설정에 직접 지정된 값: 계정 ${accountId}, 역할 ${roleName}. 프로필을 선택하면 대체됩니다.`,
  providersRefreshed: (updated: string) =>
    `수동 설정에 맞춰 Provider ${updated}개를 업데이트했습니다.`,
  providersOrphaned: (orphaned: string) =>
    `Provider ${orphaned}개가 수동 설정에 더 이상 없는 sso-session을 가리킵니다. 아무것도 삭제하지 않았습니다. 세션을 다시 추가하거나 Provider를 제거하세요.`,
  fetchProfile: "읽기에 사용할 프로필",
  fetchProfileHelp:
    "수동 설정의 [profile …] 이름입니다. 권한 세트가 아닌 역할은 그 프로필에 정의된 체인을 통해 접근합니다. S3를 읽을 때는 필수입니다. 이전 버전에서 계정과 역할이 설정된 Provider는 이 값이 비어 있는 동안 그 설정을 계속 사용합니다.",
  roleNameHelp:
    "IAM Identity Center 권한 세트 이름입니다. 객체를 읽을 수 있는 접근 권한이 필요합니다.",
  signedInAs: "로그인한 사용자",
  keyVariables: "S3 키에 쓸 수 있는 변수",
  keyVariablesHelp:
    "S3 주소의 키에 변수를 하나 적습니다. 예: users/{sso_user_name}/roles.ini. 가져올 때마다 이 연결의 값으로 채워집니다.",
  resolvedKey: "읽는 S3 키",
  resolvedKeyUnavailable:
    "아직 채울 수 없습니다. 연결하거나 키의 변수를 확인하세요.",
  copyAsIni: "INI로 복사",
  copyAllAsIni: "모두 INI로 복사",
  iniCopied:
    "INI로 복사했습니다. 수동 설정에 붙여넣어 활성화하세요. 거기서 연결 또는 가져오기를 누르기 전에는 아무것도 적용되지 않습니다.",
  iniCopyFailed: "클립보드에 쓸 수 없습니다.",
  iniNothingToCopy: "INI로 쓸 수 있는 내용이 없습니다.",
  iniPasteCaution:
    "이 텍스트는 이 확장 프로그램의 수동 설정용입니다. ~/.aws/config에서는 AWS Extend Switch Roles와 AWS SDK for Java 같은 일부 도구와 SDK가 [sws-…] 섹션을 프로필로 취급하거나 경고 또는 오류를 냅니다.",
  iniOmissions: {
    "not-identity-center": ({
      provider,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}: IAM Identity Center Provider만 INI로 쓸 수 있어 제외했습니다.`,
    "s3-profile-missing": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}: S3 객체를 프로필이 아니라 계정과 역할로 읽으므로 sws_s3_profile을 쓰지 않았습니다. 붙여넣기 전에 [sso-session ${session}]에 추가하세요.`,
    "method-not-default": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}: 연결 방식은 쓰지 않았습니다. [sso-session ${session}]에서 추가한 Provider는 기본 방식으로 시작합니다.`,
    "identity-center-source-off": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}: [sso-session ${session}]에서 추가한 Provider는 IAM Identity Center API도 읽습니다.`,
    "name-not-kept": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}: [sso-session ${session}](으)로 썼으므로 거기서 추가한 Provider의 이름은 ${session}이 됩니다.`,
  },
  iniS3Problem: (session: string, problem: string) =>
    `[sso-session ${session}]: ${problem} 이 문제를 고치기 전에는 해당 Provider가 S3를 읽지 않습니다.`,
  iniS3ProblemNames: {
    "key-unknown": "확장 프로그램이 모르는 sws_s3_ 키가 있습니다.",
    "url-invalid": "sws_s3_url이 S3 주소(s3://bucket/key)가 아닙니다.",
    "region-invalid": "S3 리전이 확장 프로그램이 읽을 수 있는 리전이 아닙니다.",
    "profile-missing": "sws_s3_profile이 없습니다.",
    "profile-unresolved":
      "sws_s3_profile이 권한 세트에 닿는 프로필을 가리키지 않습니다.",
  },
  iniS3KeyVariableInvalid: (token: string) =>
    `sws_s3_url의 ${token}은(는) 사용할 수 있는 변수({sso_user_name}, {sso_email}, {sso_attr:<키>})가 아닙니다.`,
  iniS3Declared: (session: string) =>
    `수동 설정의 [sso-session ${session}]에서 지정했습니다. 변경은 거기서 하세요.`,
  pendingState: "연결 대기 중",
  pendingFromManual: (session: string) =>
    `수동 설정의 [sso-session ${session}]에서 가져왔습니다.`,
  pendingHelp:
    "연결하면 IAM Identity Center와 S3 버킷에 대한 접근 권한을 요청한 뒤 로그인합니다. 허용하기 전에는 아무것도 저장하거나 가져오지 않습니다.",
  settingsImportTitle: "수동 설정의 태그 규칙과 설정",
  settingsImportIntro:
    "수동 설정에 현재와 다른 태그 규칙 또는 설정이 있습니다. 가져오기 전에는 아무것도 바뀌지 않습니다.",
  settingsImportChange: (label: string, before: string, after: string) =>
    `${label}: ${before} → ${after}`,
  settingsImportNone: "설정 안 됨",
  settingsImportAction: "가져오기",
  settingsImportProblem: (where: string) =>
    `${where}은(는) 가져오지 않습니다. 확장 프로그램이 이 이름이나 값을 모릅니다.`,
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
      "접근이 거부되었습니다. 역할이 객체를 읽을 수 있는지(s3:GetObject) 확인하세요. s3:ListBucket이 없으면 객체가 없을 때도 S3는 이렇게 응답합니다",
    CONTENT_TYPE_REJECTED:
      "Content-Type이 텍스트로 읽는 형식(예: text/plain)이 아닙니다",
    CONTENT_LENGTH_REJECTED:
      "본문이 너무 크거나, 압축되어 있거나, 선언된 길이와 다릅니다",
    UTF8_REJECTED: "본문이 UTF-8 텍스트가 아닙니다",
  },
  lastFetchLastSuccess: (when: string) => `${when}에 마지막으로 성공했습니다.`,
  lastFetchLocal: "이 브라우저에만 기록되며 동기화되지 않습니다.",
  loopback: "로컬 서비스 URL",
  loopbackHelp: "예: http://127.0.0.1:8765/config",
  optionsTitle: "Session Workspace 설정",
  optionsIntro:
    "설정 Provider, 수동 설정 및 진단 로그를 여기서 관리합니다. 팝업에는 연결 상태와 작업만 표시됩니다.",
  sectionProvider: "Provider",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "수동 설정",
  manualFieldLabel: "INI",
  sectionScript: "스크립트",
  sectionAssistant: "AI로 설정하기",
  sectionEffective: "실제 적용되는 설정",
  sectionTags: "태그",
  tagsIntro:
    "태그 설정입니다. 규칙은 위에서 아래로 읽습니다. 프로필의 태그와 일치하는 규칙 중 위쪽 규칙이 color와 정렬 가중치를 정합니다. 프로필 자체의 color와 sws_priority가 모든 규칙보다 우선합니다.",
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
    "실제 적용되는 설정의 프로필이 가진 태그와 각 태그를 가진 프로필 수입니다. 규칙이 없는 태그에도 규칙을 추가할 수 있습니다.",
  tagsInConfigEmpty:
    "설정에 태그가 아직 없습니다. 프로필의 sws_tags에 작성하면 여기에 표시됩니다.",
  tagCount: (count: number) => `프로필 ${count}개`,
  tagHasRule: "규칙 있음",
  tagAddRuleFor: (tag: string) => `${tag} 규칙 추가`,
  optionsMenu: "설정 섹션",
  optionsProposalMark: "제안 대기 중",
  sectionAppearance: "일반",
  appearanceTitle: "화면",
  appearanceIntro: "이 설정 페이지와 팝업의 모양입니다.",
  sectionSession: "세션",
  sessionIntro: "역할을 전환할 때 세션을 만드는 방법과 유지하는 방법입니다.",
  sectionConsole: "AWS Console",
  stateReportTitle: "이 확장 프로그램의 상태 공유",
  stateReportIntro:
    "오류를 보고할 때 이 내용을 붙여 넣으세요. 프로필 이름, 계정 번호, 역할 이름이 그대로 포함됩니다. 자격 증명과 토큰은 포함되지 않습니다.",
  stateReportCopy: "복사",
  stateReportRefresh: "다시 읽기",
  stateReportSave: "파일로 저장",
  stateReportSaved: (name: string) =>
    `다운로드 폴더에 ${name} 파일로 저장했습니다.`,
  stateReportSavedNameCopied: (name: string) =>
    `다운로드 폴더에 ${name} 파일로 저장했습니다. 파일 이름을 클립보드에 복사했습니다.`,
  stateReportCopied: "복사했습니다.",
  stateReportCopyFailed:
    "클립보드에 쓸 수 없습니다. 아래 상자에서 직접 복사하세요.",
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
    "전환한 역할의 세션을 자동으로 이어 가고 만료되기 전에 갱신합니다. 이 기능을 끄면 갱신과 세션 이어 가기는 직접 요청할 때만 실행됩니다.",
  detailsSummary: "세부 정보",
  consoleEnhancementsLabel: "AWS Console에 적용되는 변경 사항",
  consoleEnhancementsHelp:
    "이 확장 프로그램이 AWS Console의 페이지에서 바꾸는 내용입니다. 각 항목은 개별적으로 끌 수 있습니다.",
  consoleEnhancementNames: {
    headerTint: "프로필의 색상으로 헤더 색조 조정",
    quietSignOut: "읽고 있는 탭을 유지한 채 로그아웃",
    renewalNotice: "백그라운드에서 세션이 갱신되었을 때 알림",
    japaneseMenuFit:
      "일본어에서 계정 메뉴가 내용에 맞게 늘어나도록 함(AWS 문제 우회)",
    tabGrouping: "Console 탭을 Chrome 탭 그룹으로 묶기",
    sessionChooserNames: "AWS 세션 선택 화면에 프로필 이름 표시",
    signedOutDialogGuard:
      "만료된 세션 대화 상자를 닫아도 탭이 다른 세션으로 옮겨가지 않도록 함",
    resumePrompt: "만료된 페이지에 재개 버튼 표시",
  },
  consoleEnhancementHelp: {
    headerTint: "프로필에 색상이 있으면 Console 헤더를 그 색상으로 물들입니다.",
    quietSignOut:
      "AWS는 모든 로그아웃을 세션 선택 화면에서 처리합니다. 이 기능을 켜면 백그라운드 탭에서 처리되고, 읽고 있던 페이지는 그대로 남습니다.",
    renewalNotice:
      "갱신 자체는 눈에 보이지 않습니다. 페이지에서 바뀌는 것은 없고 탭은 이미 새 세션에 있습니다.",
    japaneseMenuFit:
      "Console을 일본어로 보면 AWS의 계정 메뉴가 자신의 너비를 넘어가서, 가장자리 버튼은 스크롤하지 않으면 누를 수 없습니다. 이 기능을 켜면 해당 요소가 내용의 너비만큼 늘어납니다.",
    tabGrouping:
      "여러 세션이 열려 있으면 탭 표시줄만으로는 각 탭이 어느 계정인지 알 수 없습니다. 이 기능은 탭을 계정별로 묶고, 이름은 `aws_account_name`으로, 없으면 AWS의 계정 별칭으로 정합니다. 둘 다 없는 계정은 묶이지 않습니다. 기본값은 꺼짐입니다.",
    sessionChooserNames:
      "AWS의 선택 화면은 세션을 계정 번호(4자리씩 묶음)와 역할별로 나열합니다. 세션은 프로필 이름으로 구분하므로, 각 카드 위쪽에 프로필 이름을 추가합니다. AWS가 표시한 내용은 바꾸지 않습니다.",
    signedOutDialogGuard:
      "세션이 만료되면 AWS가 대화 상자를 띄웁니다. 이 대화 상자를 바깥을 클릭하거나 Escape를 눌러 닫으면 확인 없이 탭이 다른 활성 세션으로 옮겨갑니다. 이 기능을 켜면 그런 닫기 동작은 아무 일도 하지 않습니다. 대화 상자의 로그인 버튼은 대신 페이지를 다시 불러오므로, 세션 선택은 AWS의 세션 선택 화면이 결정합니다.",
    resumePrompt:
      "세션이 만료된 페이지에 재개 버튼을 표시합니다. 이 기능을 끄더라도 만료 사실은 기록되므로 확장 프로그램의 팝업에서 세션을 재개할 수 있습니다.",
  },
  consoleEnhancementDetail: {
    renewalNotice:
      "보이지 않기 때문에 알려 줄 가치가 있습니다. 아무 말도 없으면 AWS Console은 만료되지 않는다고 오해하게 되고, 이 확장 프로그램이 없는 브라우저에서 처음 알게 됩니다.",
    japaneseMenuFit:
      "AWS 자체의 마크업을 고치는 기능이므로 기본값은 꺼짐입니다. 이 목록의 다른 항목은 모두 이 확장 프로그램이 페이지에 추가한 것만 건드립니다. 넘침은 확장 프로그램이 설치되지 않은 상태에서 측정했습니다. 이 기능은 크기를 정하지 않고 제한만 풀기 때문에, AWS가 레이아웃을 고치는 날에는 충돌하지 않고 의미가 없어집니다.",
    tabGrouping:
      "이 기능이 건드리는 대상은 페이지가 아니라 브라우저이므로 기본값은 꺼짐입니다. 탭 표시줄은 사용자가 직접 정리하고 열린 다른 모든 탭과 공유하는 공간이어서, 요청하지 않은 사람의 탭 배열을 바꾸는 것은 이 확장 프로그램의 다른 어떤 기능보다 큰 간섭입니다. 이름은 항상 계정 단위로 정해지며, 이것이 열린 계정 수를 넘는 그룹이 생기지 않게 하는 이유입니다. 같은 계정의 두 프로필이 이름에 대해 다른 값을 가지면 어느 쪽도 선택하지 않으며 그 계정은 묶이지 않습니다. 사용자가 만든 그룹 안의 탭은 그대로 둡니다. 이 기능이 이름을 붙인 그룹의 탭은 세션이 다른 계정으로 옮겨갈 때 다시 분류합니다. 반쯤만 분류된 채로 두면 탭 표시줄이 그 탭에 대해 사실과 다른 내용을 보여 주기 때문입니다. 다른 창으로 끌어 놓은 탭은 이동 중에 Chrome이 그룹에서 빼 버리므로 다시 넣습니다.",
  } as Record<string, string | undefined>,
  sameAccountSwitchingLabel: "열린 세션 중 같은 계정의 세션에서 전환",
  sameAccountSwitchingHelp:
    "source_profile이 열려 있지 않고 대상과 같은 계정에 열린 세션이 정확히 하나 있으면, 전환 요청은 그 세션에서 보냅니다. 그래서 한 계정 안에서 ReadOnly에서 Admin으로 전환하는 것이 설명대로 동작합니다.",
  sameAccountSwitchingDetail:
    "~/.aws/config는 role_arn이 source_profile을 통해 도달한다고 정하고, 기본적으로 전환 요청은 그 세션에서 보냅니다. 이는 아무 권한도 주지 않습니다. 요청은 Console 자체의 역할 전환 페이지가 보내는 것과 같고, 같은 신뢰 정책이 허용 여부를 결정합니다. 바뀌는 것은 사용자의 세션 중 어느 것이 요청을 보내느냐뿐입니다.",
  sameAccountEntryLegend: "이미 화면에 있는 계정의 역할을 고르는 경우",
  sameAccountEntryHelp:
    "지금 보고 있는 탭과 같은 계정의 역할을 고르면 어떻게 할지 정합니다. 다른 계정을 고르면 항상 이전처럼 세션을 추가합니다.",
  sameAccountEntryNames: {
    ask: "매번 묻기",
    add: "세션 추가(이전과 같이)",
    replace: "세션 교체",
  },
  sameAccountEntryHelps: {
    ask: "추가와 교체 중 선택을 그 순간에 합니다. 기본값입니다.",
    add: "prism이 기본으로 하는 동작입니다. 역할마다 고유 슬롯이 생기므로 호스트 이름이 바뀌고 세션이 하나 더 늘어납니다.",
    replace:
      "보고 있는 세션을 닫고 전환하며, 열려 있던 페이지를 새 세션의 호스트로 옮깁니다. 경로는 유지되고 세션 수는 늘지 않습니다.",
  },
  sameAccountEntryDetail: {
    ask: "교체하면 세션이 닫히는데, 이는 예고 없이 일어나면 안 됩니다. 끄면 아무도 이 기능을 찾지 못하게 됩니다.",
    replace:
      "전환은 여전히 기본 세션에서 이루어지므로 어떤 역할도 다른 역할을 신뢰할 필요가 없습니다. 계정이 수백 개인 환경에서도 이 방식을 관리할 수 있게 해 주는 이유입니다.",
  } as Record<string, string | undefined>,
  spanMinutes: (minutes: number) => `${minutes}분`,
  spanHoursMinutes: (hours: number, minutes: number) =>
    `${hours}시간 ${minutes}분`,
  spanDays: (days: number) => `${days}일`,
  signedInNameEmail: (name: string, email: string) => `${name} (${email})`,
};
