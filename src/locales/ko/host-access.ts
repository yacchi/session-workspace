import type { HostAccessCopy } from "../en/host-access";

export const hostAccessCopyKo: HostAccessCopy = {
  title: "허용된 액세스",
  intro:
    "Chrome이 이 확장 프로그램에 허용한 호스트입니다. 나중에 허용한 호스트에는 이를 사용하는 Provider가 표시되며, 어떤 Provider도 사용하지 않는 호스트는 제거할 수 있습니다.",
  installTime: "설치할 때 허용",
  optional: "나중에 허용",
  hostHeader: "호스트",
  purposeHeader: "용도",
  usedByHeader: "사용하는 Provider",
  unused: "사용하지 않음",
  remove: "제거",
  none: "없음",
  unreadable: "허용된 액세스를 읽을 수 없습니다.",
  purpose: {
    console:
      "Console에서의 역할 전환, 세션 목록 읽기, Console 탭에서 동작하는 기능",
    signin: "Console 로그인(federation)과 로그인 페이지",
    sessionChooser: "멀티 세션의 세션 선택 페이지",
    switchRole: "Switch Role 페이지",
    s3Object: "설정 파일 가져오기(S3)",
    s3RegionProbe:
      "이전 버전에서 버킷의 리전을 찾는 데 사용했으며, 지금은 사용하지 않음",
    sts: "역할 체인의 AssumeRole(STS)",
    stsGlobal: "리전 STS에 연결할 수 없을 때의 대체 경로(글로벌 STS)",
    portal: "액세스 포털 세션에서 역할 자격 증명 빌리기",
    oidc: "OIDC 방식으로 로그인",
    ssoPortal: "OIDC 방식으로 계정, 역할, 자격 증명 가져오기",
    loopback: "OIDC 로그인 리디렉션 수신과 네이티브 로컬 서비스",
  },
};
