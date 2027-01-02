import type { Locale } from "../domain/locale";
import type { ParsedIni } from "../domain/ini";
import {
  formatSetupPayload,
  describeOrganizationObject,
  parseSetupPayload,
  sameOrganizationLocation,
  type OrganizationLocation,
  type SetupPortal,
} from "../domain/organization-location";
import { formatRolePatterns } from "../domain/fetch-identity-pattern";
import type { OrganizationRecord } from "../domain/organization-record";
import type { ProviderIntegrationSettings } from "../domain/provider-integration";
import type { ManualIniRead } from "../infrastructure/manual-ini-repository";
import { sha256Hex } from "../domain/script";
import { organizationCopy } from "./organization-copy";
import { createGuideLink } from "./guide-link";
import { createOrganizationReviewView } from "./organization-review-view";
import type { ApplyConnectOutcome } from "./organization-apply-connect";
import {
  approveOrganizationSetup,
  approvePortalSetup,
  isPortalConnection,
  planOrganizationSetup,
  planPortalSetup,
  type PortalApproval,
  type PortalSetupPlan,
  type SetupApproval,
  type SetupPlan,
  type SetupPorts,
} from "./organization-setup-flow";
import {
  discoveredOrganizationOffers,
  iniOrganizationOffers,
  type OrganizationOffer,
} from "./organization-offers";
import { providerCopy } from "./provider-ui";

export const buttonOf = (id: string, label: string): HTMLButtonElement => {
  const node = document.createElement("button");
  node.id = `organization-setup-${id}`;
  node.type = "button";
  node.textContent = label;
  return node;
};

export const detailValue = (
  list: HTMLElement,
  label: string,
  id: string,
): HTMLElement => {
  const term = document.createElement("dt");
  term.textContent = label;
  const value = document.createElement("dd");
  value.id = `organization-setup-${id}`;
  list.append(term, value);
  return value;
};

export interface OrganizationFlowView {
  readonly element: HTMLElement;
  start(): Promise<void>;
  stop(): void;
}

export const flowSection = (options: {
  id: string;
  title: string;
  guide: HTMLElement;
}): HTMLElement => {
  const root = document.createElement("section");
  root.id = options.id;
  root.className = "options-section organization-flow";
  const title = document.createElement("h2");
  title.id = `${options.id}-title`;
  title.textContent = options.title;
  root.setAttribute("aria-labelledby", title.id);
  const row = document.createElement("div");
  row.className = "options-row";
  row.append(title, options.guide);
  root.append(row);
  return root;
};

export const secondaryButtonOf = (
  id: string,
  label: string,
): HTMLButtonElement => {
  const node = buttonOf(id, label);
  node.className = "options-secondary";
  return node;
};

export const closeButtonOf = (
  locale: Locale,
  ports: Pick<SetupPorts, "close">,
): HTMLButtonElement => {
  const node = secondaryButtonOf("close", providerCopy(locale).detailsClose);
  node.addEventListener("click", () => {
    ports.close();
  });
  return node;
};

