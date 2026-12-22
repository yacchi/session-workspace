# Session Workspace for AWS

AWS Console에서 AWS 역할을 전환하고, 여러 Console 세션을 나란히 열어 두기 위한 Chrome 확장 프로그램입니다.

**AWS Console 멀티 세션 전용입니다.** 이 확장 프로그램은 AWS 멀티 세션 로그인을 통해 역할마다 독립된 세션을 열기 때문에, AWS Console에서 멀티 세션을 켜 두어야 합니다. 꺼져 있으면 어떤 역할도 전환할 수 없으며, 이 확장 프로그램을 쓸 이유가 없습니다. [시작하기](https://yacchi.github.io/session-workspace/ko/getting-started.html#multi-session)를 참고하세요.

[Chrome에 추가](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf) [시작하기](https://yacchi.github.io/session-workspace/ko/getting-started.html)

사용할 수 있는 AWS 역할이 표시된 확장 프로그램 팝업

## 개요

- IAM Identity Center, S3 객체, `127.0.0.1`의 로컬 서비스, Builder ID의 AWS 프로젝트, 또는 붙여넣은 구성에서 프로필을 불러옵니다. AWS 공유 config 파일(`~/.aws/config`)도 AESR 구성도 그대로 붙여넣을 수 있습니다.
- AWS 멀티 세션 로그인으로 각 프로필을 독립된 AWS Console 세션으로 열기 때문에, 운영 환경과 개발 환경을 동시에 열어 둘 수 있습니다. Console 헤더에는 프로필의 색이 표시되고, **계정별로 Console 탭 묶기**를 켜면 탭이 계정마다 각자의 탭 그룹에 들어갑니다. 운영 환경과 개발 환경을 나란히 열고, 탭 그룹과 헤더 색으로 구별하기
- 같은 계정의 다른 역할도 지금 쓰는 세션과 나란히, 또는 바꿔서 열 수 있습니다. 어느 쪽으로 할지는 팝업에서 고릅니다. 같은 계정의 다른 역할을 지금 세션과 나란히 열기
- 세션이 만료되면 그 페이지에 **이 역할로 재개** 버튼이 표시됩니다. 누르면 새 세션으로 같은 페이지로 돌아갑니다. 누르기 전에는 확장 프로그램이 아무것도 하지 않습니다. 만료된 페이지를 버튼으로 재개하기
- AWS 세션 선택 페이지에서 각 세션 맨 위에 프로필 이름을 표시합니다. AWS는 계정 번호와 역할 이름으로만 나열하므로, 이름으로 어떤 세션인지 구별할 수 있습니다. AWS 세션 선택 페이지의 각 카드에 표시된 프로필 이름
- `source_profile` 역할 체인을 자동으로 따라갑니다.
- 태그, 검색, 짧은 스크립트로 팝업에 표시할 프로필과 그 이름, 색을 정합니다.
- AI 에이전트에게 설정과 스크립트 초안을 맡길 수도 있습니다. 직접 채택하기 전에는 아무것도 바뀌지 않습니다.

태그로 필터링하고 검색

## 문서

- [시작하기](https://yacchi.github.io/session-workspace/ko/getting-started.html): 확장 프로그램 설치와 첫 역할 열기
- [Provider](https://yacchi.github.io/session-workspace/ko/providers.html): IAM Identity Center, S3, 로컬 서비스, AWS 프로젝트에서 프로필 불러오기
- [목록 구성하기](https://yacchi.github.io/session-workspace/ko/customize.html): 태그, 스크립트, 팝업 컨트롤
- [AI로 설정하기](https://yacchi.github.io/session-workspace/ko/ai.html)
- [문제 해결 및 자주 묻는 질문](https://yacchi.github.io/session-workspace/ko/help.html): 동작하지 않을 때 할 일과 자주 묻는 질문
- [AESR에서 옮겨 오기](https://yacchi.github.io/session-workspace/ko/aesr.html)
- [개인정보 보호](https://yacchi.github.io/session-workspace/ko/privacy.html)

## 개인정보 보호

이 확장 프로그램은 자체 서버가 없으며, 제작자나 분석 서비스, 광고 서비스로 데이터를 보내지 않습니다. 연결하는 곳은 AWS, 사용자가 설정한 S3 버킷이나 로컬 서비스, 127.0.0.1뿐입니다. 역할 자격 증명과 장기 시크릿은 저장하지 않습니다. 자세한 내용은 [개인정보 처리방침](https://yacchi.github.io/session-workspace/ko/privacy.html)을 참고하세요. 소스 코드는 [GitHub](https://github.com/yacchi/session-workspace)에 있습니다.
