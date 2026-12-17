import type { ConfigurationCopy } from "../en/configuration";

export const configurationCopyKo: ConfigurationCopy = {
  renewBeforeMinutesLabel: "만료 전 갱신 시점(분)",
  renewBeforeMinutesHelp:
    "세션이 만료되는 시점은 AWS가 정합니다. 그보다 몇 분 전에 갱신할지 선택하세요.",
  renewalNoticeSecondsLabel: "표시할 시간(초)",
  renewalNoticeSecondsHelp: "0으로 두면 닫을 때까지 표시됩니다.",
  autoRefreshLabel: "자동 가져오기 간격",
  autoRefreshHelp:
    "다시 가져오기까지 기다리는 시간입니다. 모든 Provider에 적용됩니다.",
  autoRefreshDetail:
    "간격이 지난 Provider만, AWS Console 탭이나 팝업, 설정 페이지를 열 때 가져옵니다. 이 중 아무것도 열려 있지 않은 동안에는 가져오지 않습니다.",
  autoRefreshNames: {
    "0": "끄기",
    "15": "15분",
    "60": "1시간",
    "360": "6시간",
    "1440": "24시간",
  },
  effectiveIntro:
    "지금 사용 중인 프로필입니다. 활성화된 모든 Provider와 구성 파일을 스크립트로 처리한 결과입니다. 여기에 없는 프로필은 사용되지 않습니다.",
  effectiveRefresh: "새로 고침",
  effectiveEmpty:
    "아직 활성화된 설정이 없습니다. Provider에서 가져오거나 구성 파일을 활성화하세요.",
  effectiveRevision: (revision: string) => `설정 리비전 ${revision}`,
  effectiveSummary: (usable: string, total: string) =>
    `전환 가능한 프로필 ${usable}개 / 전체 ${total}개`,
  effectiveNotSwitchable:
    "전환할 프로필이 없어 이 설정으로는 역할을 전환할 수 없습니다.",
  effectiveFilter: "프로필 필터링",
  effectiveColumnsSummary: "표시할 열",
  effectiveFilterHelp:
    "프로필 이름, 계정, 역할, Provider, 태그로 필터링합니다. 단어를 공백으로 구분하면 모두 일치하는 프로필만 표시됩니다.",
  effectiveFilterEmpty: "조건에 맞는 프로필이 없습니다.",
  effectiveNoProfiles:
    "스크립트가 프로필을 하나도 반환하지 않았습니다. 가져온 내용이나 스크립트가 프로필을 필터링하는 방식을 확인하세요.",
  columnProfile: "프로필",
  columnDisplay: "표시 이름",
  columnAccountRole: "계정 / 역할",
  columnAccountName: "계정 이름",
  columnColor: "색상",
  columnTags: "태그",
  columnOrigin: "출처",
  columnRenew: "자동 갱신",
  columnUses: "사용 횟수",
  columnUsesHelp: "이 기기에서 팝업으로 전환한 횟수",
  columnUsable: "사용 가능 여부",
  effectiveOriginManual: "구성 파일",
  effectiveOriginDerived: "스크립트가 생성",
  effectiveOriginMultiple: (names: string) => `여러 Provider: ${names}`,
  effectiveOriginUnknown: (id: string) => `알 수 없는 Provider (${id})`,
  effectiveRenewOn: "켜짐",
  effectiveRenewOff: "꺼짐",
  effectiveUsable: "사용 가능",
  effectiveUnusable: "사용 불가",
  effectiveBase: "기준 프로필(전환 대상이 아님)",
  effectiveSortBy: (column: string) => `${column} 기준으로 정렬`,
  effectiveResizeColumn: (column: string) => `${column} 열 너비 조정`,
  effectiveResetWidths: "열 너비 초기화",
  effectiveShowAll: (shown: string, total: string) =>
    `${shown}개 표시 중. 전체 ${total}개 모두 보기`,
  effectiveNoColor: "색상 지정 없음",
  effectiveColorOwn: "프로필에서 지정",
  effectiveFromTag: (tag: string) => `태그 ${tag}에서`,
  effectivePriority: (value: string, tag: string | null) =>
    tag === null
      ? `sws_priority: ${value}`
      : `sws_priority: ${value} (태그 ${tag}에서)`,
  effectiveNoAccountName: "계정 이름 없음",
  effectiveNoDisplayName: "표시 이름 없음",
  effectiveSourceProfile: (name: string) => `source_profile: ${name}`,
  effectiveDiagnosticsTitle: "프로필과 연결되지 않은 진단",
  effectiveFailed: "실제 적용되는 설정을 읽을 수 없습니다.",
  scriptSavedWithProvider:
    "가져온 내용과 구성 파일로 역할 전환용 프로필을 만들고, 팝업에 표시할 내용을 정하는 JavaScript입니다. 색상, 필터링, 표시 이름은 여기에서 바꿉니다. 모든 Provider가 하나의 스크립트를 함께 사용합니다. 처음에는 기본 스크립트가 설정되어 있습니다.",
  manualHelp:
    "기본값에서 바꾼 설정, IAM Identity Center Provider, 태그 규칙을 INI로 적은 것입니다. 활성화하면 다른 영역에 반영되고, 다른 영역에서 바꾼 내용은 여기에 기록됩니다. AESR 형식의 INI는 그대로 사용할 수 있습니다. 활성화된 모든 Provider와 함께 스크립트로 처리됩니다.",
  manualPlaceholder:
    "[profile example]\nrole_arn = arn:aws:iam::123456789012:role/ReadOnly",
  manualActivate: "설정 활성화",
  manualDiagnosticLine: (line: string) => `${line}행:`,
  manualValidating: "설정을 검증하는 중…",
  manualActivated: "설정을 활성화했습니다.",
  manualRejected: "설정에 오류가 있어 활성화하지 않았습니다.",
  manualNoUsableProfile:
    "활성화할 프로필이 없습니다. [sso-session]만으로는 활성화할 수 없으므로, 이를 사용하는 [profile …] 섹션을 하나 작성하세요.",
  manualFailed: "설정 활성화에 실패했습니다.",
  fieldInvalid: (label: string) => `${label} 값이 올바르지 않습니다.`,
  originsRevoked:
    "로그인되어 있지만 확장 프로그램이 AWS에 접근하도록 허용되어 있지 않습니다. ‘연결’을 눌러 다시 허용하세요.",
  notConnectedYet:
    "아직 연결되지 않았습니다. ‘연결’을 누르고 AWS 접근을 허용한 뒤 로그인하세요.",
  diagnosticsTitle: "진단",
  diagnosticsClear: "진단 기록 지우기",
  diagnosticsRefresh: "진단 새로 고침",
  diagnosticsEmpty: "진단 이벤트가 없습니다.",
  rejectionTitle: "거부된 설정의 상세",
  rejectionEmpty: "거부된 설정이 없습니다.",
  severityLabel: (severity: string) =>
    ({ error: "오류", warning: "경고", info: "정보" })[
      severity.toLowerCase()
    ] ?? "진단",
  sectionStorage: "설정 동기화",
  storageIntro:
    "설정을 이 브라우저에만 둘지, Chrome sync로 다른 기기와 동기화할지 선택합니다. 이 선택 자체는 동기화되지 않습니다.",
  storageSynced:
    "동기화되는 항목: Provider 정의, 표시 설정, 구성 파일, 스크립트.",
  storageNotSynced:
    "동기화되지 않는 항목: 자격 증명(액세스 토큰, OIDC 클라이언트 시크릿, AWS 임시 자격 증명), 진단 기록, 세션 목록, 진행 중인 전환, 자동 갱신 상태, 승인 창의 위치, 설정 페이지에서 마지막으로 연 항목, S3에서 가져온 설정(Provider 정의로 다시 가져올 수 있습니다).",
  storageMode: "저장 위치",
  storageModeNames: {
    local: "이 브라우저만",
    sync: "Chrome sync",
  },
  storageModeHelp:
    "‘Chrome sync’를 선택하면 같은 Chrome 프로필로 로그인한 다른 기기와 설정이 동기화됩니다.",
  storageApply: "저장 위치 변경",
  storageSwitchedToSync: "Chrome sync로 전환하고 현재 설정을 동기화했습니다.",
  storageSwitchedToLocal:
    "‘이 브라우저만’으로 전환했습니다. 동기화된 설정을 이 브라우저로 복사했으며, 다른 기기를 위해 Chrome sync에도 그대로 남겨 두었습니다.",
  storageSwitchFailed: "저장 위치 변경에 실패했습니다.",
  storageBudgetTitle: "동기화 사용량",
  storageBudgetItem: "항목",
  storageBudgetSize: "압축 후 크기",
  storageBudgetState: "상태",
  storageBudgetTotal: (used: string, budget: string, quota: string) =>
    `합계 ${used} / ${budget} 사용 (Chrome sync 한도 ${quota})`,
  storageItemNames: {
    "configuration.manualIni": "구성 파일",
    "configuration.script": "스크립트",
    "configuration.provider.settings": "Provider 정의",
    "settings.ui": "표시 설정",
  },
  storageStateNames: {
    synced: "동기화됨",
    "local-mode": "이 브라우저만",
    pending: "아직 동기화되지 않음 (동기화 공간은 남아 있음)",
    "too-large": "너무 커서 동기화하지 않음, 로컬에 보관",
    "quota-exceeded": "동기화되지 않음: 동기화 공간 부족",
    absent: "설정되지 않음",
  },
  storageQuotaRefused: (used: string, budget: string, filled: string) =>
    `동기화 공간이 남아 있지 않아 동기화하지 않았습니다 (합계 ${used} / ${budget}). 공간을 사용 중인 항목: ${filled}.`,
  storageQuotaNothingStored:
    "이 확장 프로그램 외의 데이터(다른 확장 프로그램이나 기기가 기록한 것)",
  storageQuotaConsumer: (name: string, size: string) => `${name} ${size}`,
  storageHeldLocally: (detail: string) =>
    `동기화하지 못한 항목이 있어 이 브라우저에만 저장되어 있습니다: ${detail}`,
  storageRemoteChanged:
    "다른 기기에서 설정이 변경되어 이 페이지를 새로 고쳤습니다.",
  storageLocalTitle: "이 기기에만 보관되는 항목",
  storageLocalSource: "가져온 소스 데이터",
  storageLocalCache: "스크립트 실행 후의 설정(캐시)",
  storageLastRun: (when: string) => `스크립트 마지막 실행: ${when}`,
  storageNeverRun: "스크립트가 아직 실행되지 않았습니다.",
  storageCacheStale: (code: string, when: string) =>
    `${when}부터 스크립트가 계속 실패하고 있습니다 (${code}). 마지막으로 성공한 실행의 설정을 사용합니다.`,
  scriptSize: (used: string, limit: string, percent: number) =>
    `${used} / ${limit} (${percent}%)`,
  scriptSave: "저장",
  scriptUnsaved: "저장하지 않은 변경 사항이 있습니다. 저장하면 적용됩니다.",
  scriptSaveNeedsTrial:
    "먼저 ‘저장하지 않고 실행해 보기’를 실행하세요. 이 기기의 데이터로 성공하면 저장할 수 있습니다.",
  scriptRestoreDefault: "기본 스크립트로 되돌리기",
  scriptRestoreDefaultHelp: "편집 내용을 버리고 기본 스크립트로 되돌립니다.",
  scriptRestoreConfirm: "편집 내용을 버리고 기본 스크립트로 되돌릴까요?",
  scriptIsDefault: "아직 기본 스크립트 그대로입니다.",
  scriptTypesTitle: "타입 참조",
  scriptTypesHelp:
    "스크립트가 받는 소스와 반환하는 프로필의 타입입니다. 이 파일을 스크립트 옆에 복사해 두면 편집기에서 자동 완성을 사용할 수 있습니다.",
  scriptTypesFile: (path: string) => `포함된 파일: ${path}`,
  assistantEntry: "AI로 작성",
  assistantTarget: (name: string) => `요청 대상: ${name}`,
  aiMessageHelp:
    "‘AI 에이전트에게 맡기기’를 누르면 요청문이 복사됩니다. AI 에이전트에 붙여 넣으세요. 에이전트가 작업하는 동안 이 페이지가 에이전트에 응답합니다. 에이전트는 현재 설정을 읽고, 무엇을 바꾸고 싶은지 예시를 들어 묻습니다. 그 질문에 답해 주세요. 에이전트는 구성 파일과 스크립트를 검사하고 미리 보며, 제안을 보여 주고, Provider를 다시 가져올 수 있습니다. 자신의 제안을 채택하는 것은 ‘AI의 채택 허용’이 켜져 있는 동안뿐이며, 그 밖에는 직접 채택하기 전까지 아무것도 저장되거나 활성화되지 않습니다. ‘메시지 복사’는 타입, 현재 스크립트, 입력의 형태를 담은 메시지를 복사합니다. Claude Code나 claude.ai 같은 AI에 붙여 넣으세요.",
  aiMessageIncludeValues: "입력의 실제 값 포함",
  aiMessageValuesOff:
    "메시지에는 소스의 종류와 개수, 구성 파일과 실제 적용되는 설정의 형태와 개수만 포함됩니다. 키 이름은 잘 알려진 키(AWS 설정 키와 이 확장 프로그램의 키)만 포함하고, 그 밖의 키는 개수만 셉니다. 프로필 이름, 값, 미리 보기 실패의 상세, 진단 메시지는 포함되지 않으며, 에이전트가 받는 미리 보기 결과와 설정 정보도 마찬가지입니다. 현재 스크립트는 작성한 그대로 포함됩니다. 메시지와 에이전트가 받는 내용은 붙여 넣은 외부 서비스로 전달됩니다.",
  aiMessageValuesOn:
    "계정 ID, 역할 이름, 시작 URL, 프로필 이름 같은 실제 값과 구성 파일의 본문이 메시지와 에이전트가 받는 내용에 포함됩니다. 둘 다 붙여 넣은 외부 서비스로 전달됩니다.",
  aiMessageCopy: "메시지 복사",
  aiMessageCopied: "메시지를 복사했습니다.",
  aiMessageCopyFailed: "메시지를 복사하지 못했습니다.",
  aiAgentButton: "AI 에이전트에게 맡기기",
  aiAgentStop: "중지",
  aiAgentWaiting:
    "대기 중입니다. 요청문을 복사했으니 AI 에이전트에 붙여 넣으세요. 에이전트가 연결될 때까지 브라우저 콘솔에 연결 오류가 표시되는 것은 정상입니다.",
  aiAgentConnected: (kind: string) => `연결됨. 마지막 요청: ${kind}`,
  aiAgentIdle:
    "에이전트와의 연결이 끊겼습니다. 에이전트에게 연결을 확인하고, 멈췄다면 다시 시작해 달라고 요청하세요.",
  aiAgentKinds: {
    context: "설정 읽기",
    inspect: "입력 검사",
    preview: "미리 보기 실행",
    refresh: "Provider 다시 가져오기",
    apply: "제안 채택",
  },
  aiAgentStopped: "중지되었습니다.",
  aiAgentExpired: (minutes: number) =>
    `활동 없이 ${minutes}분이 지나 중지되었습니다. 계속하려면 ‘수신 재개’를 누르세요.`,
  aiAgentReplaced: "새 요청으로 바뀌었습니다.",
  aiAgentResume: "수신 재개",
  aiAgentResumed: "다시 수신 대기 중입니다.",
  aiAgentReloaded:
    "페이지를 다시 불러와서 수신이 중지되었습니다. ‘수신 재개’를 누르면 같은 요청으로 이어서 진행합니다. 요청문을 다시 붙여 넣을 필요는 없습니다.",
  aiAgentRefused:
    "이 포트의 프로그램이 이 페이지를 거부했거나, 이 요청을 위한 프로그램이 아닙니다. 이전 요청에서 남은 프로그램이거나 다른 프로그램일 수 있습니다. 에이전트에게 새 요청문을 전달하거나, 에이전트가 최신 요청문을 쓰고 있는지 확인하세요.",
  aiAgentCopyFailed: "요청문을 복사하지 못해서 에이전트가 대기하지 않습니다.",
  aiAgentPendingTitle: "AI의 제안 (아직 채택하지 않음)",
  aiAgentPendingNote:
    "채택하면 구성 파일이 활성화되고 설정, Provider, 스크립트가 저장됩니다. 직접 저장할 때와 같은 검사를 거칩니다. Provider를 채택할 때 소스에 접근할 권한을 요청할 수 있습니다. ‘모두 채택’은 구성 파일, 설정, Provider, 스크립트 순서로 채택합니다.",
  aiProposalItems: {
    manualIni: "구성 파일",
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
    "Provider를 다시 가져오기 전까지는 실제 적용되는 설정이 바뀌지 않습니다. 채택해도 가져오기는 실행되지 않습니다.",
  aiPlanFailed: (code: string) => `검사를 통과하지 못했습니다: ${code}`,
  aiPlanUnavailable: "현재 값과의 차이를 계산할 수 없었습니다.",
  aiProposalSame: "현재 편집기와 같은 내용입니다.",
  aiEffectiveTitle: "실제 적용되는 설정의 변화",
  aiEffectiveCounts: (
    before: { profileCount: number; usableCount: number },
    after: { profileCount: number; usableCount: number },
  ) =>
    `프로필 ${before.profileCount} → ${after.profileCount}개 (사용 가능 ${before.usableCount} → ${after.usableCount}개)`,
  aiEffectiveNone: "추가, 삭제 또는 변경된 프로필이 없습니다.",
  aiEffectiveUnavailable: "변화를 계산할 수 없었습니다.",
  aiAdoptItem: {
    manualIni: "구성 파일 채택",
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
    `${item}: 구성 파일을 채택하지 못해 채택하지 않았습니다.`,
  aiAgentDiscard: "버리기",
  aiSignInRequest: (name: string) =>
    `AI가 ‘${name}’을(를) 다시 가져올 수 있도록 로그인을 기다리고 있습니다.`,
  aiSignInButton: "로그인",
  aiDelegateLabel: "AI의 채택 허용",
  aiDelegateNote:
    "켜져 있는 동안 AI는 확인 없이 제안을 채택할 수 있습니다. 단, 아직 허용하지 않은 권한이 필요한 Provider, Provider의 추가와 삭제, Provider가 읽어 오는 곳의 변경(종류, 소스, S3 URL, IAM Identity Center 인스턴스 또는 엔드포인트)은 채택하지 않고, 직접 채택할 때까지 보류합니다. 연결이 끝나거나 끊기면 꺼지며, 이 설정은 저장되지 않습니다.",
  aiAgentActed: (message: string) => `AI가 실행했습니다: ${message}`,
  aiAdoptHeld: (item: string) =>
    `${item}: 아직 허용하지 않은 접근 권한이 필요해 보류했습니다. ‘Provider 채택’을 눌러 계속하세요.`,
  aiAdoptNeedsConfirmation: (item: string) =>
    `${item}: Provider를 추가 또는 삭제하거나 읽어 오는 곳을 바꾸므로 AI가 채택하지 않고 남겨 두었습니다. ‘Provider 채택’을 눌러 채택하세요.`,
  aiAgentRefreshed: (succeeded: number, total: number) =>
    `AI가 Provider를 다시 가져왔습니다 (전체 ${total}개 중 ${succeeded}개 성공).`,
  previewRun: "저장하지 않고 실행해 보기",
  previewResultsTitle: "시험 실행 결과",
  previewNoProfiles:
    "이 실행으로 만들어진 프로필이 없습니다. 스크립트의 필터링 조건이나 가져온 데이터를 확인하세요.",
  previewRunning: "미리 보기를 실행하는 중…",
  previewNotSaved:
    "미리 보기입니다. 스크립트는 저장되지 않았고, 활성 설정, 캐시, 가져오기 상태도 바뀌지 않았습니다.",
  previewSucceeded: "미리 보기를 마쳤습니다. 아무것도 저장하지 않았습니다.",
  previewFailed: "미리 보기에 실패했습니다. 아무것도 저장하지 않았습니다.",
  previewReason: (code: string, reason: string) => `${code} — ${reason}`,
  previewDetail: (detail: string) => `샌드박스 보고: ${detail}`,
  previewNoDetail: "샌드박스가 보고한 추가 내용이 없습니다.",
  previewSources: (names: string) => `사용한 소스: ${names}`,
  scriptFailureNames: {
    EXPLICIT_ACTION_REQUIRED: "직접 조작해야 합니다.",
    SCRIPT_SYNTAX_INVALID: "스크립트를 불러올 수 없습니다 (구문 오류).",
    SCRIPT_IMPORT_UNSUPPORTED:
      "import, eval, Function은 스크립트에서 사용할 수 없습니다.",
    SCRIPT_INPUT_OVERSIZED: "입력이 크기 제한을 초과합니다.",
    SCRIPT_OUTPUT_INVALID: "스크립트가 반환한 결과의 형식이 올바르지 않습니다.",
    SCRIPT_OUTPUT_OVERSIZED: "스크립트가 반환한 결과가 너무 큽니다.",
    SCRIPT_NONDETERMINISTIC:
      "같은 입력에서 다른 결과가 나왔습니다. 스크립트는 매번 같은 결과를 반환해야 합니다.",
    SCRIPT_TIMEOUT:
      "스크립트가 2초 넘게 실행되어 중단되었습니다. 무한 루프나 무거운 처리가 없는지 확인하세요.",
    SCRIPT_SANDBOX_UNAVAILABLE:
      "샌드박스를 준비할 수 없어 스크립트를 실행하지 않았습니다.",
    SCRIPT_HOST_UNAVAILABLE:
      "스크립트를 실행할 페이지를 준비할 수 없어 실행하지 않았습니다.",
    SCRIPT_MESSAGE_INVALID: "샌드박스에서 올바르지 않은 메시지를 받았습니다.",
    SCRIPT_CONTRACT_MISMATCH:
      "첫 번째 인수는 소스의 목록입니다. sources[i].text를 읽으세요.",
    SCRIPT_SAMPLE_FAILED: "샘플 입력으로 실행하는 데 실패했습니다.",
    SCRIPT_RESULT_INVALID:
      "스크립트에서 오류가 발생했거나, 결과를 설정으로 읽을 수 없습니다.",
    CONFIGURATION_CHANGED: "스크립트 실행 중에 활성 설정이 변경되었습니다.",
    CONFIRMATION_REQUIRED: "확인이 필요합니다.",
    SCRIPT_SOURCE_MISSING:
      "이 기기에는 아직 가져온 데이터가 없습니다. 먼저 Provider에서 가져오세요.",
  } as Record<string, string>,
  save: "Provider 저장",
  connect: "연결",
  reconnect: "다시 연결",
  fetch: "가져오기 / 새로 고침",
  disconnect: "연결 해제",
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
      "AWS 액세스 포털 로그인을 확인할 수 없었습니다. 로그인한 뒤 다시 시도하세요.",
    PORTAL_WINDOW_REFUSED: "AWS 액세스 포털 창을 열 수 없었습니다.",
    PORTAL_API_BROKEN:
      "AWS 액세스 포털이 예상하지 못한 응답을 반환했습니다. AWS 측 변경 때문일 수 있습니다. 설정 페이지에서 임시로 OIDC 방식으로 전환할 수 있습니다.",
  },
};
