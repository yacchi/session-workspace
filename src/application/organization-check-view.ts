import type { Locale } from "../domain/locale";
import { formatRolePatterns } from "../domain/fetch-identity-pattern";
import {
  describeOrganizationObject,
  organizationBucketOrigin,
  parseSetupPayload,
  type OrganizationLocation,
  type SetupPortal,
} from "../domain/organization-location";
import type { ProviderIntegrationSettings } from "../domain/provider-integration";
import {
  MAX_CHECKED_ROLES,
  type OrganizationCheck,
  type OrganizationCheckCode,
  type OrganizationCheckRequest,
  type OrganizationCheckResponse,
} from "../shared/organization-messages";
import type { ProviderConnections } from "./organization-apply-connect";
import { createGuideLink } from "./guide-link";
import { organizationCopy } from "./organization-copy";
import { createOrganizationReviewView } from "./organization-review-view";
import {
  planOrganizationSetup,
  type SetupPorts,
} from "./organization-setup-flow";
import {
  buttonOf,
  closeButtonOf,
  detailValue,
  flowSection,
  type OrganizationFlowView,
} from "./organization-setup-view";

export interface CheckPorts
  extends Pick<SetupPorts, "readProviders" | "requestOrigins" | "close"> {
  readConnections(): Promise<ProviderConnections | null>;
  check(
    request: OrganizationCheckRequest,
  ): Promise<OrganizationCheckResponse | null>;
  openSetupInNewTab(payload: string): void;
}

const element = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className !== undefined) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const portalPayload = (portal: SetupPortal): string =>
  new URLSearchParams([
    ["v", "2"],
    ["sso_start_url", portal.startUrl],
    ["sso_region", portal.region],
  ]).toString();

const isConnected = (
  connections: ProviderConnections | null,
  providerId: string,
): boolean =>
  connections?.auths.some(
    (auth) => auth.providerId === providerId && auth.authState === "connected",
  ) ?? false;

