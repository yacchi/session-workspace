import type { ApprovalNoticeCopy } from "../../application/approval-notice-view";

export const approvalNoticeCopyEn: ApprovalNoticeCopy = {
  heading: "Sign in to AWS to continue",
  pressed: "You pressed",
  profile: "Profile",
  role: "Role",
  account: "Account",
  reasons: {
    "first-sign-in":
      "This browser has not signed in to this IAM Identity Center yet.",
    "not-kept":
      "The sign-in is not saved to disk. Restarting, reloading or updating the browser or the extension removes it.",
    required: "This action needs a sign-in on AWS to continue.",
  },
  approve: "Approve on AWS",
  cancel: "Cancel",
  invalid: "This is not a notice this extension opened.",
};
