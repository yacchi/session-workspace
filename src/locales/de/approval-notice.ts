import type { ApprovalNoticeCopy } from "../../application/approval-notice-view";

export const approvalNoticeCopyDe: ApprovalNoticeCopy = {
  heading: "Melden Sie sich bei AWS an, um fortzufahren",
  pressed: "Ihre Aktion",
  profile: "Profil",
  role: "Rolle",
  account: "Konto",
  reasons: {
    "first-sign-in":
      "Dieser Browser hat sich noch nicht bei diesem IAM Identity Center angemeldet.",
    "not-kept":
      "Die Anmeldung wird nicht auf der Festplatte gespeichert. Ein Neustart, Neuladen oder Update des Browsers oder der Erweiterung entfernt sie.",
    required:
      "Um fortzufahren, ist für diese Aktion eine Anmeldung bei AWS erforderlich.",
  },
  approve: "Bei AWS genehmigen",
  cancel: "Abbrechen",
  invalid: "Dies ist kein Hinweis, den diese Erweiterung geöffnet hat.",
};
