# AWS Extend Switch Roles에서 옮겨 오기

Session Workspace는 기존 AWS Extend Switch Roles(AESR) 구성을 그대로 읽습니다. AESR 구성은 AWS 공유 config 파일(`~/.aws/config`)과 같은 INI 형식이며, Session Workspace는 그 파일도 읽습니다.

1. AESR의 옵션에서 구성 전체를 복사합니다.
2. [Session Workspace를 설치](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf)하고 설정 페이지를 엽니다.
3. **구성 파일**을 열어 붙여넣고 **구성 활성화**를 클릭합니다.
4. **실제 적용되는 설정**을 열어 모든 프로필이 있는지, 열 수 있는지 확인합니다.

AESR의 표준 키는 의미가 그대로 유지됩니다. `aws_account_id`, `role_name`, `role_arn`, `source_profile`, `target_role_name`, `color`, `region`, `image`, `role_name_display`.

## 달라지는 점

- 각 프로필은 AWS 멀티 세션 로그인으로 독립된 Console 세션에 열리므로, 여러 계정을 나란히 열어 둘 수 있습니다. **계정별로 Console 탭 묶기**를 켜면 탭이 계정마다 각자의 탭 그룹에 들어갑니다. 운영 환경과 개발 환경을 나란히 열고, 탭 그룹과 헤더 색으로 구별하기
- 같은 계정의 다른 역할은 지금 쓰는 세션과 나란히, 또는 바꿔서 열 수 있습니다. 어느 쪽으로 할지는 팝업에서 고릅니다. 같은 계정의 다른 역할을 지금 세션과 나란히 열기
- 세션이 만료되면 그 페이지에 **이 역할로 재개** 버튼이 표시되고, 누르면 같은 페이지로 돌아갑니다. 만료된 페이지를 버튼으로 재개하기
- 붙여넣은 INI 외에도 [IAM Identity Center, S3, 로컬 서비스, AWS 프로젝트](https://yacchi.github.io/session-workspace/ko/providers.html)에서 프로필을 가져올 수 있습니다.
- 태그와 스크립트로 팝업을 구성합니다. [목록 구성하기](https://yacchi.github.io/session-workspace/ko/customize.html)를 참고하세요.
- 동기화는 직접 켜야 합니다. **구성 동기화**에서 Chrome sync를 켜지 않으면 설정은 이 기기에만 남습니다.

사용해 보는 동안에는 두 확장 프로그램을 동시에 설치해 둘 수 있습니다.
