# Provider

Provider는 프로필의 출처입니다. 설정 페이지의 **Provider**에서 추가합니다. 활성화된 모든 Provider는 수동 구성과 합쳐진 뒤 [스크립트](https://yacchi.github.io/session-workspace/ko/customize.html)를 거쳐 실제 적용되는 설정이 됩니다.

| 종류 | 읽는 대상 | 로그인 |
| --- | --- | --- |
| [IAM Identity Center](https://yacchi.github.io/session-workspace/ko/providers.html#identity-center) | 사용자에게 할당된 계정과 역할, S3 객체, 또는 둘 다 | 액세스 포털 세션을 빌려 쓰거나 OIDC |
| [네이티브 로컬 서비스](https://yacchi.github.io/session-workspace/ko/providers.html#native-local-service) | 127.0.0.1의 엔드포인트 | 없음 |
| [AWS 프로젝트(Builder ID)](https://yacchi.github.io/session-workspace/ko/providers.html#aws-projects-builder-id) | 이 브라우저에 로그인되어 있는 프로젝트 | 토큰 없음 |

## Provider 목록

**Provider** 페이지의 목록 위에는 **모두 가져오기**와 **Provider 추가**가 있습니다. 목록 아래의 **Provider 설정**에는 두 가지 설정이 있습니다.

- **열려 있는 IAM Identity Center 포털 감지**(`detect_open_portals`): 아직 설정하지 않은 IAM Identity Center 포털이 탭에 열려 있으면 도구 모음 아이콘의 배지와 팝업의 한 줄로 Provider로 추가하도록 안내합니다. **추가**를 누르면 sso-session 이름을 확인하고, 저장과 연결을 한 번에 합니다. **추가 안 함**를 누르면 그 포털의 안내를 닫습니다.
- **목록을 다시 가져오기까지의 시간(분)**(`provider_cache_max_age_minutes`): [Provider를 다시 가져오는 때](https://yacchi.github.io/session-workspace/ko/settings.html#cache)를 참고하세요.

Provider 목록

S3 객체나 로컬 서비스에 무엇을 두면 되는지는 [S3나 로컬 서비스에 무엇을 둘까](https://yacchi.github.io/session-workspace/ko/providers.html#what-to-publish)를 참조하세요.

확장 프로그램은 호스트가 필요한 Provider를 저장하거나 연결할 때에만 Chrome에 해당 호스트 권한을 요청합니다. 호스트 목록과 각각의 용도는 [README](https://github.com/yacchi/session-workspace#network-access-and-permissions)에 있습니다.

## IAM Identity Center {#identity-center}

### 설정

IAM Identity Center Provider 추가

**종류**에서 **IAM Identity Center**를 선택하고 다음을 입력합니다.

- **이름**: 목록에 표시되는 이름. Provider의 이름을 바꿔도 인증과 가져온 데이터는 유지됩니다.
- **sso-session**: 수동 구성의 `[sso-session …]` 섹션 중에서 선택합니다. 시작 URL(`sso_start_url`)과 리전(`sso_region`)이 여기서 정해집니다. 바꾸려면 수동 구성을 수정하세요.
- **연결 방식**: **포털 세션(기본값)** 또는 **OIDC**. 아래를 참고하세요.
- **데이터 소스**: **Identity Center API(계정 및 역할)**, **S3 객체**, 또는 둘 다. 둘 다 선택하면 스크립트가 이 Provider로부터 두 개의 소스를 받습니다.
- **S3 URI**: **S3 객체**를 선택했을 때만 사용합니다. `s3://<bucket>/<key>` 또는 `https://<bucket>.s3.<region>.amazonaws.com/<key>`.
- **버킷 리전**: **S3 객체**를 선택했을 때만 사용합니다. 잘못된 리전으로 저장하려 하면 확장 프로그램이 버킷이 있는 리전을 알려 주고 저장하지 않습니다.
- **계정 ID**·**권한 세트**: **S3 객체**를 쓸 때만 지정합니다. 객체를 읽는 역할의 계정과 권한 세트입니다. 권한 세트에는 패턴을 쓸 수 있습니다([권한 세트 패턴](https://yacchi.github.io/session-workspace/ko/providers.html#permission-set-patterns) 참고).

Provider의 상세 화면에서 시작 URL은 AWS 액세스 포털로 연결되는 링크입니다.

### S3 URL {#s3-url}

**S3 URL**은 `s3://<버킷>/<키>` 또는 `https://<버킷>.s3.<리전>.amazonaws.com/<키>` 형식으로 입력합니다. 저장하면 Chrome은 그 버킷의 호스트에 대한 접근만 요청합니다. 리전의 기본값은 sso-session의 `sso_region`이며, URL에 리전이 들어 있으면 그 값을 씁니다.

키에는 로그인한 사용자의 값으로 바뀌는 변수를 쓸 수 있습니다. 가져올 때마다 바뀝니다.

| 변수 | 바뀌는 값 |
| --- | --- |
| `{sso_user_name}` | IAM Identity Center 사용자 이름 |
| `{sso_email}` | 사용자의 이메일 주소 |
| `{sso_attr:<키>}` | IAM Identity Center에서 사용자에게 붙은 속성의 값 |

예: `users/{sso_user_name}/roles.ini`. 다른 변수는 쓸 수 없습니다. 값이 비어 있거나 `/`, `{`, `}`, `*`, `?`가 들어 있으면 객체를 가져오지 않습니다.

### 권한 세트 패턴 {#permission-set-patterns}

S3 객체는 지정한 계정의 권한 세트 역할로 읽습니다(sso-session의 `sws_s3_account_id`와 `sws_s3_role_name`). 권한 세트는 패턴으로 적습니다.

- `*`는 임의의 문자열과 일치합니다.
- 쉼표로 구분해 최대 8개까지 나열할 수 있습니다.
- 왼쪽부터 차례로 확인해, 내게 할당된 권한 세트 중 정확히 1개와 일치한 첫 패턴을 씁니다. 일치하는 것이 없는 패턴은 건너뜁니다.
- 일치하는 권한 세트가 여럿인 패턴을 만나면 모호하므로 S3 객체를 가져오지 않습니다. 패턴을 좁혀 주세요.
- 어느 패턴에도 일치하지 않을 때도 가져오지 않습니다. 화면에는 할당된 권한 세트가 표시됩니다.

### 권한 세트마다 S3 URL 따로 지정 {#s3-url-per-permission-set}

개인 권한 세트와 그룹 권한 세트가 서로 다른 객체를 읽게 하려면 Provider 편집 화면에서 **권한 세트마다 S3 URL을 따로 지정** 항목을 켜고 권한 세트마다 한 행씩 입력하세요. 설정 파일에서는 `sws_s3_role_name`의 패턴과 같은 순서로 `sws_s3_url`에 URL을 쉼표로 구분해 적습니다.

```ini
sws_s3_role_name = User*, GroupDev
sws_s3_url = s3://example-bucket/users/{sso_user_name}/roles.ini, s3://example-bucket/groups/dev/roles.ini
```

- 사용된 패턴과 짝이 되는 URL만 읽습니다. 읽을 수 없으면 가져오기가 실패하며 다른 URL은 시도하지 않습니다.
- URL은 하나만 쓰거나 패턴과 같은 수만큼 씁니다. 모두 같은 버킷과 리전을 사용해야 합니다.
- 이 설정은 읽을 파일을 고를 뿐 접근을 제한하지 않습니다. 누가 읽을 수 있는지는 권한 세트 정책이나 버킷 정책으로 제한하세요.
- 여러 URL을 사용하기 전에 모든 브라우저의 확장 프로그램을 0.4.1 이상으로 업데이트하세요. 이전 버전은 이러한 Provider를 읽지 못하며, `organization.json`에 들어 있으면 파일 전체를 거부합니다.

### 설정 파일의 키 {#ini-keys}

수동 설정의 `[sso-session …]` 섹션에 다음 키를 적어 Provider를 설정합니다. 이 중 하나라도 있는 섹션을 붙여 넣으면 **Provider** 목록에 연결 대기 상태로 표시됩니다.

```ini
[sso-session corp]
sso_start_url = https://ssoins-example000000000.portal.us-east-1.app.aws
sso_region = us-east-1
sws_sources = s3
sws_s3_account_id = 111122223333
sws_s3_role_name = User*, GroupDev
sws_s3_url = s3://example-bucket/users/{sso_user_name}/roles.ini, s3://example-bucket/groups/dev/roles.ini
```

| 키 | 의미 |
| --- | --- |
| `sws_sources` | 읽을 대상: `identity-center`, `s3` 또는 쉼표로 구분한 둘 다. 생략하면 S3 URL이 있을 때는 둘 다, 없으면 `identity-center`만 읽습니다 |
| `sws_s3_url` | S3 URL. 권한 세트 패턴마다 하나씩 적을 수도 있습니다 |
| `sws_s3_region` | 버킷의 리전. `sso_region`과 다르고 URL에도 없을 때만 필요합니다 |
| `sws_s3_account_id` | 객체를 읽는 역할의 계정 |
| `sws_s3_role_name` | 쉼표로 구분한 권한 세트 패턴 |
| `sws_tags` | 이 Provider의 모든 프로필에 붙일 태그 |

### 포털 세션(기본값) {#portal-session}

확장 프로그램은 브라우저에 이미 있는 AWS 액세스 포털 세션을 사용합니다. OIDC 클라이언트를 등록하지 않고, 토큰이나 자격 증명도 저장하지 않습니다. 역할 자격 증명은 사용할 때마다 새로 가져옵니다.

- 시작 URL은 app.aws 형식이어야 합니다. `https://ssoins-….portal.<region>.app.aws`. `~/.aws/config`의 `sso_start_url` 또는 IAM Identity Center 콘솔에서 확인할 수 있습니다. 시작 URL이 `awsapps.com`이라면 OIDC를 사용하세요.
- **Connect**는 포털 호스트에 대한 권한을 한 번 요청합니다.
- 사용자가 시작한 동작(**Connect**, 역할 클릭, **Fetch**)에서 포털 세션이 없는 것을 발견하면, 작은 창에서 액세스 포털이 열립니다. 로그인하면 창이 자동으로 닫히고 동작이 이어집니다.
- 타이머로 실행되는 새로 고침은 이 창을 열지 않습니다.
- 설정 페이지에는 포털 세션의 남은 시간이 표시되며, 세션이 곧 만료될 때는 팝업에도 표시됩니다.
- 포털 자체의 API가 예상대로 응답하지 않으면, 설정 페이지에서 일시적으로 OIDC로 전환하는 옵션이 나옵니다. 어느 방향으로 전환할지는 항상 사용자가 정합니다.

외부 SAML ID 공급자를 쓰는 경우, app.aws 포털은 IdP에 ACS URL `https://<region>.sso.signin.aws/platform/saml/acs/…`를 보냅니다. IdP의 SAML 애플리케이션에 `https://<region>.signin.aws.amazon.com/platform/saml/acs/…`만 등록되어 있으면, IdP에서 인증을 마친 뒤 AWS가 로그인을 거부합니다. IdP 쪽에 해당 ACS URL을 추가하거나, `awsapps.com` 시작 URL과 OIDC를 사용하세요.

### OIDC {#oidc}

1. 설정 페이지에서 **Connect**를 클릭합니다. 처음에는 Chrome이 S3 및 IAM Identity Center 호스트와, 로그인 리디렉션을 받기 위한 `http://127.0.0.1/*`에 대한 권한을 묻습니다. 수락하세요.
2. 작은 창에서 AWS 로그인이 열립니다. 로그인한 뒤 접근을 허용하거나, 창을 닫아 취소합니다.
3. 설정 페이지에 결과가 표시됩니다. **Fetch**를 클릭합니다.

확장 프로그램은 클라이언트 등록 정보와 약 한 시간 동안 유효한 액세스 토큰만 세션 메모리에 보관하며, 리프레시 토큰은 보관하지 않습니다. 토큰이 만료되면 사용자가 시작하는 다음 동작에서 승인 창이 열립니다. IAM Identity Center나 IdP 로그인이 아직 유효하면 창이 자동으로 닫히고 동작이 이어집니다. 타이머로 실행되는 새로 고침은 이 창을 열지 않습니다.

### 문제 해결

설정 페이지의 **진단**에는 각 요청의 엔드포인트, 상태, 소요 시간과, 가져온 구성이 거부된 이유가 표시됩니다. 확장 프로그램 밖에서 이 체인을 시험하려면 [소스 코드](https://github.com/yacchi/session-workspace)의 `scripts/probe-identity-center.ts`를 사용하세요.

## 네이티브 로컬 서비스

네이티브 로컬 서비스 Provider 추가

직접 만든 도구(예: `aws sso login`과 작은 로컬 서비스)가 구성을 관리할 때 사용합니다.

1. **Provider**에서 **네이티브 로컬 서비스**를 선택하고 URL을 입력합니다.
2. **저장 후 연결**을 클릭하고, **Connect**(Chrome이 `http://127.0.0.1/*`를 요청합니다), **Fetch** 순서로 클릭합니다.

엔드포인트는 다음 조건을 만족해야 합니다.

- 정확히 `http://127.0.0.1:<port>/<path>` 형태이며, `GET`만 지원하고 리디렉션은 없음
- 구성을 담은 `200`, 또는 변경이 없을 때 `304`
- UTF-8이며, Content-Type이 `text/plain`, `text/ini`, `text/x-ini`, `application/x-ini`, `application/json` 중 하나
- 선택적으로 리비전 헤더 `x-arw-revision: <token>`

완성된 INI를 반환해도 되고, 스크립트가 프로필로 바꿔 줄 수 있는 어떤 데이터를 반환해도 됩니다.

## S3나 로컬 서비스에 올릴 내용 {#what-to-publish}

### `~/.aws/config`와 같은 INI

가장 간단한 방법은 AWS 공유 구성 파일(`~/.aws/config`) 형식의 INI를 게시하는 것입니다. 수동 구성에 붙여 넣을 수 있는 것과 같은 형식이며, 스크립트가 필요 없습니다.

```ini
[profile prod-readonly]
role_arn = arn:aws:iam::111122223333:role/ReadOnly
source_profile = corp-identity
color = d13212
sws_tags = prod
```

프로필은 수동 구성 같은 다른 소스에서 정의된 `source_profile`을 지정할 수 있습니다. 모든 소스는 함께 스크립트를 거칩니다.

- UTF-8, 최대 4 MiB.
- S3는 객체의 Content-Type으로 `text/plain`, `text/ini`, `text/x-ini`, `application/x-ini`, `application/json`, `application/octet-stream` / `binary/octet-stream`(타입 없이 업로드할 때 S3가 설정하는 값)을 받아들입니다. 예: `aws s3 cp aws-config.ini s3://example-bucket/aws-config.ini`.
- 로컬 서비스는 `text/plain`, `text/ini`, `text/x-ini`, `application/x-ini`, `application/json` 중 하나로 응답해야 합니다. `application/octet-stream`은 받아들여지지 않습니다.

### 그 밖의 형식(스크립트가 읽음)

확장 프로그램이 INI로 읽을 수 없는 내용은 [스크립트](https://yacchi.github.io/session-workspace/ko/customize.html#the-script)에 넘어갑니다. `parseSource(source)`를 선언하고 프로필을 반환하세요. `source.text`에 내용이 들어 있고, `source.kind`와 `source.identity`가 출처를 알려 줍니다(bucket과 key가 있는 `s3`, 또는 엔드포인트가 있는 `loopback`).

다음과 같은 JSON이라면:

```json
{ "roles": [
  { "name": "prod-admin", "arn": "arn:aws:iam::111122223333:role/Administrator" }
] }
```

스크립트에 이렇게 추가합니다.

```js
function parseSource(source) {
  if (source.kind !== "s3" || source.identity.key !== "roles.json") return null;
  return JSON.parse(source.text).roles.map((role) => ({
    name: role.name,
    values: { role_arn: role.arn, source_profile: "corp-identity" },
  }));
}
```

자신의 것이 아닌 내용에는 `null`을 반환하세요. 저장하기 전에 **저장하지 않고 실행해 보기**를 눌러 결과를 확인할 수 있습니다.

### 최소한의 로컬 서비스

127.0.0.1에서 HTTP로 파일을 제공하는 프로그램이면 무엇이든 됩니다. 예를 들어 Python을 쓰면:

```sh
mkdir -p ~/aws-profiles && cp aws-config.ini ~/aws-profiles/config.txt
python3 -m http.server 8080 --bind 127.0.0.1 --directory ~/aws-profiles
```

그런 다음 `http://127.0.0.1:8080/config.txt`를 URL로 사용하세요. 파일 이름은 `.txt`로 합니다. Python은 `.txt`를 `text/plain`으로 제공하지만 `.ini`는 `application/octet-stream`으로 제공하며, 로컬 서비스는 이를 사용할 수 없습니다.

## AWS 프로젝트(Builder ID)

AWS 프로젝트 Provider 추가

INI를 작성하지 않고, Builder ID로 로그인한 프로젝트를 프로필로 바꿉니다.

1. **Provider**에서 **AWS 프로젝트(Builder ID)**를 선택합니다.
2. **저장 후 연결**을 클릭합니다. 프로젝트를 바로 한 번 가져옵니다.

- 토큰을 보관하지 않습니다. 브라우저의 AWS 로그인 상태로 `https://signin.aws.amazon.com/sessions/v1/connected-accounts`를 읽습니다.
- 각 프로젝트는 `aws_account_id`, `role_name`, `aws_account_name`, `sws_source = projects`를 가진 프로필이 됩니다. 다른 프로필은 `source_profile`로 그중 하나에 연결할 수 있습니다.
- 로그인되어 있지 않으면 Provider에 `https://settings.aws.com/projects`로 가는 **로그인** 링크가 표시되고, 팝업의 상태 줄에 로그아웃 상태라고 나옵니다. 가장 최근에 가져온 프로젝트는 다음 가져오기가 성공할 때까지 유지됩니다.
