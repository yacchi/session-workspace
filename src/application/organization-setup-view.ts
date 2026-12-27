import type { Locale } from "../domain/locale";
import {
  organizationBucketName,
  parseSetupPayload,
  sameOrganizationLocation,
  type OrganizationLocation,
} from "../domain/organization-location";
import { formatRolePatterns } from "../domain/fetch-identity-pattern";
import type { OrganizationRecord } from "../domain/organization-record";
import type { ProviderIntegrationSettings } from "../domain/provider-integration";
import { sha256Hex } from "../domain/script";
import { organizationCopy } from "./organization-copy";
import { createGuideLink } from "./guide-link";
import { createOrganizationReviewView } from "./organization-review-view";
import {
  applyOrganizationAndConnect,
  type ApplyConnectPorts,
} from "./organization-apply-connect";
import {
  approveOrganizationSetup,
  planOrganizationSetup,
  type SetupApproval,
  type SetupPlan,
  type SetupPorts,
} from "./organization-setup-flow";

const buttonOf = (id: string, label: string): HTMLButtonElement => {
  const node = document.createElement("button");
  node.id = `organization-setup-${id}`;
  node.type = "button";
  node.textContent = label;
  return node;
};

const detailValue = (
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

export const createOrganizationSetupView = (options: {
  locale: Locale;
  fragment: string;
  ports: SetupPorts;
}): { readonly element: HTMLElement; start(): Promise<void> } => {
  const { locale, fragment, ports } = options;
  const copy = organizationCopy(locale);

  let location: OrganizationLocation | null = null;
  let declinable = false;
  let plan: SetupPlan | null = null;
  let providerId = "";
  let busy = false;
  let applyingAt: number | null = null;
  let generation = 0;
  let watched = false;
  let latest: OrganizationRecord | null = null;
  let shown: OrganizationRecord | null = null;
  let unconnected = false;

  const root = document.createElement("main");
  root.id = "organization-setup";
  root.className = "organization-setup";

  const title = document.createElement("h1");
  title.id = "organization-setup-title";
  title.textContent = copy.setup.title;

  const intro = document.createElement("p");
  intro.id = "organization-setup-intro";
  const introText = document.createElement("span");
  introText.textContent = `${copy.setup.intro} `;
  intro.append(introText, createGuideLink(locale, "admin#member-view").element);
  intro.hidden = true;

  const details = document.createElement("dl");
  details.id = "organization-setup-details";
  details.hidden = true;
  const startUrl = detailValue(details, copy.setup.startUrl, "start-url");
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

  const connectNote = document.createElement("p");
  connectNote.id = "organization-setup-not-connected";
  connectNote.textContent = copy.notConnected;
  connectNote.hidden = true;

  const review = createOrganizationReviewView({ locale });
  const reviewBox = document.createElement("div");
  reviewBox.id = "organization-setup-review";
  reviewBox.hidden = true;
  reviewBox.append(review.element);

  const actions = document.createElement("div");
  actions.id = "organization-setup-actions";

  const approve = buttonOf("approve", copy.setup.approve);
  const cancel = buttonOf("cancel", copy.setup.cancel);
  const signInAgain = buttonOf("sign-in-again", copy.setup.signInAgain);
  const apply = buttonOf("apply", copy.apply);
  const openSettings = buttonOf("open-settings", copy.setup.openSettings);

  root.append(
    title,
    intro,
    details,
    existing,
    message,
    connectNote,
    reviewBox,
    actions,
  );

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
    connectNote.hidden = true;
    hideReview();
    setActions([]);

    const status = record.status;
    if (status === null) {
      setMessage(copy.setup.reading);
    } else if (status === "waiting-for-sign-in") {
      setMessage(copy.setup.signingIn);
      setActions([signInAgain]);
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
      setActions([apply]);
    } else if (status === "awaiting-review") {
      setMessage(copy.status["awaiting-review"]);
    } else if (status === "applied") {
      setMessage(copy.setup.applied);
      connectNote.hidden = !unconnected;
      setActions([openSettings]);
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

  const follow = (): void => {
    ports.readRecord().then(
      (record) => {
        if (!watched) onRecord(record);
      },
      () => undefined,
    );
    ports.watchRecord((record) => {
      watched = true;
      onRecord(record);
    });
  };

  const applyPorts: ApplyConnectPorts = {
    requestOrigins: (origins) => ports.requestOrigins(origins),
    approve: async (checkedAt) => {
      const answer = await ports.send({
        protocolVersion: 1,
        requestId: crypto.randomUUID(),
        type: "ORGANIZATION_APPROVE",
        payload: { checkedAt },
      });
      return answer?.ok === true;
    },
    readConnections: () => ports.readConnections(),
    connect: (id) => ports.connect(id),
  };

  const finishApply = async (
    pending: ReturnType<typeof applyOrganizationAndConnect>,
  ): Promise<void> => {
    const outcome = await pending;
    if (outcome.applied) {
      unconnected = outcome.notConnected.length > 0;
      connectNote.hidden = !unconnected || shown?.status !== "applied";
      return;
    }
    applyingAt = null;
    if (latest !== null) void show(latest);
  };

  const finishApprove = async (
    pending: Promise<SetupApproval>,
  ): Promise<void> => {
    const answer = await pending;
    if (!answer.ok) {
      existing.hidden = true;
      const messages: Record<
        Extract<SetupApproval, { ok: false }>["code"],
        string
      > = {
        PERMISSION_DENIED: copy.setup.permissionDenied,
        PROVIDER_DISABLED: copy.setup.disabled,
        PROVIDERS_FULL: copy.setup.full,
        SAVE_FAILED: copy.setup.failed,
        SETUP_FAILED: copy.setup.failed,
      };
      setMessage(messages[answer.code]);
      cancel.disabled = false;
      setActions([cancel]);
      return;
    }
    providerId = answer.providerId;
    existing.hidden = true;
    setMessage(copy.setup.signingIn);
    setActions([signInAgain]);
    follow();
  };

  approve.addEventListener("click", () => {
    if (busy || location === null || plan === null) return;
    if (plan.kind !== "existing" && plan.kind !== "new") return;
    const pending = approveOrganizationSetup({
      ports,
      location,
      plan,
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
      .then(() => ports.close());
  });

  signInAgain.addEventListener("click", () => {
    void ports.connect(providerId);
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
    void finishApply(
      applyOrganizationAndConnect(applyPorts, shown.document, checkedAt),
    );
  });

  openSettings.addEventListener("click", () => {
    ports.openOptions();
  });

  const start = async (): Promise<void> => {
    const parsed = parseSetupPayload(fragment);
    if (!parsed.ok) {
      setMessage(
        parsed.code === "SETUP_LINK_NEWER"
          ? copy.setup.newer
          : copy.setup.invalid,
      );
      return;
    }
    location = parsed.location;
    intro.hidden = false;
    details.hidden = false;
    startUrl.textContent = location.startUrl;
    region.textContent = location.region;
    account.textContent = location.accountId;
    role.textContent = formatRolePatterns(location.rolePatterns);
    bucket.textContent = organizationBucketName(location);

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

  return { element: root, start };
};
