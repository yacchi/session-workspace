import type { Locale } from "../domain/locale";
import {
  organizationActive,
  organizationPolicyHeld,
  organizationPolicyPending,
  type OrganizationRecord,
} from "../domain/organization-record";
import {
  formatSetupPayload,
  sameOrganizationLocation,
  type OrganizationLocation,
} from "../domain/organization-location";
import { formatRolePatterns } from "../domain/fetch-identity-pattern";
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
import type { IniOrganizationOffer } from "./organization-offers";

export interface OrganizationSettingsSection {
  readonly element: HTMLElement;
  setLocale(locale: Locale): void;
  show(input: {
    record: OrganizationRecord;
    iniOffers: IniOrganizationOffer[];
    installedScriptSha256: string | null;
    scriptSha256: string | null;
  }): void;
}

interface SectionInput {
  record: OrganizationRecord;
  iniOffers: IniOrganizationOffer[];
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

  const offers = element("div", "organization-offers");

  const details = element("div", "organization-details");
  const source = element("p", "organization-source");
  const status = element("p", "organization-status");
  status.setAttribute("role", "status");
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

  section.append(title, intro, notSetUp, setupForm, offers, details);

  const setText = (node: HTMLElement, text: string | null): void => {
    node.hidden = text === null;
    node.textContent = text ?? "";
  };

  const formatDate = (
    value: number,
    format: Intl.DateTimeFormatOptions,
  ): string => new Intl.DateTimeFormat(locale, format).format(value);

  const offerRow = (
    origin: string,
    location: OrganizationLocation,
    sessionName: string | null,
    ready: boolean,
    copy: OrganizationCopy,
  ): HTMLElement => {
    const row = element("div");
    row.className = "organization-offer";
    const originText = element("p");
    originText.className = "organization-offer-origin";
    originText.textContent = origin;
    const where = element("p");
    where.className = "organization-offer-location";
    where.textContent = copy.fromSetup(location.accountId, location.startUrl);
    const permissionSets = element("p");
    permissionSets.className = "organization-offer-permission-sets";
    permissionSets.textContent = copy.permissionSets(
      formatRolePatterns(location.rolePatterns),
    );
    row.append(originText, where, permissionSets);
    if (ready) {
      const setUp = element("button");
      setUp.type = "button";
      setUp.className = "organization-offer-set-up";
      setUp.textContent = copy.setUp;
      setUp.addEventListener("click", () => {
        options.onOpenSetup(formatSetupPayload(location));
      });
      row.append(setUp);
    } else {
      const connectFirst = element("p");
      connectFirst.className = "organization-offer-connect-first";
      connectFirst.textContent = copy.connectFirst(sessionName ?? "");
      row.append(connectFirst);
    }
    return row;
  };

  const offerRowsOf = (
    current: SectionInput,
    copy: OrganizationCopy,
  ): HTMLElement[] => {
    const { record, iniOffers } = current;
    if (record.source === "managed") return [];
    if (organizationPolicyPending(record)) {
      return record.policyLocation === null
        ? []
        : [offerRow(copy.policyOffer, record.policyLocation, null, true, copy)];
    }
    return iniOffers
      .filter(
        (offer) =>
          record.setup === null ||
          !sameOrganizationLocation(offer.location, record.setup.location),
      )
      .map((offer) =>
        offerRow(
          copy.iniOffer(offer.sessionName),
          offer.location,
          offer.sessionName,
          offer.providerReady,
          copy,
        ),
      );
  };

  const renderDetails = (
    current: SectionInput,
    copy: OrganizationCopy,
  ): void => {
    const { record } = current;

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
    setText(status, record.status === null ? null : copy.status[record.status]);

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
    const held = organizationPolicyHeld(record);
    refresh.hidden = !setupOnly;
    refresh.textContent = copy.refresh;
    forget.hidden = !setupOnly || held;
    forget.textContent = copy.forget;
    setText(forgetHelp, setupOnly && !held ? copy.forgetHelp : null);

    const doc = record.document;
    const awaiting =
      record.status === "awaiting-review" &&
      doc !== null &&
      record.checkedAt !== null;
    const script = doc?.script;
    const offer =
      script !== undefined &&
      organizationActive(record) &&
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

    const rows = input === null ? [] : offerRowsOf(input, copy);
    offers.replaceChildren(...rows);
    offers.hidden = rows.length === 0;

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
      const pending = organizationPolicyPending(record);
      notSetUp.hidden = pending;
      notSetUp.textContent = copy.notSetUp;
      setupForm.hidden = pending;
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
