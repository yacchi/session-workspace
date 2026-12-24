# 문제 해결 및 자주 묻는 질문

문제는 문제 해결에서, 질문은 자주 묻는 질문에서 찾으세요. 각 항목은 먼저 해볼 일을 적고, 자세한 내용이 있는 페이지로 연결합니다.

## 문제 해결 {#troubleshooting}

### 팝업이나 설정 페이지가 로딩 상태에서 멈춥니다 {#stays-on-loading}

확장 프로그램의 백그라운드 프로세스가 응답하지 않는 상태입니다. 확장 프로그램을 껐다가 다시 켜세요. 설정은 그대로 유지됩니다.

**0.3.4 버전부터는** 이런 상태가 되면 팝업과 설정 페이지에 **확장 프로그램 다시 시작** 버튼이 표시됩니다. 먼저 이 버튼을 누른 다음 페이지를 다시 여세요. 버튼이 없거나 눌러도 해결되지 않으면 다음 순서대로 하세요.

1. `chrome://extensions`를 엽니다.
2. **Session Workspace for AWS**를 끈 다음 다시 켭니다.
3. 팝업이나 설정 페이지를 다시 엽니다. 0.3.2 버전부터는 이런 상태가 되면 페이지에 그 내용이 표시됩니다 (‘확장 프로그램의 백그라운드 프로세스가 응답하지 않습니다’).

