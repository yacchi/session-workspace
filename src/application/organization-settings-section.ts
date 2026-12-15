import type { Locale } from "../domain/locale";
import {
  organizationActive,
  organizationDisplayStatus,
  type OrganizationRecord,
} from "../domain/organization-record";
import type {
  OrganizationRequest,
  OrganizationResponse,
} from "../shared/organization-messages";
import type { OrganizationCopy } from "../locales/en/organization";
import { parseSetupCode } from "../domain/setup-code";
import { organizationCopy } from "./organization-copy";
import {
  createOrganizationReviewView,
  type OrganizationReviewView,
} from "./organization-review-view";

export interface OrganizationSettingsSection {
  readonly element: HTMLElement;
  setLocale(locale: Locale): void;
  show(input: {
    record: OrganizationRecord;
    now: number;
    installedScriptSha256: string | null;
    scriptSha256: string | null;
  }): void;
}

interface SectionInput {
  record: OrganizationRecord;
  now: number;
  installedScriptSha256: string | null;
  scriptSha256: string | null;
}

const element = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  id?: string,
  text?: string,
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (id !== undefined) node.id = id;
  if (text !== undefined) node.textContent = text;
  return node;
};

const button = (id: string): HTMLButtonElement => {
  const node = element("button", id);
  node.type = "button";
  return node;
};

