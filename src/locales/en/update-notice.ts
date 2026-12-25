export const updateNoticeCopyEn = {
  ready: (version: string) => `Version ${version} is ready.`,
  update: "Update",
  saveFirst: "Updating closes this page. Save your changes first.",
  check: "Check for updates",
  upToDate: "You have the latest version.",
  downloading: "Downloading a new version.",
  throttled: "Checked too often. Try again later.",
  failed: "Could not check for updates.",
};
export type UpdateNoticeCopy = typeof updateNoticeCopyEn;