export const createOrganizationSetupView = (options: {
  locale: Locale;
  fragment: string;
  ports: SetupPorts;
}): OrganizationFlowView => {
  const { locale, fragment, ports } = options;
  const copy = organizationCopy(locale);
  const parsed = parseSetupPayload(fragment);

  let location: OrganizationLocation | null = null;
  let declinable = false;
  let plan: SetupPlan | null = null;
  let providerId = "";
  let busy = false;
  let applyingAt: number | null = null;
  let generation = 0;
  let latest: OrganizationRecord | null = null;
  let shown: OrganizationRecord | null = null;
  let stopped = false;
  let unwatch: (() => void) | null = null;
  let portalPlan: Extract<
    PortalSetupPlan,
    { kind: "existing" | "new" }
  > | null = null;
  let portalTarget: SetupPortal | null = null;

  const guide = createGuideLink(locale, "admin#member-view").element;
  const root = flowSection({
    id: "organization-setup",
    title:
      parsed.ok && "portal" in parsed ? copy.check.addPortal : copy.setup.title,
    guide,
  });

  const intro = document.createElement("p");
  intro.id = "organization-setup-intro";
  intro.className = "options-intro";
  intro.textContent = copy.setup.intro;
  intro.hidden = true;

  const portalList = document.createElement("dl");
  portalList.id = "organization-setup-portal";
  portalList.hidden = true;
  const startUrl = detailValue(portalList, copy.setup.startUrl, "start-url");

  const more = document.createElement("details");
  more.id = "organization-setup-more";
  more.className = "options-detail";
  more.hidden = true;
  const moreSummary = document.createElement("summary");
  moreSummary.textContent = copy.setup.details;
  const details = document.createElement("dl");
  details.id = "organization-setup-details";
  more.append(moreSummary, details);
  const region = detailValue(details, copy.setup.region, "region");
  const account = detailValue(details, copy.setup.account, "account");
  const role = detailValue(details, copy.setup.role, "role");
  const bucket = detailValue(details, copy.setup.bucket, "bucket");

  const existing = document.createElement("p");
  existing.id = "organization-setup-existing";
  existing.textContent = copy.setup.existing;
  existing.hidden = true;

  const message = document.createElement("p");
  message.id = "organization-setup-message";
  message.setAttribute("role", "status");
  message.hidden = true;

  const writeNote = document.createElement("p");
  writeNote.id = "organization-setup-write-failed";
  writeNote.setAttribute("role", "status");
  writeNote.hidden = true;

  const review = createOrganizationReviewView({ locale });
  const reviewBox = document.createElement("div");
  reviewBox.id = "organization-setup-review";
  reviewBox.hidden = true;
  reviewBox.append(review.element);

  const actions = document.createElement("div");
  actions.id = "organization-setup-actions";
  actions.className = "options-actions";

  const approve = buttonOf("approve", copy.setup.approve);
  const cancel = secondaryButtonOf("cancel", copy.setup.cancel);
  const signInAgain = secondaryButtonOf(
    "sign-in-again",
    copy.setup.signInAgain,
  );
  const apply = buttonOf("apply", copy.apply);
  const close = closeButtonOf(locale, ports);

  const offerBox = document.createElement("div");
  offerBox.id = "organization-setup-portal-offer";
  offerBox.hidden = true;

  root.append(
    intro,
    portalList,
    existing,
    more,
    message,
    writeNote,
    offerBox,
    reviewBox,
    actions,
  );

  const hideProposal = (): void => {
    intro.hidden = true;
    existing.hidden = true;
  };

  const setMessage = (text: string): void => {
    message.textContent = text;
    message.hidden = false;
  };

  const setActions = (buttons: HTMLButtonElement[]): void => {
    actions.replaceChildren(...buttons);
  };

  const hideReview = (): void => {
    reviewBox.hidden = true;
    review.clear();
  };

  const show = async (record: OrganizationRecord): Promise<void> => {
    const current = ++generation;
    shown = record;
    hideReview();
    setActions([close]);

    const status = record.status;
    if (status === null) {
      setMessage(copy.setup.reading);
    } else if (status === "waiting-for-sign-in") {
      setMessage(copy.setup.signingIn);
      setActions([signInAgain, close]);
    } else if (
      status === "awaiting-review" &&
      record.document !== null &&
      record.checkedAt !== null
    ) {
      setMessage(copy.status["awaiting-review"]);
      const { document } = record;
      const installedScriptSha256 = await ports
        .installedScriptSha256()
        .catch(() => null);
      const scriptSha256 = document.script
        ? await sha256Hex(document.script.source)
        : null;
      if (current !== generation) return;
      review.show({ document, installedScriptSha256, scriptSha256 });
      reviewBox.hidden = false;
      if (applyingAt !== null && applyingAt !== record.checkedAt)
        applyingAt = null;
      apply.disabled = applyingAt === record.checkedAt;
      setActions([apply, close]);
    } else if (status === "awaiting-review") {
      setMessage(copy.status["awaiting-review"]);
    } else if (status === "applied") {
      ports.close();
    } else {
      setMessage(copy.status[status]);
    }
  };

  const onRecord = (record: OrganizationRecord): void => {
    if (
      location === null ||
      record.setup === null ||
      !sameOrganizationLocation(record.setup.location, location)
    )
      return;
    latest = record;
    void show(record);
  };

  const followRecord = (
    onChange: (record: OrganizationRecord) => void,
  ): void => {
    let changed = false;
    ports.readRecord().then(
      (record) => {
        if (!stopped && !changed) onChange(record);
      },
      () => undefined,
    );
    unwatch = ports.watchRecord((record) => {
      if (stopped) return;
      changed = true;
      onChange(record);
    });
  };

  const finishApply = async (
    pending: Promise<ApplyConnectOutcome>,
  ): Promise<void> => {
    const outcome = await pending.catch(() => null);
    if (stopped) return;
    if (outcome?.applied) {
      ports.close();
      return;
    }
    applyingAt = null;
    if (latest !== null) void show(latest);
  };

  const finishApprove = async (
    pending: Promise<SetupApproval>,
  ): Promise<void> => {
    const answer = await pending;
    if (stopped) return;
    if (!answer.ok) {
      hideProposal();
      const messages: Record<
        Extract<SetupApproval, { ok: false }>["code"],
        string
      > = {
        PERMISSION_DENIED: copy.setup.permissionDenied,
        PROVIDER_DISABLED: copy.setup.disabled,
        PROVIDERS_FULL: copy.setup.full,
        SAVE_FAILED: copy.setup.failed,
        SETUP_FAILED: copy.setup.failed,
        INI_WRITE_FAILED: copy.setup.failed,
      };
      setMessage(messages[answer.code]);
      cancel.disabled = false;
      setActions([cancel]);
      return;
    }
    providerId = answer.providerId;
    hideProposal();
    setMessage(copy.setup.signingIn);
    setActions([signInAgain, close]);
    followRecord(onRecord);
  };

  const portalFailureText = (
    answer: Extract<PortalApproval, { ok: false }>,
  ): string => {
    if (answer.code === "INI_REFUSED")
      return providerCopy(locale).iniWriteBackRefused(answer.sessionName);
    if (answer.code === "PERMISSION_DENIED") return copy.setup.permissionDenied;
    if (answer.code === "PROVIDER_DISABLED") return copy.setup.disabled;
    if (answer.code === "PROVIDERS_FULL") return copy.setup.full;
    return copy.setup.failed;
  };

  const showPortalConnected = (): void => {
    setMessage(copy.setup.portalConnected);
    setActions([close]);
  };

  const finishPortalApprove = async (
    pending: Promise<PortalApproval>,
    portal: SetupPortal,
  ): Promise<void> => {
    const answer = await pending;
    if (stopped) return;
    hideProposal();
    if (!answer.ok) {
      setMessage(portalFailureText(answer));
      cancel.disabled = false;
      setActions([cancel]);
      return;
    }
    providerId = answer.providerId;
    if (answer.connected) showPortalConnected();
    else {
      setMessage(answer.added ? copy.setup.portalAdded : copy.setup.signingIn);
      setActions([signInAgain, close]);
    }
    if (answer.writeFailedName !== null) {
      writeNote.textContent = providerCopy(locale).iniWriteBackFailed(
        answer.writeFailedName,
      );
      writeNote.hidden = false;
    }
    followPortal(portal, answer.settings, answer.manual);
  };

  const followPortal = (
    portal: SetupPortal,
    settings: ProviderIntegrationSettings,
    manual: ParsedIni | null,
  ): void => {
    const showOffer = (record: OrganizationRecord): void => {
      const iniOffers = iniOrganizationOffers(manual, settings);
      const [offer] = [
        ...iniOffers.filter(
          (candidate) =>
            record.source !== "managed" &&
            record.policyLocation === null &&
            (record.setup === null ||
              !sameOrganizationLocation(
                candidate.location,
                record.setup.location,
              )),
        ),
        ...discoveredOrganizationOffers(record, settings, iniOffers),
      ].filter((candidate) =>
        isPortalConnection(
          {
            startUrl: candidate.location.startUrl,
            oidcRegion: candidate.location.region,
          },
          portal,
        ),
      );
      renderOffer(offer);
    };
    followRecord(showOffer);
  };

  const renderOffer = (offer: OrganizationOffer | undefined): void => {
    if (offer === undefined) {
      offerBox.replaceChildren();
      offerBox.hidden = true;
      return;
    }
    const { location: offered } = offer;
    const note = document.createElement("p");
    note.textContent =
      offer.origin === "ini"
        ? copy.iniOffer(offer.sessionName)
        : copy.discoveredOffer;
    const where = document.createElement("p");
    where.textContent = copy.fromSetup(offered.accountId, offered.startUrl);
    const permissionSets = document.createElement("p");
    permissionSets.textContent = copy.permissionSets(
      formatRolePatterns(offered.rolePatterns),
    );
    const setUp = buttonOf("portal-set-up", copy.setUp);
    setUp.addEventListener("click", () => {
      ports.openSetupLink(formatSetupPayload(offered));
    });
    offerBox.replaceChildren(note, where, permissionSets, setUp);
    offerBox.hidden = false;
  };

  approve.addEventListener("click", () => {
    if (busy) return;
    if (portalPlan !== null && portalTarget !== null) {
      const portal = portalTarget;
      const pendingPortal = approvePortalSetup({
        ports,
        portal,
        plan: portalPlan,
        onConnecting: (added) => {
          hideProposal();
          setMessage(added ? copy.setup.portalAdded : copy.setup.signingIn);
          setActions([close]);
        },
      }).catch((): PortalApproval => ({ ok: false, code: "SETUP_FAILED" }));
      busy = true;
      approve.disabled = true;
      cancel.disabled = true;
      void finishPortalApprove(pendingPortal, portal);
      return;
    }
    if (location === null || plan === null) return;
    if (plan.kind !== "existing" && plan.kind !== "new") return;
    const pending = approveOrganizationSetup({
      ports,
      location,
      plan,
      onConnecting: () => {
        hideProposal();
        setMessage(copy.setup.signingIn);
        setActions([close]);
      },
    }).catch((): SetupApproval => ({ ok: false, code: "SETUP_FAILED" }));
    busy = true;
    declinable = false;
    approve.disabled = true;
    cancel.disabled = true;
    void finishApprove(pending);
  });

  cancel.addEventListener("click", () => {
    if (!declinable || location === null) {
      ports.close();
      return;
    }
    approve.disabled = true;
    cancel.disabled = true;
    void ports
      .send({
        protocolVersion: 1,
        requestId: crypto.randomUUID(),
        type: "ORGANIZATION_DECLINE",
        payload: { location },
      })
      .catch(() => null)
      .then(() => {
        if (!stopped) ports.close();
      });
  });

  signInAgain.addEventListener("click", () => {
    void ports.connect(providerId).then((connected) => {
      if (!stopped && connected && portalTarget !== null) showPortalConnected();
    });
  });

  apply.addEventListener("click", () => {
    if (
      applyingAt !== null ||
      shown === null ||
      shown.checkedAt === null ||
      shown.document === null
    )
      return;
    const checkedAt = shown.checkedAt;
    applyingAt = checkedAt;
    apply.disabled = true;
    void finishApply(ports.apply(shown.document, checkedAt));
  });

  const startPortal = async (target: SetupPortal): Promise<void> => {
    portalTarget = target;
    intro.hidden = false;
    intro.textContent = copy.setup.portalIntro;
    guide.hidden = true;
    portalList.hidden = false;
    more.hidden = false;
    for (const value of [account, role, bucket]) {
      value.hidden = true;
      value.previousElementSibling?.setAttribute("hidden", "");
    }
    startUrl.textContent = target.startUrl;
    region.textContent = target.region;

    let settings: ProviderIntegrationSettings | null;
    let stored: ManualIniRead;
    try {
      settings = await ports.readProviders();
      stored = await ports.readManualIni();
    } catch {
      settings = null;
      stored = { kind: "unreadable" };
    }
    if (settings === null) {
      setMessage(copy.setup.failed);
      setActions([cancel]);
      return;
    }

    const plan = planPortalSetup(settings, target, stored);
    if (plan.kind === "existing" || plan.kind === "new") {
      portalPlan = plan;
      existing.textContent =
        plan.kind === "new"
          ? copy.setup.portalAdding
          : copy.setup.portalExisting;
      existing.hidden = false;
      setActions([approve, cancel]);
    } else if (plan.kind === "refused") {
      setMessage(providerCopy(locale).iniWriteBackRefused(plan.sessionName));
      setActions([cancel]);
    } else if (plan.kind === "disabled") {
      setMessage(copy.setup.disabled);
      setActions([cancel]);
    } else if (plan.kind === "full") {
      setMessage(copy.setup.full);
      setActions([cancel]);
    } else {
      setMessage(copy.setup.failed);
      setActions([cancel]);
    }
  };

  const start = async (): Promise<void> => {
    if (!parsed.ok) {
      setMessage(
        parsed.code === "SETUP_LINK_NEWER"
          ? copy.setup.newer
          : copy.setup.invalid,
      );
      setActions([close]);
      return;
    }
    if ("portal" in parsed) {
      await startPortal(parsed.portal);
      return;
    }
    location = parsed.location;
    intro.hidden = false;
    portalList.hidden = false;
    more.hidden = false;
    startUrl.textContent = location.startUrl;
    region.textContent = location.region;
    account.textContent = location.accountId;
    role.textContent = formatRolePatterns(location.rolePatterns);
    bucket.textContent = describeOrganizationObject(location);

    let settings: ProviderIntegrationSettings | null;
    try {
      settings = await ports.readProviders();
    } catch {
      settings = null;
    }
    if (settings === null) {
      setMessage(copy.setup.failed);
      setActions([cancel]);
      return;
    }

    plan = planOrganizationSetup(settings, location);
    if (plan.kind === "existing") {
      existing.hidden = false;
      declinable = true;
      setActions([approve, cancel]);
    } else if (plan.kind === "new") {
      existing.textContent = copy.setup.adding;
      existing.hidden = false;
      declinable = true;
      setActions([approve, cancel]);
    } else if (plan.kind === "disabled") {
      setMessage(copy.setup.disabled);
      setActions([cancel]);
    } else {
      setMessage(copy.setup.full);
      setActions([cancel]);
    }
  };

  const stop = (): void => {
    stopped = true;
    generation += 1;
    unwatch?.();
    unwatch = null;
  };

  return { element: root, start, stop };
};
