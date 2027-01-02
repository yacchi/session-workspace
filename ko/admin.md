# 관리자용: 조직 설정

이 페이지는 기계 번역입니다. 영어판이 기준입니다.

조직은 모든 구성원에게 같은 초기 설정(설정, 태그 규칙, 프로바이더, 스크립트)을 배포할 수 있습니다. 일부는 고정해서 구성원이 바꾸지 못하게 할 수도 있습니다. 설정은 한 AWS 계정의 S3 버킷에 두는 JSON 파일 `organization.json` 하나입니다. 구성원에게는 그 위치만 알려 주면 됩니다.

## 동작 방식

1. **입구.** 네 가지 값이 확장 프로그램에 찾을 위치를 알려 줍니다. IAM Identity Center 시작 URL, 그 리전, 버킷을 소유한 계정, 구성원이 쓰는 권한 세트 이름(쉼표로 구분, `*`는 임의의 문자열, 최대 8개)입니다. [설정 링크](https://yacchi.github.io/session-workspace/ko/setup-link.html), Chrome 관리 정책, AWS 구성 파일의 줄 중 하나로 배포합니다.
2. **버킷.** 확장 프로그램은 그 계정의 버킷 `session-workspace-<계정 ID>-<리전>-an`에서 `organization.json`을 읽습니다. 구성원 자신의 권한 세트로 IAM Identity Center에 로그인해 읽으며, 버킷이 해당 계정 소유인지 확인합니다.
3. **문서.** `organization.json`에는 설정, 태그 규칙, 프로바이더, 스크립트를 씁니다. 설정은 항목마다 `recommended`(구성원이 바꿀 수 있음) 또는 `fixed`(바꿀 수 없음) 중 하나입니다. 스크립트는 예외로, 각 구성원이 스크립트 편집기에서 채택하기 전에는 실행되지 않습니다.
4. **확인은 한 번.** 버킷에서 읽은 문서를 처음 적용하기 전에 구성원에게 한 번 확인을 받습니다. Chrome 관리 정책으로 전달한 문서는 확인 없이 적용됩니다.

## 값 만들기

[설정 링크 만들기](https://yacchi.github.io/session-workspace/ko/setup-link.html)에 네 가지 값을 넣으면 설정 링크, 관리 정책 JSON, 구성 파일 줄, `organization.json` 뼈대가 나옵니다. 계산은 모두 브라우저 안에서 이루어집니다.

## 1. 버킷 만들기

버킷은 계정 리전 네임스페이스에 만듭니다. 이름이 해당 계정용으로 예약됩니다. `us-east-1`에서는 `--create-bucket-configuration`을 생략합니다. 퍼블릭 액세스 차단은 켜 둡니다.

```bash
aws s3api create-bucket \
    --bucket session-workspace-210987654321-ap-northeast-1-an \
    --bucket-namespace account-regional \
    --region ap-northeast-1 \
    --create-bucket-configuration LocationConstraint=ap-northeast-1

aws s3 cp organization.json s3://session-workspace-210987654321-ap-northeast-1-an/organization.json
```

구성원은 권한 세트를 통해 파일을 읽습니다. 권한 세트(의 인라인 정책)에 이 문서의 읽기 권한만 부여하세요.

```json
{
    "Version": "2012-10-17",
    "Statement": [
        {
            "Effect": "Allow",
            "Action": "s3:GetObject",
            "Resource": "arn:aws:s3:::session-workspace-210987654321-ap-northeast-1-an/organization.json"
        }
    ]
}
```

이미 있는 버킷을 사용하려면 [설정 링크](https://yacchi.github.io/session-workspace/ko/setup-link.html)를 만들 때 설정 파일의 S3 URL을 지정합니다. 멤버의 권한 세트에 해당 객체의 `s3:GetObject`를 허용하세요. 브라우저 정책과 AWS 설정 파일은 기본 버킷만 사용할 수 있습니다.

## 2. organization.json 쓰기

파일은 버킷 최상위에 이 이름 그대로 업로드합니다. recommended와 fixed 설정을 하나씩 넣은 작은 예시입니다.

```json
{
    "version": 1,
    "settings": {
        "sameAccountEntry": {
            "strength": "recommended",
            "value": "ask"
        },
        "providerCacheMaxAgeMinutes": {
            "strength": "fixed",
            "value": 30
        }
    }
}
```

조직 설정을 적용하면 조직의 Provider도 같은 동작으로 연결됩니다. Provider의 `awsDeployment`에서 `method`는 생략할 수 있으며, 생략하면 `portal-session`이 됩니다. OIDC를 쓰는 Provider에만 `"method": "oidc"`를 씁니다. 다음은 `organization.json`의 `providers` 요소 하나입니다.

```json
{
    "id": "org-data",
    "strength": "fixed",
    "kind": "s3",
    "name": "Organization",
    "sources": ["s3"],
    "region": "ap-northeast-1",
    "bucket": "session-workspace-210987654321-ap-northeast-1-an",
    "key": "profiles.ini",
    "awsDeployment": {
        "kind": "identity-center",
        "startUrl": "https://ssoins-example000000000.portal.ap-northeast-1.app.aws",
        "oidcRegion": "ap-northeast-1"
    },
    "fetchIdentity": null
}
```

프로바이더, 태그 규칙, 스크립트도 같은 파일에 씁니다. [프로바이더](https://yacchi.github.io/session-workspace/ko/providers.html)와 [목록 다듬기](https://yacchi.github.io/session-workspace/ko/customize.html) 페이지를 참고하세요. `policy` 키는 쓰지 마세요. 예약된 키이며, 그 안에 확장 프로그램이 모르는 키가 있으면 구성원에게 업데이트를 요청합니다.

## 3. 구성원에게 입구 전달하기

아래 중 하나를 고르세요. 모두 같은 곳으로 이어집니다.

### 설정 링크

[설정 링크 만들기](https://yacchi.github.io/session-workspace/ko/setup-link.html)에서 만든 링크를 보냅니다. 구성원은 링크를 열어 승인합니다. 링크를 열 수 없으면 확장 프로그램의 **옵션 → 조직**에 붙여 넣습니다. 모두 같은 링크를 쓸 수 있습니다.

### AWS 구성 파일

`~/.aws/config`에 다음과 같은 섹션을 추가합니다. `sws_s3_url`, `sws_s3_region`, `sws_s3_profile`은 쓰지 않습니다. 구성원이 해당 IAM Identity Center 프로바이더에 연결하면 조직 설정을 적용하는 버튼이 나타납니다.

```ini
[sso-session org]
sso_start_url = https://d-1234567890.awsapps.com/start
sso_region = ap-northeast-1
sws_s3_account_id = 210987654321
sws_s3_role_name = SessionWorkspaceReader
```

### Chrome 관리 정책

관리 정책은 구성원이 제거할 수 없습니다. 확장 프로그램은 정책 키 `organizationLocation`(설정 링크와 같은 네 가지 값을 가진 객체)을 읽습니다. 문서 자체를 JSON 문자열로 전달하는 `organizationDocument`도 쓸 수 있습니다. 확장 프로그램 ID는 `ebjgfmbkkbcpofhpjhhonahibpplednf`입니다.

#### Google 관리 콘솔

**기기 → Chrome → 앱 및 확장 프로그램**에서 확장 프로그램을 선택하고 **확장 프로그램 정책**에 다음을 붙여 넣습니다.

```json
{
    "organizationLocation": {
        "Value": {
            "sso_start_url": "https://d-1234567890.awsapps.com/start",
            "sso_region": "ap-northeast-1",
            "sso_account_id": "210987654321",
            "sso_role_name": "SessionWorkspaceReader"
        }
    }
}
```

#### Windows 및 Intune

확장 프로그램의 `3rdparty` 정책 경로에 값을 씁니다. `.reg` 파일, 그룹 정책 기본 설정, Intune PowerShell 스크립트 등 레지스트리에 쓸 수 있는 방법이면 무엇이든 됩니다.

```text
Windows Registry Editor Version 5.00

[HKEY_LOCAL_MACHINE\SOFTWARE\Policies\Google\Chrome\3rdparty\extensions\ebjgfmbkkbcpofhpjhhonahibpplednf\policy\organizationLocation]
"sso_start_url"="https://d-1234567890.awsapps.com/start"
"sso_region"="ap-northeast-1"
"sso_account_id"="210987654321"
"sso_role_name"="SessionWorkspaceReader"
```

#### macOS

MDM으로 구성 프로파일을 배포합니다. 페이로드 유형은 확장 프로그램의 관리 환경설정 도메인입니다.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>PayloadType</key>
    <string>Configuration</string>
    <key>PayloadVersion</key>
    <integer>1</integer>
    <key>PayloadIdentifier</key>
    <string>com.example.session-workspace</string>
    <key>PayloadUUID</key>
    <string>00000000-0000-0000-0000-000000000001</string>
    <key>PayloadDisplayName</key>
    <string>Session Workspace for AWS</string>
    <key>PayloadContent</key>
    <array>
        <dict>
            <key>PayloadType</key>
            <string>com.google.Chrome.extensions.ebjgfmbkkbcpofhpjhhonahibpplednf</string>
            <key>PayloadVersion</key>
            <integer>1</integer>
            <key>PayloadIdentifier</key>
            <string>com.example.session-workspace.chrome</string>
            <key>PayloadUUID</key>
            <string>00000000-0000-0000-0000-000000000002</string>
            <key>organizationLocation</key>
            <dict>
                <key>sso_start_url</key>
                <string>https://d-1234567890.awsapps.com/start</string>
                <key>sso_region</key>
                <string>ap-northeast-1</string>
                <key>sso_account_id</key>
                <string>210987654321</string>
                <key>sso_role_name</key>
                <string>SessionWorkspaceReader</string>
            </dict>
        </dict>
    </array>
</dict>
</plist>
```

식별자와 UUID는 직접 사용하는 값으로 바꾸세요.

## 구성원에게 보이는 것 {#member-view}

입구가 어떤 방식으로 오든 구성원이 IAM Identity Center에 로그인하면 확장 프로그램이 문서를 읽습니다. 처음에는 값 목록이 표시되고, 구성원이 한 번 확인하면 적용됩니다. 이후 **Fixed** 값은 바꿀 수 없고 **Recommended** 값은 바꿀 수 있습니다. 입구를 관리 정책으로 배포하면 구성원은 아무것도 입력하지 않으며 입구를 제거할 수도 없습니다. 권한 세트가 패턴과 맞지 않거나 문서를 찾지 못하면 설정 페이지의 조직 영역에 표시됩니다.

위의 계정 ID, 시작 URL, 권한 세트 이름은 예시 값입니다.

### 편집 페이지와의 연동 {#editor-screens}

[조직 설정 만들기](https://yacchi.github.io/session-workspace/ko/organization.html) 페이지는 0.7.0 이상의 확장 프로그램에 다음 두 가지를 요청할 수 있습니다. 둘 다 확장 프로그램의 화면이 열리며, 내 설정은 바뀌지 않습니다.

- **설정 전달.** 페이지에 전달할 내용을 먼저 모두 보여 주고, 버튼을 눌렀을 때만 전달합니다. 스크립트, 직접 작성한 설정 파일, 역할 목록, 로그인 정보는 포함하지 않습니다. 페이지는 받은 내용을 브라우저 안에서만 사용하며 보내거나 저장하지 않습니다.
- **초안 미리 보기.** 초안을 적용하면 내 역할의 색과 표시가 어떻게 바뀌는지 보여 줍니다. 역할 목록은 페이지에 전달하지 않습니다.
