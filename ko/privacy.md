# 개인정보 처리방침

Session Workspace for AWS는 제작자의 서버에 연결하지 않고, 제작자를 위해 데이터를 수집하지 않으며, 분석 서비스나 광고 서비스로 데이터를 보내지 않습니다. 원격 코드를 실행하지 않습니다. 실행하는 모든 스크립트는 확장 프로그램에 포함되어 있거나, 사용자가 설정 페이지에서 작성했거나, 사용자가 실행하는 AI 에이전트가 제안해 사용자가 그곳에서 채택한 것입니다. 스크립트는 어디에도 연결할 수 없는 샌드박스 페이지에서 실행됩니다.

## 처리하는 정보

아래의 모든 정보는 확장 프로그램의 기능을 제공하는 데에만 사용됩니다.

- 역할을 전환하고, 세션을 나열하고, 로그인하기 위해 확장 프로그램은 브라우저의 AWS Console 및 액세스 포털 세션을 사용합니다. 쿠키는 읽지 않습니다. OIDC 방식에서는 약 한 시간 동안 유효한 액세스 토큰을 세션 메모리에만 보관합니다. 역할 자격 증명과 장기 시크릿은 보관하지 않습니다.
- 콘텐츠 스크립트는 AWS Console 및 로그인 페이지에 표시되는 계정, 역할, 세션 목록을 읽습니다. `tabs` 권한은 AWS Console 탭을 찾고 그 안에서 세션을 여는 데 사용됩니다.
- 프로필, Provider, 스크립트, 태그, 설정은 Chrome이 이 기기에 저장합니다. 동기화를 켜면 구성 파일과 스크립트만 Google 계정에 속한 Chrome 동기화에 저장됩니다. 로그인 상태, 세션, 진단 정보는 절대 동기화되지 않습니다.
- 데이터는 AWS, 사용자가 설정한 S3 버킷이나 로컬 서비스, 그리고 사용자 머신의 127.0.0.1로만 전송됩니다. 정확한 호스트는 [README](https://github.com/yacchi/session-workspace#network-access-and-permissions)에 나와 있습니다.
- 데이터가 AI 서비스에 도달하는 경우는 **메시지 복사**를 사용해 사용자가 직접 붙여넣을 때, 또는 사용자가 고른 에이전트로 **AI 에이전트에게 맡기기**를 실행할 때뿐입니다. [전송되는 내용](https://yacchi.github.io/session-workspace/ko/ai.html#what-is-sent)을 참고하세요.

Chrome API로 받은 정보의 사용과 전송은 Limited Use 요구 사항을 포함해 [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/)를 준수합니다. 데이터는 판매되지 않으며, 광고나 신용 평가에 사용되지 않고, 사람이 읽지 않습니다.

## 문제 보고 {#problem-reports}

확장 프로그램이 보고서를 자동으로 보내는 일은 없습니다. [문제 보고](https://yacchi.github.io/session-workspace/ko/report.html)에서 직접 보내면 작성한 내용, 붙여 넣은 경우 상태 보고서, 입력한 경우 이메일 주소, 접수 시각을 AWS 도쿄 리전에 저장합니다. 실제 이름이 들어 있는 보고서는 받지 않습니다. 제작자만 받아 문제 조사와 답장에만 사용합니다. 조사에 AI 서비스를 사용할 수 있지만 이메일 주소는 전달하지 않습니다. 90일 후 자동으로 삭제되며, 삭제가 끝나기까지 며칠 더 걸릴 수 있습니다. 제작자에게 가는 알림 메일에는 접수 번호, 이름이 없는 요약(버전, 오류 코드, 답장 희망 여부), 90일이 지나면 열리지 않는 링크만 담깁니다. 이 메일은 90일이 지난 뒤에도 남아 있을 수 있습니다. 더 일찍 삭제하기를 원하면 접수 번호를 알려 주세요.

## 데이터 삭제

확장 프로그램을 제거하세요. 동기화하기로 한 데이터는 Google 계정에서 Chrome sync 데이터를 지우는 방법으로도 삭제할 수 있습니다.

## 문의

질문은 [GitHub Issues](https://github.com/yacchi/session-workspace/issues)를 이용해 주세요. 보안 문제는 [비공개 취약점 보고](https://github.com/yacchi/session-workspace/security/advisories/new)로 알려 주세요.
