# 시작하기

## 1. 설치

[Chrome Web Store](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf)에서 확장 프로그램을 추가합니다. Chrome 127 이상이 필요합니다.

직접 빌드하려면 [소스 코드](https://github.com/yacchi/session-workspace)를 참고하세요. `pnpm install`, `pnpm build`를 실행한 뒤, **개발자 모드**를 켠 `chrome://extensions`에서 `dist/`를 불러옵니다.

## 2. 멀티 세션 켜기 {#multi-session}

이 확장 프로그램은 AWS Console의 멀티 세션을 켜야만 동작합니다. AWS Console에 로그인하고 오른쪽 위의 계정 메뉴를 열어 멀티 세션을 켜세요. 켜도 로그아웃되지 않습니다. 이후 Console은 한 브라우저에서 최대 다섯 개의 세션을 유지합니다.

멀티 세션이 꺼져 있으면 팝업에 그 사실이 표시되고, 역할은 전환되지 않습니다.

## 3. 첫 프로필 추가

가장 빠른 방법은 이미 가지고 있는 구성을 붙여넣는 것입니다.

1. 설정 페이지를 엽니다. 확장 프로그램 아이콘을 마우스 오른쪽 버튼으로 클릭해 **옵션**을 선택하거나, 팝업의 톱니바퀴 아이콘을 클릭합니다.
2. **구성 파일**을 열고 구성을 붙여넣은 다음 **구성 활성화**를 클릭합니다.

```ini
[profile base]
aws_account_id = 111122223333

[profile dev-admin]
role_arn = arn:aws:iam::444455556666:role/Administrator
source_profile = base
color = 1d8102
sws_tags = dev
```

AWS 공유 config 파일(`~/.aws/config`)은 그대로 붙여넣을 수 있습니다. `role_arn`과 `source_profile`을 쓴 `[profile …]` 섹션, `[sso-session …]`과 `sso_account_id`, `sso_role_name`을 쓰는 AWS CLI 싱글 사인온 프로필, `aws login`이 쓴 프로필을 모두 읽습니다. 싱글 사인온 프로필은 [IAM Identity Center Provider](https://yacchi.github.io/session-workspace/ko/providers.html#iam-identity-center)를 연결해야 열 수 있습니다. AESR 구성도 그대로 사용할 수 있습니다. 이 확장 프로그램은 액세스 키를 사용하지 않으므로 `~/.aws/credentials` 파일은 붙여넣지 마세요.

IAM Identity Center, S3 또는 다른 소스에서 프로필을 읽으려면 [Provider](https://yacchi.github.io/session-workspace/ko/providers.html)를 추가하세요.

## 4. 역할 열기

도구 모음에서 팝업을 열고 프로필을 클릭합니다. 해당 프로필이 별도의 탭에서 AWS Console 세션으로 열립니다. 프로필, 역할, 계정으로 검색할 수 있으며, 정렬은 이름순, 사용 빈도순, `sws_priority`순 중에서 고를 수 있습니다.

팝업

## 설정 페이지

| 섹션 | 내용 |
| --- | --- |
| 일반 | 테마, 언어, Console 옵션, 확장 프로그램에 허용된 호스트 |
| Provider | 프로필을 가져오는 곳 |
| 구성 파일 | 붙여넣거나 직접 작성한 구성(`~/.aws/config` 또는 AESR 형식) |
| 태그 | 프로필 태그에 대한 규칙 |
| 스크립트 | 모든 소스를 프로필로 변환하고 팝업을 구성하는 JavaScript |
| 실제 적용되는 설정 | 모든 소스와 스크립트를 거쳐 실제로 사용 중인 모든 프로필 |
| AI로 설정하기 | [AI 에이전트로 설정하기](https://yacchi.github.io/session-workspace/ko/ai.html) |
| 구성 동기화 | 설정을 이 기기에만 둘지, Chrome sync로 보낼지 |
| 조직 | 조직이 배포한 설정(조직 설정이 있을 때만 표시됩니다) |
| 진단 | 가져오기나 로그인에 실패했을 때의 상세 정보와 열려 있는 세션 목록 |

실제 적용되는 설정
