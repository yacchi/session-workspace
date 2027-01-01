import type { Locale } from "../domain/locale";
import { parseOrganizationDocument } from "../domain/organization-document";
import {
  previewOrganizationDocument,
  type OrganizationPreview,
  type OrganizationPreviewInput,
  type PreviewRole,
} from "../domain/organization-preview";
import { createGuideLink } from "./guide-link";
import { organizationCopy } from "./organization-copy";
import { createOrganizationReviewView } from "./organization-review-view";
import {
  closeButtonOf,
  flowSection,
  type OrganizationFlowView,
} from "./organization-setup-view";
import { providerCopy } from "./provider-ui";

export interface PreviewPorts {
  takeDraft(): Promise<string | null>;
  readState(): Promise<OrganizationPreviewInput | null>;
  close(): void;
}

const textElement = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text: string,
  className = "",
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
};

const roleRow = (locale: Locale, role: PreviewRole): HTMLElement => {
  const copy = providerCopy(locale);
  const text = organizationCopy(locale).site;
  const row = document.createElement("li");
  row.className = "organization-review-row";
  const add = (label: string, before: string, after: string): void => {
    row.append(
      textElement(
        "span",
        `${label}: ${before} → ${after}`,
        "organization-review-value",
      ),
    );
  };
  row.append(
    textElement(
      "span",
      role.displayName ?? role.profileName,
      "organization-review-label",
    ),
  );
  if (role.color) {
    const { before, after } = role.color;
    add(
      copy.tagRuleColor,
      before ?? copy.tagRuleNoColor,
      after ?? copy.tagRuleNoColor,
    );
    if (after !== null) {
      const swatch = document.createElement("span");
      swatch.className = "organization-review-swatch";
      swatch.style.setProperty("background-color", after);
      row.append(swatch);
    }
  }
  if (role.listed)
    add(
      copy.tagRuleListed,
      copy.tagListingNames[role.listed.before],
      copy.tagListingNames[role.listed.after],
    );
  if (role.priority)
    add(
      copy.tagRulePriority,
      String(role.priority.before ?? copy.tagRulePriorityNone),
      String(role.priority.after ?? copy.tagRulePriorityNone),
    );
  const list = new Intl.ListFormat(locale, { style: "narrow", type: "unit" });
  if (role.attachedTags) {
    const { gained, lost } = role.attachedTags;
    if (gained.length > 0)
      row.append(
        textElement(
          "span",
          text.previewTagsAdded(list.format(gained)),
          "organization-review-value",
        ),
      );
    if (lost.length > 0)
      row.append(
        textElement(
          "span",
          text.previewTagsRemoved(list.format(lost)),
          "organization-review-value",
        ),
      );
  }
  return row;
};

const rolesOf = (
  locale: Locale,
  preview: OrganizationPreview,
  hasScript: boolean,
): HTMLElement => {
  const text = organizationCopy(locale).site;
  const section = document.createElement("div");
  section.id = "site-preview-roles";
  section.className = "organization-review-group";
  const list = document.createElement("ul");
  list.id = "site-preview-changed";
  list.className = "organization-review-list";
  list.append(...preview.changed.map((role) => roleRow(locale, role)));
  section.append(
    textElement("h3", text.previewRoles),
    textElement("p", text.previewChanged(preview.changed.length)),
    list,
    textElement("p", text.previewUnchanged(preview.unchanged)),
  );
  const notes: string[] = [];
  if (preview.unknownProviders.length > 0)
    notes.push(text.previewUnknown(preview.unknownProviders.join(", ")));
  if (preview.renamedProviders.length > 0)
    notes.push(text.previewRenamed(preview.renamedProviders.join(", ")));
  if (hasScript) notes.push(text.previewNoScript);
  section.append(...notes.map((note) => textElement("p", note)));
  return section;
};

export const createSitePreviewView = (options: {
  locale: Locale;
  ports: PreviewPorts;
}): OrganizationFlowView => {
  const { locale, ports } = options;
  const text = organizationCopy(locale).site;
  let stopped = false;
  const root = flowSection({
    id: "site-preview",
    title: text.previewTitle,
    guide: createGuideLink(locale, "admin#member-view").element,
  });

  const show = (...nodes: HTMLElement[]): void => {
    const actions = document.createElement("div");
    actions.className = "options-actions";
    actions.append(closeButtonOf(locale, ports));
    root.append(...nodes, actions);
  };
  const fail = (reason: string): void => {
    const message = textElement("p", reason);
    message.id = "site-preview-message";
    message.setAttribute("role", "status");
    show(message);
  };

  return {
    element: root,
    start: async () => {
      const draft = await ports.takeDraft().catch(() => null);
      if (stopped) return;
      const parsed = draft === null ? null : parseOrganizationDocument(draft);
      if (!parsed?.ok) {
        fail(text.gone);
        return;
      }
      const state = await ports.readState().catch(() => null);
      if (stopped) return;
      if (state === null) {
        fail(text.unreadable);
        return;
      }
      const review = createOrganizationReviewView({ locale });
      review.show({
        document: parsed.document,
        installedScriptSha256: null,
        scriptSha256: null,
      });
      show(
        textElement("p", text.previewIntro, "options-intro"),
        rolesOf(
          locale,
          previewOrganizationDocument(state, parsed.document),
          parsed.document.script !== undefined,
        ),
        textElement("h3", text.previewContent),
        review.element,
      );
    },
    stop: () => {
      stopped = true;
    },
  };
};
