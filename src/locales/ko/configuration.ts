import type { ConfigurationCopy } from "../en/configuration";

export const configurationCopyKo: ConfigurationCopy = {
  renewBeforeMinutesLabel: "만료 몇 분 전에 갱신할지",
  renewBeforeMinutesHelp:
    "세션의 길이는 AWS가 정합니다. 여기서는 세션이 끝나기 얼마 전에 갱신할지를 정합니다.",
  renewalNoticeSecondsLabel: "표시할 시간(초)",
  renewalNoticeSecondsHelp: "0으로 두면 닫을 때까지 표시됩니다.",
  autoRefreshLabel: "자동 Fetch 간격",
  autoRefreshHelp:
    "모든 Provider에 대해 구성이 얼마나 오래되어도 되는지 정합니다.",
  autoRefreshDetail:
    "실제 Fetch는 확장 프로그램을 사용하려 할 때 실행됩니다. AWS Console 탭을 열 때, 팝업을 열 때, 설정 페이지를 열 때이며, 기한이 지난 Provider에 대해서만 실행합니다. 아무도 사용하지 않는 동안에는 Fetch하지 않습니다.",
  autoRefreshNames: {
    "0": "끄기",
    "15": "15분",
    "60": "1시간",
    "360": "6시간",
    "1440": "24시간",
  },
  effectiveIntro:
    "활성화된 Provider와 수동 구성을 스크립트에 통과시킨 결과, 실제로 사용 중인 Profile입니다. 여기에 나오지 않는 Profile은 어디에서도 사용되지 않습니다.",
  effectiveRefresh: "새로 고침",
  effectiveEmpty:
    "아직 활성화된 구성이 없습니다. Provider에서 Fetch하거나 수동 구성을 활성화하세요.",
  effectiveRevision: (revision: string) => `구성 리비전 ${revision}`,
  effectiveSummary: (usable: string, total: string) =>
    `전환 가능한 Profile ${usable}개 / 전체 ${total}개`,
  effectiveNotSwitchable:
    "전환 가능한 Profile이 하나도 없습니다. 이 구성으로는 어떤 역할로도 전환할 수 없습니다.",
  effectiveFilter: "Profile 필터링",
  effectiveColumnsSummary: "표시할 열",
  effectiveFilterHelp:
    "Profile 이름, 계정, 역할 이름, Provider 이름, 태그로 필터링합니다. 공백으로 단어를 구분하면 모두 포함하는 항목만 남습니다.",
  effectiveFilterEmpty: "조건에 맞는 Profile이 없습니다.",
  effectiveNoProfiles:
    "스크립트를 거친 결과 Profile이 하나도 남지 않았습니다. 가져온 내용이나 스크립트의 필터링 조건을 확인하세요.",
  columnProfile: "Profile",
  columnDisplay: "표시 이름",
  columnAccountRole: "계정 / 역할",
  columnAccountName: "계정 이름",
  columnColor: "color",
  columnTags: "태그",
  columnOrigin: "출처",
  columnRenew: "자동 갱신",
  columnUses: "사용 횟수",
  columnUsesHelp: "이 기기에서 팝업으로 전환한 횟수",
  columnUsable: "사용 가능 여부",
  effectiveOriginManual: "수동 구성",
  effectiveOriginDerived: "스크립트가 생성",
  effectiveOriginMultiple: (names: string) => `여러 Provider: ${names}`,
  effectiveOriginUnknown: (id: string) => `알 수 없는 Provider (${id})`,
  effectiveRenewOn: "켜짐",
  effectiveRenewOff: "꺼짐",
  effectiveUsable: "사용 가능",
  effectiveUnusable: "사용 불가",
  effectiveBase: "기준 Profile(전환 대상이 아님)",
  effectiveSortBy: (column: string) => `${column} 기준으로 정렬`,
  effectiveResizeColumn: (column: string) => `${column} 열의 너비`,
  effectiveResetWidths: "열 너비를 자동으로 되돌리기",
  effectiveShowAll: (shown: string, total: string) =>
    `${shown}개 표시 중. 전체 ${total}개 모두 보기`,
  effectiveNoColor: "color 지정 없음",
  effectiveColorOwn: "Profile 자체",
  effectiveFromTag: (tag: string) => `태그 ${tag}에서`,
  effectivePriority: (value: string, tag: string | null) =>
    tag === null
      ? `sws_priority: ${value}`
      : `sws_priority: ${value} (태그 ${tag}에서)`,
  effectiveNoAccountName: "계정 이름 없음",
  effectiveNoDisplayName: "표시 이름 없음",
  effectiveSourceProfile: (name: string) => `source_profile: ${name}`,
  effectiveDiagnosticsTitle: "Profile과 연결되지 않은 진단",
  effectiveFailed: "실제로 사용되는 구성을 읽을 수 없습니다.",
  scriptSavedWithProvider:
    "가져온 내용과 직접 입력한 수동 구성을 전환용 Profile로 바꾸고, 팝업의 조작과 목록 표시 방식도 정하는 JavaScript입니다. 변환은 pipeline이 맡으며, 모든 가져온 내용이 pipeline을 거치므로 색 지정, 필터링, 표시 이름은 모두 여기에서 정합니다. 팝업의 조작과 목록은 controls와 visibleProfiles 설정으로 정하며(둘 다 생략할 수 있습니다), Provider마다 따로 두지 않고 모든 Provider가 함께 사용합니다. 기본 스크립트가 처음부터 설치되어 있습니다.",
  manualHelp:
    "INI를 붙여 넣고 활성화합니다. AESR 형식의 INI는 그대로 붙여 넣을 수 있습니다. 이것은 Provider 중 하나가 아니라, Provider와 별도로 언제든 사용할 수 있는 설정입니다. 활성화된 Provider가 있더라도 여기에 붙여 넣은 설정은 Provider의 내용과 함께 스크립트를 거쳐 유효 구성에 포함됩니다.",
  manualPlaceholder:
    "[profile example]\nrole_arn = arn:aws:iam::123456789012:role/ReadOnly",
  manualActivate: "구성 활성화",
  manualDiagnosticLine: (line: string) => `${line}행:`,
  manualValidating: "구성을 검증하는 중…",
  manualActivated: "구성을 활성화했습니다.",
  manualRejected: "구성이 거부되었습니다.",
  manualNoUsableProfile:
    "활성화할 Profile이 없습니다. [sso-session]만으로는 활성화할 수 없으므로, 이를 사용하는 [profile …] 섹션을 하나 작성하세요.",
  manualFailed: "구성 활성화에 실패했습니다.",
  fieldInvalid: (label: string) => `${label} 값이 올바르지 않습니다.`,
  originsRevoked:
    "로그인은 되어 있지만 이 연결이 AWS에 접근하도록 허용되어 있지 않습니다. Connect를 눌러 다시 허용하세요.",
  notConnectedYet:
    "아직 연결하지 않았습니다. Connect를 누르면 AWS 접근 허용과 로그인을 요청합니다.",
  diagnosticsTitle: "진단",
  diagnosticsClear: "진단 기록 지우기",
  diagnosticsRefresh: "진단 새로 고침",
  diagnosticsEmpty: "진단 이벤트가 없습니다.",
  rejectionTitle: "거부된 구성의 상세",
  rejectionEmpty: "거부된 구성이 없습니다.",
  severityLabel: (severity: string) =>
    ({ error: "오류", warning: "경고", info: "정보" })[
      severity.toLowerCase()
    ] ?? "진단",
  sectionStorage: "구성 동기화",
  storageIntro:
    "구성을 이 브라우저에만 저장할지, Chrome sync로 다른 기기에도 이어 쓸지 선택합니다. 이 선택은 브라우저 프로필마다 정해지며 동기화되지 않습니다.",
  storageSynced:
    "동기화되는 항목: Provider 정의, 표시 설정, 수동 구성(INI), 스크립트.",
  storageNotSynced:
    "동기화되지 않는 항목: 인증 실행 상태(액세스 토큰, OIDC 클라이언트 시크릿, AWS 임시 자격 증명), 진단 기록, 세션 목록, 진행 중인 전환, 자동 갱신 상태, 승인 창의 위치, 이 페이지에서 마지막으로 연 설정 항목, S3에서 가져온 구성(Provider 정의로부터 다시 가져올 수 있습니다).",
  storageMode: "저장 위치",
  storageModeNames: {
    local: "이 브라우저만",
    sync: "Chrome sync",
  },
  storageModeHelp:
    "Chrome sync를 사용하면 같은 Chrome 프로필에 로그인한 다른 기기에도 위의 설정이 함께 적용됩니다.",
  storageApply: "저장 위치 변경",
  storageSwitchedToSync:
    "Chrome sync로 전환했습니다. 현재 구성을 동기화에 업로드했습니다.",
  storageSwitchedToLocal:
    "이 브라우저만 사용하도록 전환했습니다. 동기화된 값을 이 브라우저로 복사했으며, 이후로는 동기화에 기록하지 않습니다. 다른 기기가 계속 사용할 수 있도록 동기화 쪽 데이터는 그대로 두었습니다.",
  storageSwitchFailed: "저장 위치 변경에 실패했습니다.",
  storageBudgetTitle: "동기화 사용량",
  storageBudgetItem: "항목",
  storageBudgetSize: "압축 후 크기",
  storageBudgetState: "상태",
  storageBudgetTotal: (used: string, budget: string, quota: string) =>
    `합계 ${used} / ${budget} 사용 (Chrome sync 한도 ${quota})`,
  storageItemNames: {
    "configuration.manualIni": "수동 구성 (INI)",
    "configuration.script": "스크립트",
    "configuration.provider.settings": "Provider 정의",
    "settings.ui": "표시 설정",
  },
  storageStateNames: {
    synced: "동기화됨",
    "local-mode": "이 브라우저만",
    pending: "아직 동기화에 기록되지 않음 (용량 문제가 아닙니다)",
    "too-large": "너무 커서 동기화하지 않음, 로컬에 보관",
    "quota-exceeded": "동기화 공간이 부족해 로컬에 보관",
    absent: "설정되지 않음",
  },
  storageQuotaRefused: (used: string, budget: string, filled: string) =>
    `동기화 영역에 빈 공간이 없어 로컬에 보관했습니다 (합계 ${used} / ${budget}). 사용 중인 항목: ${filled}`,
  storageQuotaNothingStored:
    "이 확장 프로그램의 동기화 항목은 없음 (다른 항목이 동기화 영역을 사용 중)",
  storageQuotaConsumer: (name: string, size: string) => `${name} ${size}`,
  storageHeldLocally: (detail: string) =>
    `동기화하지 못한 항목이 있어 이 브라우저에만 저장되어 있습니다: ${detail}`,
  storageRemoteChanged:
    "다른 기기에서 구성이 변경되어 이 페이지를 최신 내용으로 새로 고쳤습니다.",
  storageLocalTitle: "이 기기에만 보관되는 항목",
  storageLocalSource: "가져온 Source 데이터",
  storageLocalCache: "스크립트 실행 후의 구성(캐시)",
  storageLastRun: (when: string) => `스크립트 마지막 실행: ${when}`,
  storageNeverRun: "스크립트가 아직 실행되지 않았습니다.",
  storageCacheStale: (code: string, when: string) =>
    `${when}부터 스크립트가 계속 실패하고 있습니다 (${code}). 사용 중인 구성은 마지막으로 성공했을 때의 것입니다.`,
  scriptSize: (used: string, limit: string, percent: number) =>
    `${used} / ${limit} (${percent}%)`,
  scriptSave: "저장",
  scriptUnsaved:
    "저장하지 않은 변경 사항이 있습니다. 저장하기 전까지는 적용되지 않습니다.",
  scriptSaveNeedsTrial:
    "‘저장하지 않고 실행해 보기’를 먼저 실행하세요. 실제 Source에서 동작이 확인되어야 스크립트가 설치됩니다.",
  scriptRestoreDefault: "기본 스크립트로 되돌리기",
  scriptRestoreDefaultHelp:
    "편집 내용을 버리고 확장 프로그램에 포함된 기본 스크립트로 되돌립니다.",
  scriptRestoreConfirm:
    "편집 중인 스크립트를 버리고 기본 스크립트로 되돌릴까요?",
  scriptIsDefault: "아직 기본 스크립트 그대로입니다.",
  scriptTypesTitle: "타입 참조",
  scriptTypesHelp:
    "스크립트가 받는 Source와 반환하는 Profile의 형식입니다. 확장 프로그램이 포함하는 파일 그대로이므로, 이 파일을 스크립트 옆에 복사해 두면 편집기에서도 같은 타입을 사용할 수 있습니다.",
  scriptTypesFile: (path: string) => `포함 위치: ${path}`,
  assistantEntry: "AI로 작성",
  assistantTarget: (name: string) => `요청 대상: ${name}`,
  aiMessageHelp:
    "‘AI 에이전트에게 맡기기’를 누르면 에이전트가 붙여 넣을 요청문이 하나 복사되고, 이 페이지가 에이전트의 질문에 답합니다. 에이전트는 현재 설정을 읽고, 구체적인 예시를 들어 원하는 것을 묻습니다. 그 질문에 답해 주세요. 에이전트가 할 수 있는 일은 수동 구성과 스크립트 제안의 검사와 미리 보기, 제안 표시, Provider 다시 가져오기입니다. ‘AI의 채택 허용’이 켜져 있을 때에만 자신의 제안을 채택할 수 있으며, 그 밖의 경우 제안은 직접 채택하기 전까지 저장되거나 활성화되지 않습니다. ‘메시지 복사’는 타입, 현재 스크립트, 입력의 형태를 덧붙인 메시지를 만들어 Claude Code나 claude.ai 같은 AI에 붙여 넣을 수 있게 합니다.",
  aiMessageIncludeValues: "입력의 실제 값 포함",
  aiMessageValuesOff:
    "포함되는 것은 Source의 종류와 개수, 수동 구성과 실제 사용 중인 구성의 형태와 개수뿐입니다. 키 이름은 잘 알려진 키(AWS 구성 키와 이 확장 프로그램의 키)만 포함하며, 그 밖의 키는 이름을 빼고 개수만 셉니다. Profile 이름과 값, 미리 보기 실패의 상세, 진단 메시지의 본문은 포함되지 않습니다. 에이전트가 받는 미리 보기 결과와 컨텍스트도 같은 기준을 따릅니다. 현재 스크립트는 작성한 그대로 포함됩니다. 복사한 메시지와 에이전트가 받는 내용은 붙여 넣은 외부 서비스로 전달됩니다.",
  aiMessageValuesOn:
    "계정 ID, 역할 이름, start URL, Profile 이름 같은 실제 값과 수동 구성의 본문이 메시지에 포함되고, 에이전트에 돌려주는 결과에도 들어갑니다. 복사한 메시지와 그 결과는 붙여 넣은 외부 서비스로 전달됩니다.",
  aiMessageCopy: "메시지 복사",
  aiMessageCopied: "메시지를 복사했습니다.",
  aiMessageCopyFailed: "메시지를 복사하지 못했습니다.",
  aiAgentButton: "AI 에이전트에게 맡기기",
  aiAgentStop: "중지",
  aiAgentWaiting:
    "대기 중: 요청문을 복사했습니다. AI 에이전트에 붙여 넣으세요. (AI가 브리지(serve)를 시작하기 전까지 콘솔에 연결 실패가 표시되는 것은 정상입니다.)",
  aiAgentConnected: (kind: string) => `연결됨. 마지막 요청: ${kind}`,
  aiAgentIdle:
    "브리지(serve)와의 연결이 끊겼습니다. AI에게 serve가 실행 중인지 확인하고, 멈췄다면 다시 시작해 달라고 요청하세요.",
  aiAgentKinds: {
    context: "설정과 입력 형태 읽기",
    inspect: "입력 검사",
    preview: "미리 보기 실행",
    refresh: "Provider 다시 가져오기",
    apply: "채택",
  },
  aiAgentStopped: "중지되었습니다.",
  aiAgentExpired: (minutes: number) =>
    `활동 없이 ${minutes}분이 지나 종료되었습니다. 계속하려면 ‘수신 재개’를 누르세요.`,
  aiAgentReplaced: "새 요청으로 바뀌었습니다.",
  aiAgentResume: "수신 재개",
  aiAgentResumed: "다시 수신 대기 중입니다.",
  aiAgentReloaded:
    "이 페이지를 다시 불러왔기 때문에 지금은 수신 대기 중이 아닙니다. ‘수신 재개’를 누르면 같은 요청을 이어서 진행합니다. 요청문을 다시 붙여 넣을 필요는 없습니다.",
  aiAgentRefused:
    "이 포트에서 응답한 프로그램이 이 페이지를 거부했거나, 이 요청의 브리지임을 확인할 수 없었습니다. 오래된 요청의 브리지이거나 다른 프로그램일 수 있습니다. AI에게 새 요청문을 전달하거나, AI가 쓰는 요청문이 최신인지 확인하세요.",
  aiAgentCopyFailed: "요청문을 복사하지 못해서 에이전트가 대기하지 않습니다.",
  aiAgentPendingTitle: "AI의 제안 (아직 채택하지 않음)",
  aiAgentPendingNote:
    "채택하면 수동 구성을 활성화하고, 설정과 Provider를 저장하며, 스크립트를 저장합니다. 직접 저장할 때와 같은 검사를 거칩니다. Provider를 채택할 때는 Source에 접근하기 위한 허용을 요청할 수 있습니다. 모두 채택하면 수동 구성, 설정, Provider, 스크립트 순서로 처리합니다.",
  aiProposalItems: {
    manualIni: "수동 구성",
    settings: "설정",
    providers: "Provider",
    script: "스크립트",
  },
  aiProposalDiff: (item: string) =>
    `${item}: 현재 편집기와의 차이 (추가는 +, 삭제는 -)`,
  aiPlanDiff: (item: string) =>
    `${item}: 현재 값과의 차이 (추가는 +, 변경은 ~, 삭제는 -)`,
  aiSettingsNone: "변경되는 설정이 없습니다.",
  aiProvidersNone: "추가, 삭제 또는 변경되는 Provider가 없습니다.",
  aiProvidersEffect:
    "채택 후 Provider를 다시 가져오기 전까지는 실제 사용 중인 구성이 바뀌지 않습니다. 채택은 가져오기를 실행하지 않습니다.",
  aiPlanFailed: (code: string) => `검사를 통과하지 못했습니다: ${code}`,
  aiPlanUnavailable: "현재 값과의 차이를 계산할 수 없었습니다.",
  aiProposalSame: "현재 편집기와 같은 내용입니다.",
  aiEffectiveTitle: "실제 사용 중인 구성의 변화",
  aiEffectiveCounts: (
    before: { profileCount: number; usableCount: number },
    after: { profileCount: number; usableCount: number },
  ) =>
    `Profile ${before.profileCount} → ${after.profileCount}개 (사용 가능 ${before.usableCount} → ${after.usableCount}개)`,
  aiEffectiveNone: "추가, 삭제 또는 변경된 Profile이 없습니다.",
  aiEffectiveUnavailable: "변화를 계산할 수 없었습니다.",
  aiAdoptItem: {
    manualIni: "수동 구성 채택",
    settings: "설정 채택",
    providers: "Provider 채택",
    script: "스크립트 채택",
  },
  aiAdoptAll: "모두 채택",
  aiAdopting: "채택하는 중…",
  aiAdopted: (item: string) => `${item}: 채택했습니다.`,
  aiAdoptFailed: (item: string, reason: string) =>
    `${item}: 채택하지 못했습니다. ${reason}`,
  aiAdoptSkipped: (item: string) =>
    `${item}: 수동 구성을 채택하지 못해 채택하지 않았습니다.`,
  aiAgentDiscard: "버리기",
  aiSignInRequest: (name: string) =>
    `AI가 다시 가져오기 위해 ‘${name}’에 로그인하기를 기다리고 있습니다.`,
  aiSignInButton: "로그인",
  aiDelegateLabel: "AI의 채택 허용",
  aiDelegateNote:
    "이 옵션이 켜져 있는 동안 AI는 제 확인 없이 제안을 채택할 수 있습니다. 제가 허용하지 않은 권한이 필요한 Provider는 채택하지 않고 보류합니다. Provider의 추가와 삭제, 읽어 오는 곳의 변경(종류, Source, S3 위치, IAM Identity Center 인스턴스 또는 엔드포인트)은 AI가 채택하지 않으며, 제가 직접 채택할 때까지 보류합니다. 연결이 끝나거나 끊기면 꺼지며, 저장되지 않습니다.",
  aiAgentActed: (message: string) => `AI가 실행했습니다: ${message}`,
  aiAdoptHeld: (item: string) =>
    `${item}: 아직 허용하지 않은 접근 권한이 필요해 채택하지 않고 보류했습니다. ‘Provider 채택’을 눌러 계속하세요.`,
  aiAdoptNeedsConfirmation: (item: string) =>
    `${item}: Provider의 추가, 삭제 또는 읽어 오는 곳의 변경은 직접 채택해야 하므로 보류했습니다. ‘Provider 채택’을 눌러 계속하세요.`,
  aiAgentRefreshed: (succeeded: number, total: number) =>
    `AI가 Provider를 다시 가져왔습니다 (전체 ${total}개 중 ${succeeded}개 성공).`,
  previewRun: "저장하지 않고 실행해 보기",
  previewResultsTitle: "시험 실행 결과",
  previewNoProfiles:
    "이 실행으로 생성된 Profile이 없습니다. 스크립트의 필터링 조건이나 Source에 실제로 들어 있는 내용을 확인하세요.",
  previewRunning: "미리 보기를 실행하는 중…",
  previewNotSaved:
    "미리 보기입니다. 스크립트는 설치하지 않았고, 현재 활성 구성, 캐시, 가져오기 상태는 모두 그대로 두었습니다.",
  previewSucceeded: "미리 보기를 실행했습니다. 아무것도 저장하지 않았습니다.",
  previewFailed: "미리 보기에 실패했습니다. 아무것도 저장하지 않았습니다.",
  previewReason: (code: string, reason: string) => `${code} — ${reason}`,
  previewDetail: (detail: string) => `샌드박스 보고: ${detail}`,
  previewNoDetail: "샌드박스가 코드 외에 보고한 내용이 없습니다.",
  previewSources: (names: string) => `사용한 Source: ${names}`,
  scriptFailureNames: {
    EXPLICIT_ACTION_REQUIRED: "명시적인 사용자 조작이 필요합니다.",
    SCRIPT_SYNTAX_INVALID:
      "스크립트를 함수로 컴파일할 수 없습니다 (구문 오류).",
    SCRIPT_IMPORT_UNSUPPORTED:
      "import, eval, Function은 스크립트에서 사용할 수 없습니다.",
    SCRIPT_INPUT_OVERSIZED: "입력이 크기 제한을 초과합니다.",
    SCRIPT_OUTPUT_INVALID: "반환된 결과의 형식이 올바르지 않습니다.",
    SCRIPT_OUTPUT_OVERSIZED: "반환된 결과가 너무 큽니다.",
    SCRIPT_NONDETERMINISTIC:
      "같은 입력에서 결과가 두 가지로 달라졌습니다. 스크립트는 항상 같은 결과를 내야 합니다.",
    SCRIPT_TIMEOUT:
      "실행 시간 상한인 2초를 넘어 중단되었습니다. 무한 루프나 무거운 작업이 없는지 확인하세요.",
    SCRIPT_SANDBOX_UNAVAILABLE:
      "샌드박스를 준비할 수 없어 실행이 시작되지 않았습니다.",
    SCRIPT_HOST_UNAVAILABLE:
      "스크립트를 실행할 페이지를 준비할 수 없어 실행이 시작되지 않았습니다.",
    SCRIPT_MESSAGE_INVALID: "샌드박스와의 통신이 올바르지 않았습니다.",
    SCRIPT_CONTRACT_MISMATCH:
      "첫 번째 인수는 Source의 배열입니다. sources[i].text를 읽으세요.",
    SCRIPT_SAMPLE_FAILED: "샘플 입력으로 실행하는 데 실패했습니다.",
    SCRIPT_RESULT_INVALID:
      "스크립트에서 예외가 발생했거나, 결과를 구성으로 읽을 수 없습니다.",
    CONFIGURATION_CHANGED: "실행 중에 활성 구성이 변경되었습니다.",
    CONFIRMATION_REQUIRED: "확인이 필요합니다.",
    SCRIPT_SOURCE_MISSING:
      "이 기기에는 아직 가져온 데이터가 없습니다. 먼저 Provider에서 Fetch하세요.",
  } as Record<string, string>,
  save: "Provider 저장",
  connect: "Connect",
  reconnect: "다시 연결",
  fetch: "Fetch",
  disconnect: "Disconnect",
  retryStatus: "다시 시도",
  script: "스크립트",
  preview: "샘플 미리 보기",
  confirm: "확인 후 저장",
  loading: "처리 중…",
  success: "완료했습니다.",
  empty: "변경 사항이 없습니다.",
  cancelled: "취소했습니다.",
  failure: "작업에 실패했습니다.",
  portalFailures: {
    PORTAL_SIGN_IN_TIMEOUT:
      "AWS access portal 로그인을 확인할 수 없었습니다. 로그인한 뒤 다시 누르세요.",
    PORTAL_WINDOW_REFUSED: "AWS access portal 창을 열 수 없었습니다.",
    PORTAL_API_BROKEN:
      "AWS access portal API가 예상과 다른 응답을 반환했습니다 (AWS 측 변경일 수 있습니다). 설정 페이지에서 임시로 OIDC 방식으로 전환할 수 있습니다.",
  },
};
