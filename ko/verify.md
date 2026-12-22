# 설치한 버전 확인하기

## 왜 확인하나요

이 확장 프로그램은 AWS 로그인과 같은 브라우저 안에서 동작합니다. 감사하는 사람, 즉 본인이나 조직의 보안 담당자, 코드 검토를 맡긴 AI는 읽은 코드와 Chrome이 실행하는 코드가 같다는 것을 알아야 합니다. Chrome 웹 스토어에 게시한 모든 버전에는 [소스 저장소](https://github.com/yacchi/session-workspace)에 `v<버전>` 태그가 있고, 그 태그로 빌드한 파일이 [릴리스](https://github.com/yacchi/session-workspace/releases)에 있습니다. 설치된 파일을 이것과 비교할 수 있습니다.

## 알 수 있는 것과 알 수 없는 것

일치하면 다음을 알 수 있습니다.

- 태그가 소스 코드의 한 커밋을 가리킵니다.
- 그 저장소의 GitHub Actions 워크플로가 그 커밋에서 릴리스의 zip을 빌드했고, 그렇다는 서명된 기록(빌드의 출처)을 남겼습니다.
- Chrome이 설치한 파일의 내용이 그 빌드와 같습니다.

다음은 알 수 없습니다.

- 코드가 안전하다는 것. 안전한지는 코드를 읽거나 감사해서 확인합니다. 사용하는 라이브러리와 워크플로가 쓰는 Actions도 감사 대상입니다. Actions는 `.github/workflows/actions.lock`에 버전이 고정되어 있습니다.
- 빌드 도구, GitHub, Chrome 웹 스토어가 침해되지 않았다는 것. 확인하는 것은 각 부분이 서로 어긋나지 않는다는 점입니다.
- 이후 버전도 같다는 것. 설치하는 버전마다 확인하세요.

## 절차

### 1. 설치된 폴더 찾기

`chrome://extensions`를 열고 **개발자 모드**를 켠 뒤, 확장 프로그램의 **세부정보**에서 ID(`ebjgfmbkkbcpofhpjhhonahibpplednf`)와 버전을 확인합니다. Chrome은 설치한 파일을 프로필(프로필을 하나만 쓰면 `Default`) 아래에 버전 이름의 폴더로 보관합니다.

| OS | 폴더 |
| --- | --- |
| macOS | `~/Library/Application Support/Google/Chrome/Default/Extensions/<ID>/<버전>_0/` |
| Windows | `%LOCALAPPDATA%\Google\Chrome\User Data\Default\Extensions\<ID>\<버전>_0\` |
| Linux | `~/.config/google-chrome/Default/Extensions/<ID>/<버전>_0/` |

그 안의 `_metadata` 폴더는 Chrome의 것이며 비교에서 제외합니다.

### 2. 목록 내려받기

[릴리스 페이지](https://github.com/yacchi/session-workspace/releases)에서 자신의 버전(`v<버전>`) 릴리스를 열고 `FILES.sha256`과 `FILES.normalized.sha256`을 한 폴더에 내려받습니다. `FILES.sha256`에는 빌드의 파일마다 SHA-256과 경로가 한 줄씩 있습니다. `session-workspace-<버전>.zip`은 빌드 자체입니다. 출처도 확인하려면 이것도 내려받으세요.

### 3. 파일 비교하기

[Node.js](https://nodejs.org/)가 있으면 목록을 읽는 작은 스크립트 두 개를 내려받아(소스 저장소에 있으므로 먼저 읽어 볼 수 있습니다) `FILES.sha256`이 있는 폴더에서 실행합니다.

```sh
curl -O https://raw.githubusercontent.com/yacchi/session-workspace/main/scripts/file-hashes.mjs
curl -O https://raw.githubusercontent.com/yacchi/session-workspace/main/scripts/verify-installed.mjs
node verify-installed.mjs <확장 프로그램 폴더> FILES.sha256
```

스크립트는 `EQUIVALENT`, `MISMATCH`, `MISSING`, `EXTRA`인 파일을 하나씩 나열하고 개수를 보여 주며, 다르거나 빠지거나 남는 파일이 없을 때만 `OK`로 끝나고 종료 코드가 0이 됩니다. Chrome 웹 스토어는 게시할 때 일부 파일을 다시 인코딩합니다. JSON은 다시 정렬되고, PNG 아이콘은 다시 압축되며, `manifest.json`에는 `key`와 `update_url`이 추가됩니다. 스크립트는 내용이 같을 때만 이것들을 `EQUIVALENT`로 받아들이고, 그 밖의 차이는 받아들이지 않습니다.

Node.js가 없는 macOS나 Linux에서는 `shasum`으로 같은 목록을 확인할 수 있습니다. 스토어가 다시 인코딩한 파일은 `FAILED`로 나오지만, 나머지 파일은 모두 `OK`여야 합니다. 목록에 없는 파일은 알려 주지 않습니다.

```sh
cd <확장 프로그램 폴더>
shasum -a 256 -c /path/to/FILES.sha256
```

스토어가 다시 인코딩하는 것은 JSON 파일(`manifest.json`과 `_locales/*/messages.json`)과 `icons/`의 PNG 파일입니다.

### 4. 빌드의 출처 확인하기

[GitHub CLI](https://cli.github.com/)로 zip을 출처 기록과 대조합니다.

```sh
gh attestation verify session-workspace-<버전>.zip -R yacchi/session-workspace
```

zip이 `yacchi/session-workspace`의 `release` 워크플로로 빌드되었음을 확인해 줍니다. 이 기록은 zip만 보증합니다. 비교한 목록과 연결하려면 zip을 빈 폴더에 풀고 `node verify-installed.mjs <그 폴더> FILES.sha256`을 실행해 `OK`로 끝나는지 확인하세요.

릴리스에는 출처 기록이 `session-workspace-<버전>.zip.intoto.jsonl` 파일로도 들어 있습니다. GitHub에서 기록을 가져오는 대신 이 파일로 확인하려면 zip과 같은 폴더에 다운로드한 뒤 실행하세요.

```sh
gh attestation verify session-workspace-<버전>.zip -R yacchi/session-workspace \
  --bundle session-workspace-<버전>.zip.intoto.jsonl
```

### 5. 직접 빌드하기

빌드는 재현됩니다. 같은 커밋에서는 같은 파일이 만들어집니다. 태그를 빌드하고 `dist/`를 `FILES.sha256`과 비교하는 명령은 [README](https://github.com/yacchi/session-workspace#verifying-a-release)에 있습니다.