확장 프로그램을 삭제하지 마세요. 삭제하면 설정도 지워집니다. AWS에 다시 로그인해야 할 수도 있습니다. 그래도 페이지가 열리지 않으면 Chrome을 다시 시작하세요. 그런 다음 [문제를 보고하는 방법](https://yacchi.github.io/session-workspace/ko/help.html#report-problem)에 따라 알려 주세요.

### 역할이 열리지 않습니다 {#role-does-not-open}

AWS Console에서 멀티 세션이 꺼져 있는 것이 원인일 수 있습니다. 이때 팝업에는 "이 AWS Console은 멀티 세션이 꺼져 있습니다. 역할을 전환하려면 멀티 세션을 켜세요."라고 표시됩니다.

1. AWS Console 오른쪽 위의 계정 메뉴를 열고 멀티 세션 지원을 켭니다. 켜도 로그아웃되는 세션은 없습니다.
2. 팝업에서 역할을 다시 클릭합니다.

다른 메시지가 나오면 확인할 내용이 적혀 있습니다. "전환을 시작할 세션이 열려 있지 않습니다"는 역할 전환의 출발점이 되는 세션의 탭을 열어야 한다는 뜻입니다. "전환을 시작한 세션은 이 역할을 맡을 수 없다고 AWS가 응답했습니다"는 프로필의 `source_profile`이 이 역할을 맡을 권한이 없다는 뜻입니다. 자세한 내용은 [시작하기](https://yacchi.github.io/session-workspace/ko/getting-started.html#multi-session)를 참고하세요.

### 세션이 만료되었습니다 {#session-expired}

세션이 만료되면 페이지에 **이 역할로 재개** 버튼이 나타납니다. 확장 프로그램은 세션을 스스로 갱신하지 않습니다.

1. 만료된 페이지의 **이 역할로 재개**를 누르거나, 팝업에서 프로필을 클릭합니다.
2. IAM Identity Center 로그인 창이 열리면 거기서 승인합니다. 승인하면 역할이 다시 열립니다.

버튼이 보이지 않으면 이 기능이 꺼져 있을 수 있습니다. [AWS Console 변경 사항](https://yacchi.github.io/session-workspace/ko/settings.html#console)을 참고하세요.

### 목록에 역할이 없거나 오래되었습니다 {#roles-missing}

다음 순서로 확인하세요.

1. **태그 필터.** 팝업에는 누른 태그의 프로필만 표시됩니다. 같은 태그를 다시 누르면 필터가 해제됩니다. **검색할 때만 표시**로 설정된 태그의 프로필은 검색하거나 그 태그를 고르기 전까지 목록에 나오지 않습니다.
2. **다시 가져오기.** 설정 페이지의 **Provider**에서 **모두 가져오기**를 누르거나, Provider 하나에서 **가져오기 / 새로 고침**을 누릅니다. 팝업이나 설정 페이지를 열 때 [Provider를 다시 가져오는 시점](https://yacchi.github.io/session-workspace/ko/settings.html#cache)이 지났으면 목록을 다시 가져옵니다.
3. **Provider 오류.** 팝업에 "설정을 가져오지 못했습니다"가 나오거나 Provider의 **마지막으로 가져온 시각**이 실패를 나타내면, 설정 페이지의 **진단**을 여세요. 실패 이유가 나옵니다.

태그 규칙은 [목록 구성하기](https://yacchi.github.io/session-workspace/ko/customize.html#tag-rules)를 참고하세요.

### IAM Identity Center나 S3에서 가져오지 못합니다 {#fetch-fails}

설정 페이지의 **진단** 섹션을 읽으세요. 각 요청과, 가져온 구성이 거부된 이유가 표시됩니다.

1. **포털 세션**을 쓸 때 시작 URL은 `https://ssoins-….portal.<region>.app.aws` 형식이어야 합니다. `awsapps.com` 시작 URL은 **OIDC**를 써야 합니다.
2. S3 객체를 읽을 때 **버킷 리전**은 버킷이 있는 리전이어야 합니다.
3. S3 객체를 읽을 때 권한 세트 패턴은 왼쪽부터 차례로 시도합니다. 나에게 할당된 권한 세트 중 정확히 하나와 일치하는 첫 번째 패턴을 사용합니다. 일치하는 것이 없는 패턴은 건너뜁니다. 한 패턴이 여러 권한 세트와 일치하거나, 어떤 패턴도 권한 세트와 일치하지 않으면 가져오기가 실패합니다.

각 설정의 자세한 내용은 [Provider: IAM Identity Center](https://yacchi.github.io/session-workspace/ko/providers.html#identity-center)를 참고하세요.

### 설정이 동기화되지 않거나 저장이 멈춥니다 {#settings-not-synced}

- **저장이 멈추고 확장 프로그램을 업데이트하라는 메시지가 나옵니다.** 다른 기기가 최신 버전의 확장 프로그램으로 동기화된 설정을 기록했습니다. 이 기기의 확장 프로그램을 업데이트하세요. 그러면 동기화가 계속됩니다.
- **일부 항목이 동기화되지 않습니다.** Chrome 동기화에는 구성 파일과 스크립트가 함께 쓰는 96 KB 한도가 있습니다. 설정 페이지의 **동기화 사용량**에서 사용량을 확인할 수 있습니다. 들어가지 못한 항목은 이 브라우저에만 남습니다.
- **아무것도 동기화되지 않습니다.** **설정 동기화**에서 **Chrome sync**를 선택해야만 동기화됩니다. [설정 동기화](https://yacchi.github.io/session-workspace/ko/settings.html#sync)를 참고하세요.

### 열린 세션 수 한도에 도달했습니다 {#session-limit}

AWS는 로그인에 사용한 세션을 포함해 동시에 열 수 있는 세션을 5개로 제한합니다. 팝업에도 "AWS에서는 로그인한 세션을 포함해 세션을 동시에 5개까지 열 수 있습니다."라고 표시됩니다.

1. AWS Console에서 세션 중 하나를 로그아웃합니다.
2. 다시 역할로 전환합니다.

### 링크를 열면 세션 선택 페이지가 표시됩니다 {#session-chooser}

어느 계정용인지 알 수 없는 Console 링크를 열면 AWS는 세션 선택 페이지를 표시합니다. 하지만 열린 세션이 하나뿐이면 다른 계정용 링크라도 선택 페이지 없이 그 세션으로 엽니다. **이 확장 프로그램은 그 경우에도 선택 페이지를 표시합니다.** 잘못된 계정에서 작업하는 것을 막기 위해서입니다.

- **목록에 있는 세션으로 열기:** 세션을 선택하면 원래 페이지가 열립니다.
- **다른 역할로 열기:** 페이지의 **역할 선택**을 누르고 팝업에서 역할을 고릅니다.

열린 세션이 하나도 없으면 평소처럼 AWS 로그인 페이지가 표시됩니다. 계정을 지정한 링크는 그 계정의 세션이 하나 있으면 확인 없이 열립니다.

AWS의 원래 동작으로 되돌리려면 설정 페이지에서 **세션이 하나뿐이어도 계정이 없는 링크를 열 때 세션 선택 화면 표시** 항목을 끄세요([변경 목록](https://yacchi.github.io/session-workspace/ko/settings.html#console)).

### 문제를 보고하는 방법 {#report-problem}

1. [문제 보고](https://yacchi.github.io/session-workspace/ko/report.html)를 열고 무슨 일이 있었는지 적습니다. 로그인이나 GitHub 계정은 필요하지 않습니다.
2. 설정 페이지가 열리면 **진단**으로 이동합니다. **이 확장 프로그램의 상태 공유**에서 **복사**를 누르고 보고 페이지에 붙여 넣습니다.
3. **보내기**를 누르고 접수 번호를 적어 둡니다. [GitHub](https://github.com/yacchi/session-workspace/issues)에 공개 이슈도 등록할 때는 보고서를 첨부하지 말고 이 번호를 적어 주세요.

보낸 내용은 공개되지 않습니다. 제작자만 받아 문제 조사에만 사용하며, 90일 후 자동으로 삭제됩니다. 보고서에 있는 프로필, 계정, 역할, 사용자 등의 이름은 `profile-1` 같은 임시 이름으로 바뀌어 있습니다. 인증 정보나 토큰은 들어 있지 않습니다. **0.3.2 이하 버전의 보고서에는 실제 이름이 들어 있습니다.** 보고 페이지에서 받지 않으므로 무슨 일이 있었는지만 보내 주시고, 공개 이슈에도 붙여 넣지 마세요. 자세한 내용은 [개인정보](https://yacchi.github.io/session-workspace/ko/privacy.html#problem-reports)를 참고하세요.

## 자주 묻는 질문 {#faq}

### AESR과 무엇이 다르고, 옮길 수 있나요? {#aesr}

Session Workspace는 AESR 설정을 같은 키 그대로 읽으므로 그대로 붙여 넣을 수 있습니다. 주된 차이는 역할마다 AWS 멀티 세션 로그인을 통해 AWS Console 세션이 하나씩 열린다는 점입니다. 써 보는 동안에는 두 확장 프로그램을 함께 설치해도 됩니다. [AESR에서 옮기기](https://yacchi.github.io/session-workspace/ko/aesr.html)를 참고하세요.

### `~/.aws/config`를 그대로 쓸 수 있나요? {#aws-config}

네. 설정 페이지의 **구성 파일**에 붙여 넣고 **설정 활성화**를 누르세요. 싱글 사인온 프로필은 IAM Identity Center Provider를 연결하면 열립니다. `~/.aws/credentials`는 붙여 넣지 마세요. 이 확장 프로그램은 액세스 키를 사용하지 않습니다. [시작하기](https://yacchi.github.io/session-workspace/ko/getting-started.html)를 참고하세요.

### 같은 계정의 역할을 여러 개 열 수 있나요? {#same-account-roles}

네. 같은 계정의 역할은 지금 사용 중인 역할 옆에 열리거나, 그 자리를 대신합니다. 설정 페이지에서 기본 동작을 정해 두지 않았다면 팝업이 어느 쪽인지 묻습니다. [같은 계정의 역할](https://yacchi.github.io/session-workspace/ko/settings.html#same-account)을 참고하세요.

### 인증 정보를 저장하나요? 데이터는 어디로 가나요? {#data}

역할의 인증 정보나 장기간 유효한 비밀 값은 저장하지 않습니다. OIDC 방식은 약 1시간 동안 유효한 액세스 토큰을 세션 메모리에만 보관합니다. 프로필과 설정은 이 기기에서 Chrome이 저장합니다. **설정 동기화**에서 **Chrome sync**를 선택하면 설정 파일과 스크립트도 Google 계정의 Chrome 동기화에 저장됩니다. 데이터는 AWS, 설정한 S3 버킷이나 로컬 서비스, 그리고 내 컴퓨터의 `127.0.0.1`로만 보내집니다. 데이터는 **메시지 복사**를 사용해 직접 붙여 넣거나 **AI 에이전트에게 맡기기**를 실행할 때만 AI 서비스에 전달됩니다. [개인정보 처리방침](https://yacchi.github.io/session-workspace/ko/privacy.html)을 참고하세요.

### 어떤 권한이 필요하고, 왜 필요한가요? {#permissions}

권한과 각 권한을 쓰는 호스트는 [README](https://github.com/yacchi/session-workspace#network-access-and-permissions)에 나와 있습니다. 확장 프로그램은 Provider를 저장하거나 연결할 때에만 그 Provider의 호스트에 대한 접근을 Chrome에 요청합니다.

### Edge, Brave, Firefox에서도 작동하나요? {#browsers}

이 확장 프로그램은 Chrome 127 이상용으로 배포됩니다. 이 사이트는 다른 브라우저에서 작동한다고 말하지 않으므로 Chrome을 사용하세요.

### 세션을 자동으로 갱신하나요? {#renew}

아니요. 자동 갱신은 0.3.0 버전에서 제거되었습니다. 확장 프로그램은 요청하지 않은 AWS 세션을 새로 열지 않습니다. 세션이 만료되면 **이 역할로 재개**를 누르세요. [AWS Console 변경 사항](https://yacchi.github.io/session-workspace/ko/settings.html#console)을 참고하세요.

### 팀과 설정을 공유할 수 있나요? {#team}

네, 두 가지 방법이 있습니다. 팀은 IAM Identity Center Provider를 통해 S3의 INI 파일 하나를 읽을 수 있습니다. [S3 또는 로컬 서비스에 둘 내용](https://yacchi.github.io/session-workspace/ko/providers.html#what-to-publish)을 참고하세요. 관리자는 조직 설정을 게시할 수도 있습니다. 일부 설정을 고정해 구성원이 바꿀 수 없게 할 수 있습니다. [관리자를 위한 안내](https://yacchi.github.io/session-workspace/ko/admin.html)를 참고하세요.

### 무료인가요? 소스 코드는 공개되어 있나요? {#free}

무료이며, 소스 코드는 MIT 라이선스로 공개되어 있습니다. 소스 코드는 [GitHub](https://github.com/yacchi/session-workspace)에 있습니다.

### 다른 PC로 옮기거나 설정을 백업하려면 어떻게 하나요? {#backup}

설정 페이지의 **설정 동기화**에서 **Chrome sync**를 선택하세요. 그러면 구성 파일과 스크립트가 다른 기기에도 전달됩니다. 동기화를 쓰지 않는다면 **구성 파일**과 **스크립트**의 내용을 직접 파일로 복사해 보관하세요. [설정 동기화](https://yacchi.github.io/session-workspace/ko/settings.html#sync)를 참고하세요.

### 상황별 권장 설정 {#recommended-setup}

표에서 내 상황을 찾으세요. 링크는 단계가 나오는 페이지로 연결됩니다.

| 상황 | 사용할 것 | 자세히 |
| --- | --- | --- |
| AESR에서 옮기는 중입니다 | AESR 설정을 그대로 붙여 넣기 | [AESR에서 옮기기](https://yacchi.github.io/session-workspace/ko/aesr.html) |
| `~/.aws/config`가 있습니다 | **구성 파일**에 붙여 넣기 | [시작하기](https://yacchi.github.io/session-workspace/ko/getting-started.html) |
| 회사에서 IAM Identity Center를 씁니다 | IAM Identity Center Provider | [Provider: IAM Identity Center](https://yacchi.github.io/session-workspace/ko/providers.html#identity-center) |
| 팀이 S3의 설정 하나를 공유합니다 | S3에 둔 INI 파일을 IAM Identity Center Provider로 읽기 | [S3 또는 로컬 서비스에 둘 내용](https://yacchi.github.io/session-workspace/ko/providers.html#what-to-publish) |
| 관리자가 조직 전체에 배포합니다 | S3의 `organization.json`을 설정 코드, Chrome 정책 또는 구성 파일로 전달 | [관리자를 위한 안내](https://yacchi.github.io/session-workspace/ko/admin.html) |
| 내 도구가 프로필을 만듭니다 | `127.0.0.1`의 네이티브 로컬 서비스 | [Provider](https://yacchi.github.io/session-workspace/ko/providers.html#native-local-service) |
| 역할이 많아 좁혀 보고 싶습니다 | 태그와 스크립트 | [목록 구성하기](https://yacchi.github.io/session-workspace/ko/customize.html) |