export const createOrganizationCheckView = (options: {
  locale: Locale;
  fragment: string;
  ports: CheckPorts;
}): OrganizationFlowView => {
  const { locale, fragment, ports } = options;
  const copy = organizationCopy(locale);

  let location: OrganizationLocation | null = null;
  let providerId: string | null = null;
  let press = 0;
  let evaluation = 0;
  let holdsMessage = false;

  const root = flowSection({
    id: "organization-check",
    title: copy.check.title,
    guide: createGuideLink(locale, "admin#member-view").element,
  });

  const intro = element("p", "options-intro", copy.check.intro);
  intro.id = "organization-check-intro";

  const details = element("dl");
  details.id = "organization-check-details";
  details.hidden = true;
  const startUrl = detailValue(details, copy.setup.startUrl, "check-start-url");
  const region = detailValue(details, copy.setup.region, "check-region");
  const account = detailValue(details, copy.setup.account, "check-account");
  const role = detailValue(details, copy.setup.role, "check-role");
  const bucket = detailValue(details, copy.setup.bucket, "check-bucket");

  const message = element("p");
  message.id = "organization-check-message";
  message.setAttribute("role", "status");
  message.hidden = true;

  const needsPortal = element("p", undefined, copy.check.needsPortal);
  needsPortal.id = "organization-check-needs-portal";
  needsPortal.hidden = true;

  const actions = element("div", "options-actions");
  actions.id = "organization-check-actions";
  const checkButton = buttonOf("check", copy.check.button);
  checkButton.hidden = true;
  const addPortalButton = buttonOf("check-add-portal", copy.check.addPortal);
  addPortalButton.hidden = true;
  actions.append(checkButton, addPortalButton, closeButtonOf(locale, ports));

  const results = element("div");
  results.id = "organization-check-results";
  results.hidden = true;

  const overall = element("p");
  overall.id = "organization-check-overall";
  overall.setAttribute("role", "status");

  const selected = element("p");
  selected.id = "organization-check-selected";

  const patternsHeading = element("h3", undefined, copy.check.patternsHeading);
  const patternList = element("ul");
  patternList.id = "organization-check-patterns";

  const readsHeading = element("h3", undefined, copy.check.readsHeading);
  const readList = element("ul");
  readList.id = "organization-check-reads";

  const truncated = element(
    "p",
    undefined,
    copy.check.truncated(MAX_CHECKED_ROLES),
  );
  truncated.id = "organization-check-truncated";
  truncated.hidden = true;

  const review = createOrganizationReviewView({ locale });
  const reviewBox = element("div");
  reviewBox.id = "organization-check-review";
  reviewBox.hidden = true;
  reviewBox.append(review.element);

  const closing = element("p", undefined, copy.check.closing);
  closing.id = "organization-check-closing";

  results.append(
    overall,
    selected,
    patternsHeading,
    patternList,
    readsHeading,
    readList,
    truncated,
    reviewBox,
    closing,
  );

  root.append(intro, details, message, needsPortal, actions, results);

  const showMessage = (text: string | null): void => {
    message.textContent = text ?? "";
    message.hidden = text === null;
  };

  const hideResults = (): void => {
    results.hidden = true;
    patternList.replaceChildren();
    readList.replaceChildren();
    review.clear();
    reviewBox.hidden = true;
  };

  const askOrigin = (origins: string[]): Promise<boolean> => {
    try {
      return ports.requestOrigins(origins).catch(() => false);
    } catch {
      return Promise.resolve(false);
    }
  };

  const patternRow = (
    entry: OrganizationCheck["patterns"][number],
  ): HTMLElement => {
    const row = element("li", "organization-check-row");
    row.append(
      element("span", "organization-check-pattern", entry.pattern),
      element(
        "span",
        "organization-check-matches",
        entry.matches.length === 0
          ? copy.check.notAssigned
          : entry.matches.join(", "),
      ),
    );
    if (entry.matches.length > 1)
      row.append(
        element("span", "organization-check-note", copy.check.ambiguousPattern),
      );
    return row;
  };

  const readRow = (entry: OrganizationCheck["reads"][number]): HTMLElement => {
    const row = element("li", "organization-check-row");
    row.append(
      element("span", "organization-check-role", entry.roleName),
      element(
        "span",
        "organization-check-status",
        entry.status === "valid"
          ? copy.check.readable
          : copy.status[entry.status],
      ),
    );
    return row;
  };

  const renderCheck = (result: OrganizationCheck): void => {
    const usable =
      result.selected === "resolved" &&
      result.document !== null &&
      result.reads.every((read) => read.status === "valid");
    overall.textContent =
      result.selected === "ambiguous"
        ? copy.check.selectedAmbiguous
        : result.selected === "no-match"
          ? copy.check.selectedNone
          : usable
            ? copy.check.success
            : copy.check.warning;
    overall.dataset.state = usable ? "success" : "warning";
    selected.hidden = result.selectedRole === null;
    selected.textContent =
      result.selectedRole === null
        ? ""
        : copy.check.selectedUsed(result.selectedRole);
    readsHeading.hidden = result.reads.length === 0;
    patternList.replaceChildren(...result.patterns.map(patternRow));
    readList.replaceChildren(...result.reads.map(readRow));
    truncated.hidden = !result.truncated;
    if (result.document !== null) {
      review.show({
        document: result.document,
        installedScriptSha256: null,
        scriptSha256: null,
      });
      reviewBox.hidden = false;
    } else {
      review.clear();
      reviewBox.hidden = true;
    }
    results.hidden = false;
  };

  const failureText = (code: OrganizationCheckCode): string => {
    if (code === "NOT_SIGNED_IN") return copy.check.notSignedIn;
    if (code === "ASSIGNMENTS_UNREADABLE")
      return copy.check.assignmentsUnreadable;
    if (code === "PROVIDER_MISSING") return copy.check.refused;
    return copy.check.failed;
  };

  const showAnswer = (answer: OrganizationCheckResponse | null): void => {
    if (answer === null) {
      showMessage(copy.check.failed);
      return;
    }
    if (!answer.ok) {
      showMessage(failureText(answer.code));
      return;
    }
    showMessage(null);
    renderCheck(answer.check);
  };

  const dropCheck = (): void => {
    press += 1;
    holdsMessage = false;
    hideResults();
  };

  const evaluate = async (): Promise<void> => {
    const target = location;
    if (target === null) return;
    const current = ++evaluation;
    let settings: ProviderIntegrationSettings | null = null;
    let connections: ProviderConnections | null = null;
    try {
      settings = await ports.readProviders();
      connections = await ports.readConnections();
    } catch {
      settings = null;
    }
    if (current !== evaluation) return;
    providerId = null;
    checkButton.hidden = true;
    addPortalButton.hidden = true;
    needsPortal.hidden = true;
    if (settings === null) {
      holdsMessage = false;
      showMessage(copy.check.failed);
      return;
    }
    let plan: ReturnType<typeof planOrganizationSetup>;
    try {
      plan = planOrganizationSetup(settings, target);
    } catch {
      holdsMessage = false;
      showMessage(copy.check.failed);
      return;
    }
    if (plan.kind === "disabled") {
      dropCheck();
      showMessage(copy.setup.disabled);
      return;
    }
    if (plan.kind === "existing" && isConnected(connections, plan.providerId)) {
      if (!holdsMessage) showMessage(null);
      providerId = plan.providerId;
      checkButton.hidden = false;
      return;
    }
    dropCheck();
    showMessage(null);
    needsPortal.hidden = false;
    addPortalButton.hidden = false;
  };

  checkButton.addEventListener("click", () => {
    const target = location;
    const id = providerId;
    if (target === null || id === null) return;
    const current = ++press;
    const granted = askOrigin([organizationBucketOrigin(target)]);
    hideResults();
    holdsMessage = true;
    showMessage(copy.check.checking);
    void granted.then(async (ok) => {
      if (current !== press) return;
      if (!ok) {
        showMessage(copy.setup.permissionDenied);
        return;
      }
      const answer = await ports
        .check({
          protocolVersion: 1,
          requestId: crypto.randomUUID(),
          type: "CHECK_ORGANIZATION",
          payload: { location: target, providerId: id },
        })
        .catch(() => null);
      if (current !== press) return;
      showAnswer(answer);
    });
  });

  addPortalButton.addEventListener("click", () => {
    if (location === null) return;
    ports.openSetupInNewTab(
      portalPayload({ startUrl: location.startUrl, region: location.region }),
    );
  });

  const evaluateOnReturn = (): void => {
    if (document.visibilityState === "visible") void evaluate();
  };
  document.addEventListener("visibilitychange", evaluateOnReturn);

  const stop = (): void => {
    press += 1;
    evaluation += 1;
    document.removeEventListener("visibilitychange", evaluateOnReturn);
  };

  const start = async (): Promise<void> => {
    const parsed = parseSetupPayload(fragment);
    if (!parsed.ok) {
      showMessage(
        parsed.code === "SETUP_LINK_NEWER"
          ? copy.setup.newer
          : copy.setup.invalid,
      );
      return;
    }
    details.hidden = false;
    if ("portal" in parsed) {
      for (const value of [account, role, bucket]) {
        value.hidden = true;
        value.previousElementSibling?.setAttribute("hidden", "");
      }
      startUrl.textContent = parsed.portal.startUrl;
      region.textContent = parsed.portal.region;
      showMessage(copy.check.portalOnly);
      return;
    }
    location = parsed.location;
    startUrl.textContent = location.startUrl;
    region.textContent = location.region;
    account.textContent = location.accountId;
    role.textContent = formatRolePatterns(location.rolePatterns);
    bucket.textContent = describeOrganizationObject(location);
    await evaluate();
  };

  return { element: root, start, stop };
};
