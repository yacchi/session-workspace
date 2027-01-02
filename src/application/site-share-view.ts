import type { Locale } from "../domain/locale";
import {
  exportedDocument,
  exportOrganizationSettings,
  type OrganizationExport,
  type OrganizationExportPart,
} from "../domain/organization-export";
import type { ProviderIntegrationSettings } from "../domain/provider-integration";
import type { UiSettings } from "../domain/ui-settings";
import { createGuideLink, GUIDE_BASE_URL } from "./guide-link";
import { organizationCopy } from "./organization-copy";
import { createOrganizationReviewView } from "./organization-review-view";
import {
  buttonOf,
  closeButtonOf,
  flowSection,
  secondaryButtonOf,
  type OrganizationFlowView,
} from "./organization-setup-view";

export interface SharePorts {
  isPending(): Promise<boolean>;
  readSettings(): Promise<{
    ui: UiSettings;
    providers: ProviderIntegrationSettings;
  } | null>;
  approve(document: string): Promise<boolean>;
  decline(): Promise<boolean>;
  close(): void;
}

export const createSiteShareView = (options: {
  locale: Locale;
  ports: SharePorts;
}): OrganizationFlowView => {
  const { locale, ports } = options;
  const copy = organizationCopy(locale);
  const text = copy.site;
  let stopped = false;
  let exported: OrganizationExport | null = null;
  let shown = "";

  const root = flowSection({
    id: "site-share",
    title: text.shareTitle,
    guide: createGuideLink(locale, "admin#member-view").element,
  });
  const message = document.createElement("p");
  message.id = "site-share-message";
  message.setAttribute("role", "status");
  message.hidden = true;

  const body = document.createElement("div");
  body.id = "site-share-body";
  const intro = document.createElement("p");
  intro.className = "options-intro";
  intro.textContent = text.shareIntro(GUIDE_BASE_URL);

  const choices = document.createElement("fieldset");
  choices.className = "options-fieldset";
  const legend = document.createElement("legend");
  legend.textContent = text.shareParts;
  choices.append(legend);
  const boxes = new Map<OrganizationExportPart, HTMLInputElement>();
  for (const [part, label] of [
    ["settings", copy.settingsHeading],
    ["tagRules", copy.tagRulesHeading],
    ["providers", copy.providersHeading],
  ] as const) {
    const field = document.createElement("div");
    field.className = "options-check";
    const caption = document.createElement("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.id = `site-share-${part}`;
    box.checked = true;
    box.addEventListener("change", () => {
      paint();
    });
    const name = document.createElement("span");
    name.textContent = label;
    caption.append(box, name);
    field.append(caption);
    choices.append(field);
    boxes.set(part, box);
  }

  const leftOut = document.createElement("p");
  leftOut.id = "site-share-left-out";
  const review = createOrganizationReviewView({ locale, intro: false });
  const contentHeading = document.createElement("h3");
  contentHeading.textContent = text.shareContent;
  const content = document.createElement("pre");
  content.id = "site-share-content";
  content.className = "organization-review-script";
  const actions = document.createElement("div");
  actions.className = "options-actions";
  const approve = buttonOf("share-approve", text.shareApprove);
  const cancel = secondaryButtonOf("share-cancel", copy.setup.cancel);
  actions.append(approve, cancel);
  body.append(
    intro,
    choices,
    leftOut,
    review.element,
    contentHeading,
    content,
    actions,
  );
  root.append(message);

  const paint = (): void => {
    if (exported === null) return;
    const chosen = exportedDocument(
      exported,
      (part) => boxes.get(part)?.checked ?? false,
    );
    shown = JSON.stringify(chosen, null, 2);
    review.show({
      document: chosen,
      installedScriptSha256: null,
      scriptSha256: null,
    });
    content.textContent = shown;
  };

  const finish = (outcome: string): void => {
    if (stopped) return;
    body.remove();
    message.textContent = outcome;
    message.hidden = false;
    const closing = document.createElement("div");
    closing.className = "options-actions";
    closing.append(closeButtonOf(locale, ports));
    root.append(closing);
  };

  const answer = (send: () => Promise<boolean>, done: string): void => {
    if (stopped || approve.disabled) return;
    for (const control of [approve, cancel, ...boxes.values()])
      control.disabled = true;
    void send().then(
      (ok) => finish(ok ? done : text.gone),
      () => finish(text.gone),
    );
  };
  approve.addEventListener("click", () => {
    answer(() => ports.approve(shown), text.shareApproved);
  });
  cancel.addEventListener("click", () => {
    answer(() => ports.decline(), text.shareDeclined);
  });

  return {
    element: root,
    start: async () => {
      if (!(await ports.isPending().catch(() => false))) {
        finish(text.gone);
        return;
      }
      const settings = await ports.readSettings().catch(() => null);
      if (stopped) return;
      if (settings === null) {
        finish(text.unreadable);
        return;
      }
      exported = exportOrganizationSettings(settings.ui, settings.providers);
      leftOut.hidden = exported.leftOutProviders === 0;
      leftOut.textContent = text.shareLeftOut(exported.leftOutProviders);
      paint();
      root.append(body);
    },
    stop: () => {
      stopped = true;
    },
  };
};