export const createOrganizationSettingsSection = (options: {
  locale: Locale;
  send: (request: OrganizationRequest) => Promise<OrganizationResponse | null>;
  onOpenScript: (source: string) => void;
  onOpenSetup: (payload: string) => void;
}): OrganizationSettingsSection => {
  let locale = options.locale;
  let input: SectionInput | null = null;
  const busy = new Set<OrganizationRequest["type"]>();
  let failed = false;
  const review: OrganizationReviewView = createOrganizationReviewView({
    locale,
  });

  const section = element("section", "options-organization");
  section.className = "options-section";
  section.setAttribute("aria-labelledby", "organization-title");
  const title = element("h2", "organization-title");
  const titleText = element("span", "organization-title-text");
  const experimental = element("span");
  experimental.className = "organization-experimental";
  title.append(titleText, experimental);
  const intro = element("p");
  intro.className = "options-intro";
  const notSetUp = element("p", "organization-not-set-up");
  const setupForm = element("div", "organization-setup-code");
  const setupCodeLabel = element("label", "organization-setup-code-label");
  const setupCodeInput = element("input", "organization-setup-code-input");
  setupCodeInput.type = "text";
  setupCodeInput.autocomplete = "off";
  setupCodeLabel.htmlFor = setupCodeInput.id;
  const setupCodeContinue = button("organization-setup-code-continue");
  const setupCodeError = element("p", "organization-setup-code-error");
  setupCodeError.setAttribute("role", "alert");
  setupForm.append(
    setupCodeLabel,
    setupCodeInput,
    setupCodeContinue,
    setupCodeError,
  );
  let setupCodeFailure: "SETUP_LINK_INVALID" | "SETUP_LINK_NEWER" | null = null;

  const details = element("div", "organization-details");
  const source = element("p", "organization-source");
  const status = element("p", "organization-status");
  status.setAttribute("role", "status");
  const certificate = element("p", "organization-certificate");
  const checked = element("p", "organization-checked");
  const skipped = element("p", "organization-skipped");
  const refresh = button("organization-refresh");
  const forget = button("organization-forget");
  const forgetHelp = element("p", "organization-forget-help");
  const apply = button("organization-apply");
  const openScript = button("organization-open-script");
  const error = element("p", "organization-error");
  error.setAttribute("role", "alert");
  details.append(
    source,
    status,
    certificate,
    checked,
    skipped,
    refresh,
    forget,
    forgetHelp,
    review.element,
    apply,
    openScript,
    error,
  );

  section.append(title, intro, notSetUp, setupForm, details);

  const setText = (node: HTMLElement, text: string | null): void => {
    node.hidden = text === null;
    node.textContent = text ?? "";
  };

  const formatDate = (
    value: number,
    format: Intl.DateTimeFormatOptions,
  ): string => new Intl.DateTimeFormat(locale, format).format(value);

  const renderDetails = (
    current: SectionInput,
    copy: OrganizationCopy,
  ): void => {
    const { record, now } = current;
    const display = organizationDisplayStatus(record, now);

    setText(
      source,
      record.source === "managed"
        ? copy.fromPolicy
        : record.setup !== null
          ? copy.fromSetup(
              record.setup.location.accountId,
              record.setup.location.startUrl,
            )
          : null,
    );
    setText(status, display === null ? null : copy.status[display]);

    const expiresAt = record.certificateExpiresAt;
    setText(
      certificate,
      record.source === "setup" && expiresAt !== null
        ? expiresAt > now
          ? copy.validUntil(formatDate(expiresAt, { dateStyle: "medium" }))
          : copy.expiredOn(formatDate(expiresAt, { dateStyle: "medium" }))
        : null,
    );
    setText(
      checked,
      record.checkedAt === null
        ? null
        : copy.checkedAt(
            formatDate(record.checkedAt, {
              dateStyle: "medium",
              timeStyle: "short",
            }),
          ),
    );
    setText(
      skipped,
      record.skipped.length > 0 ? copy.skipped(record.skipped.length) : null,
    );

    const setupOnly = record.source !== "managed" && record.setup !== null;
    refresh.hidden = !setupOnly;
    refresh.textContent = copy.refresh;
    forget.hidden = !setupOnly;
    forget.textContent = copy.forget;
    setText(forgetHelp, setupOnly ? copy.forgetHelp : null);

    const doc = record.document;
    const awaiting =
      display === "awaiting-review" &&
      doc !== null &&
      record.checkedAt !== null;
    const script = doc?.script;
    const offer =
      script !== undefined &&
      organizationActive(record, now) &&
      current.scriptSha256 !== null &&
      current.scriptSha256 !== current.installedScriptSha256;

    apply.hidden = !awaiting;
    apply.textContent = copy.apply;
    openScript.hidden = !offer;
    openScript.textContent = copy.openScript;

    if (awaiting) {
      review.element.hidden = false;
      review.show({
        document: doc,
        installedScriptSha256: current.installedScriptSha256,
        scriptSha256: current.scriptSha256,
      });
    } else if (offer) {
      review.element.hidden = false;
      review.show({
        document: { version: 1, script },
        installedScriptSha256: current.installedScriptSha256,
        scriptSha256: current.scriptSha256,
      });
    } else {
      review.element.hidden = true;
      review.clear();
    }

    refresh.disabled = busy.has("ORGANIZATION_REFRESH");
    forget.disabled = busy.has("ORGANIZATION_FORGET");
    apply.disabled = busy.has("ORGANIZATION_APPROVE");
  };

  const render = (): void => {
    const copy = organizationCopy(locale);
    titleText.textContent = copy.title;
    experimental.textContent = copy.experimental;
    intro.textContent = copy.intro;
    error.hidden = !failed;
    error.textContent = failed ? copy.status.unreadable : "";

    setupCodeLabel.textContent = copy.setupCodeLabel;
    setupCodeContinue.textContent = copy.setupCodeContinue;
    setText(
      setupCodeError,
      setupCodeFailure === null
        ? null
        : setupCodeFailure === "SETUP_LINK_NEWER"
          ? copy.setup.newer
          : copy.setup.invalid,
    );

    if (input === null) {
      notSetUp.hidden = true;
      setupForm.hidden = true;
      details.hidden = true;
      review.clear();
      return;
    }
    const current = input;
    const { record } = current;
    if (record.source === null && record.setup === null) {
      notSetUp.hidden = false;
      notSetUp.textContent = copy.notSetUp;
      setupForm.hidden = false;
      details.hidden = true;
      review.clear();
      return;
    }
    notSetUp.hidden = true;
    setupForm.hidden = true;
    details.hidden = false;
    renderDetails(current, copy);
  };

  const request = async (message: OrganizationRequest): Promise<void> => {
    const type = message.type;
    if (busy.has(type)) return;
    busy.add(type);
    failed = false;
    render();
    let response: OrganizationResponse | null;
    try {
      response = await options.send(message);
    } catch {
      response = null;
    }
    busy.delete(type);
    failed = response === null || !response.ok;
    render();
  };

  refresh.addEventListener("click", () => {
    void request({
      protocolVersion: 1,
      requestId: crypto.randomUUID(),
      type: "ORGANIZATION_REFRESH",
      payload: {},
    });
  });
  forget.addEventListener("click", () => {
    void request({
      protocolVersion: 1,
      requestId: crypto.randomUUID(),
      type: "ORGANIZATION_FORGET",
      payload: {},
    });
  });
  apply.addEventListener("click", () => {
    const current = input;
    if (current === null || current.record.checkedAt === null) return;
    void request({
      protocolVersion: 1,
      requestId: crypto.randomUUID(),
      type: "ORGANIZATION_APPROVE",
      payload: { checkedAt: current.record.checkedAt },
    });
  });
  setupCodeContinue.addEventListener("click", () => {
    const parsed = parseSetupCode(setupCodeInput.value);
    setupCodeFailure = parsed.ok ? null : parsed.code;
    render();
    if (parsed.ok) options.onOpenSetup(parsed.payload);
  });
  openScript.addEventListener("click", () => {
    const script = input?.record.document?.script;
    if (script !== undefined) options.onOpenScript(script.source);
  });

  render();

  return {
    element: section,
    setLocale: (next) => {
      locale = next;
      review.setLocale(next);
      render();
    },
    show: (next) => {
      input = next;
      render();
    },
  };
};
