export const RELEASE_TAG_URL =
  "https://github.com/yacchi/session-workspace/releases/tag/";

export const releaseUrl = (version: string): string =>
  `${RELEASE_TAG_URL}v${encodeURIComponent(version)}`;
