import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createOrganizationSettingsSection,
  organizationSectionAvailable,
  type OrganizationSettingsSection,
} from "../src/application/organization-settings-section";
import { organizationCopy } from "../src/application/organization-copy";
import type { OrganizationOffer } from "../src/application/organization-offers";
import {
  EMPTY_ORGANIZATION_RECORD,
  type OrganizationRecord,
  type OrganizationSetup,
} from "../src/domain/organization-record";
import {
  formatSetupPayload,
  type OrganizationLocation,
} from "../src/domain/organization-location";
import type { OrganizationDocument } from "../src/domain/organization-document";
import type { ApplyConnectOutcome } from "../src/application/organization-apply-connect";
import type {
  OrganizationRequest,
  OrganizationResponse,
} from "../src/shared/organization-messages";
import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";

const NOW = Date.UTC(2026, 11, 15, 12);
const SCRIPT = "export default () => {}";

const location: OrganizationLocation = {
  startUrl: "https://example.awsapps.com/start",
  region: "us-east-1",
  accountId: "210987654321",
  rolePatterns: ["ConfigReader"],
};
const policy: OrganizationLocation = {
  startUrl: "https://example.awsapps.com/start",
  region: "us-east-1",
  accountId: "111122223333",
  rolePatterns: ["User*", "GroupReaders"],
};
const setup: OrganizationSetup = {
  providerId: "s3-org-roles",
  location,
  approved: false,
};
const document: OrganizationDocument = {
  version: 1,
  script: { source: SCRIPT },
};

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((next) => {
    resolve = next;
  });
  return { promise, resolve };
};

const flush = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 0));

const nodesIn = (root: FakeElement): FakeElement[] =>
  root.children.flatMap((child) => [child, ...nodesIn(child)]);

const byId = (root: FakeElement, id: string): FakeElement => {
  const found = nodesIn(root).find((node) => node.id === id);
  if (!found) throw new Error(`missing #${id}`);
  return found;
};

const reviewOf = (root: FakeElement): FakeElement => {
  const found = nodesIn(root).find(
    (node) => node.className === "organization-review",
  );
  if (!found) throw new Error("missing review view");
  return found;
};

const offerRowsOf = (root: FakeElement): FakeElement[] =>
  nodesIn(root).filter((node) => node.className === "organization-offer");

const setUpButtonsOf = (root: FakeElement): FakeElement[] =>
  nodesIn(root).filter(
    (node) => node.className === "organization-offer-set-up",
  );

const visible = (node: FakeElement): boolean => !node.hidden;

const ok: OrganizationResponse = {
  protocolVersion: 1,
  requestId: "ok",
  ok: true,
  code: null,
};

const makeSend = () =>
  vi.fn<(request: OrganizationRequest) => Promise<OrganizationResponse | null>>(
    () => Promise.resolve(ok),
  );

type Apply = (
  document: OrganizationDocument,
  checkedAt: number,
) => Promise<ApplyConnectOutcome>;

const approveThrough =
  (send: ReturnType<typeof makeSend>): Apply =>
  async (_document, checkedAt) => {
    const response = await send({
      protocolVersion: 1,
      requestId: crypto.randomUUID(),
      type: "ORGANIZATION_APPROVE",
      payload: { checkedAt },
    });
    return response?.ok === true
      ? { applied: true, notConnected: [] }
      : { applied: false };
  };

const mount = (
  send = makeSend(),
  onOpenScript = vi.fn<(source: string) => void>(),
  onOpenSetup = vi.fn<(payload: string) => void>(),
  apply: Apply = approveThrough(send),
): {
  section: OrganizationSettingsSection;
  root: FakeElement;
  send: ReturnType<typeof makeSend>;
  onOpenScript: ReturnType<typeof vi.fn<(source: string) => void>>;
  onOpenSetup: ReturnType<typeof vi.fn<(payload: string) => void>>;
} => {
  const section = createOrganizationSettingsSection({
    locale: "en",
    send,
    apply,
    onOpenScript,
    onOpenSetup,
  });
  return {
    section,
    root: section.element as unknown as FakeElement,
    send,
    onOpenScript,
    onOpenSetup,
  };
};

const awaitingRecord: OrganizationRecord = {
  ...EMPTY_ORGANIZATION_RECORD,
  setup,
  source: "setup",
  status: "awaiting-review",
  checkedAt: NOW - 1000,
  document,
};

const managedRecord: OrganizationRecord = {
  ...EMPTY_ORGANIZATION_RECORD,
  source: "managed",
  status: "applied",
  document,
};

const iniOffer = (
  sessionName: string,
  offerLocation: OrganizationLocation,
  providerReady: boolean,
): OrganizationOffer => ({
  origin: "ini",
  sessionName,
  location: offerLocation,
  providerReady,
});

const copy = organizationCopy("en");

beforeEach(() => {
  installFakeDocument();
});

afterEach(() => {
  removeFakeDocument();
  vi.restoreAllMocks();
});

describe("the options page's Organization section", () => {
  it("shows no details while no organization is set up", () => {
    const { section, root } = mount();
    section.show({
      record: EMPTY_ORGANIZATION_RECORD,
      offers: [iniOffer("corp", policy, true)],
      installedScriptSha256: null,
      scriptSha256: null,
    });

    expect(visible(byId(root, "organization-details"))).toBe(false);
    expect(offerRowsOf(root)).toHaveLength(1);
  });

  it("shows the setup source with no status while the setup is not read yet", () => {
    const { section, root } = mount();
    section.show({
      record: { ...EMPTY_ORGANIZATION_RECORD, setup },
      offers: [],
      installedScriptSha256: null,
      scriptSha256: null,
    });

    expect(byId(root, "organization-source").textContent).toBe(
      copy.fromSetup(location.accountId, location.startUrl),
    );
    const status = byId(root, "organization-status");
    expect(visible(status)).toBe(false);
    expect(status.textContent).toBe("");
    expect(visible(byId(root, "organization-refresh"))).toBe(true);
    expect(visible(byId(root, "organization-forget"))).toBe(true);
  });

  it("shows an awaiting review record with its review and Apply", () => {
    const { section, root } = mount();
    section.show({
      record: awaitingRecord,
      offers: [],
      installedScriptSha256: null,
      scriptSha256: null,
    });

    expect(byId(root, "organization-status").textContent).toBe(
      copy.status["awaiting-review"],
    );
    expect(
      nodesIn(root).some((node) => node.id === "organization-certificate"),
    ).toBe(false);
    expect(visible(byId(root, "organization-apply"))).toBe(true);
    expect(
      nodesIn(root).filter((node) => node.textContent === copy.reviewIntro),
    ).toHaveLength(1);
    expect(visible(reviewOf(root))).toBe(true);
    const code = nodesIn(reviewOf(root)).find(
      (node) => node.tagName === "code",
    );
    expect(code?.textContent).toBe(SCRIPT);
  });

  it("shows the permission set ambiguous status of a setup record", () => {
    const { section, root } = mount();
    section.show({
      record: {
        ...EMPTY_ORGANIZATION_RECORD,
        setup,
        source: "setup",
        status: "permission-set-ambiguous",
      },
      offers: [],
      installedScriptSha256: null,
      scriptSha256: null,
    });

    expect(byId(root, "organization-status").textContent).toBe(
      copy.status["permission-set-ambiguous"],
    );
  });

  it("sends the checkedAt of the record shown on Apply", async () => {
    const { section, root, send } = mount();
    section.show({
      record: awaitingRecord,
      offers: [],
      installedScriptSha256: null,
      scriptSha256: null,
    });

    byId(root, "organization-apply").dispatch("click");
    await flush();

    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({
      protocolVersion: 1,
      requestId: expect.any(String),
      type: "ORGANIZATION_APPROVE",
      payload: { checkedAt: NOW - 1000 },
    });
  });

  it("starts the apply within the click and says when applied providers are not connected", async () => {
    const pending = deferred<ApplyConnectOutcome>();
    const apply = vi.fn<Apply>(() => pending.promise);
    const { section, root } = mount(makeSend(), vi.fn(), vi.fn(), apply);
    section.show({
      record: awaitingRecord,
      offers: [],
      installedScriptSha256: null,
      scriptSha256: null,
    });
    const note = byId(root, "organization-not-connected");
    expect(visible(note)).toBe(false);

    byId(root, "organization-apply").dispatch("click");
    expect(apply).toHaveBeenCalledWith(document, NOW - 1000);

    pending.resolve({ applied: true, notConnected: ["s3-org-roles"] });
    await flush();
    expect(visible(note)).toBe(true);
    expect(note.textContent).toBe(copy.notConnected);
    expect(visible(byId(root, "organization-error"))).toBe(false);
  });

  it("shows no connection note when every applied provider connected", async () => {
    const apply = vi.fn<Apply>(async () => ({
      applied: true,
      notConnected: [],
    }));
    const { section, root } = mount(makeSend(), vi.fn(), vi.fn(), apply);
    section.show({
      record: awaitingRecord,
      offers: [],
      installedScriptSha256: null,
      scriptSha256: null,
    });
    byId(root, "organization-apply").dispatch("click");
    await flush();
    expect(visible(byId(root, "organization-not-connected"))).toBe(false);
  });

  it("disables Apply while its request is in flight and sends nothing on a second click", async () => {
    const pending = deferred<OrganizationResponse | null>();
    const send = makeSend();
    send.mockReturnValueOnce(pending.promise);
    const { section, root } = mount(send);
    section.show({
      record: awaitingRecord,
      offers: [],
      installedScriptSha256: null,
      scriptSha256: null,
    });
    const apply = byId(root, "organization-apply");

    apply.dispatch("click");
    expect(apply.disabled).toBe(true);
    apply.dispatch("click");
    expect(send).toHaveBeenCalledTimes(1);

    pending.resolve(null);
    await flush();
    expect(apply.disabled).toBe(false);
    expect(visible(byId(root, "organization-error"))).toBe(true);
    expect(byId(root, "organization-error").textContent).toBe(
      copy.status.unreadable,
    );
  });

  it("shows the unreadable error for a response that is not ok", async () => {
    const send = makeSend();
    send.mockResolvedValueOnce({
      protocolVersion: 1,
      requestId: "stale",
      ok: false,
      code: "STALE",
    });
    const { section, root } = mount(send);
    section.show({
      record: awaitingRecord,
      offers: [],
      installedScriptSha256: null,
      scriptSha256: null,
    });

    byId(root, "organization-apply").dispatch("click");
    await flush();

    expect(visible(byId(root, "organization-error"))).toBe(true);
    expect(byId(root, "organization-error").textContent).toBe(
      copy.status.unreadable,
    );
  });

  it("hides Check again and Stop using for a managed record even when a setup is present", () => {
    const { section, root } = mount();
    section.show({
      record: { ...managedRecord, setup },
      offers: [],
      installedScriptSha256: "a",
      scriptSha256: "a",
    });

    expect(byId(root, "organization-source").textContent).toBe(copy.fromPolicy);
    expect(visible(byId(root, "organization-refresh"))).toBe(false);
    expect(visible(byId(root, "organization-forget"))).toBe(false);
    expect(visible(byId(root, "organization-forget-help"))).toBe(false);
  });

  it("offers the script only while active and when the hashes differ", () => {
    const { section, root, onOpenScript } = mount();
    section.show({
      record: managedRecord,
      offers: [],
      installedScriptSha256: "a",
      scriptSha256: "b",
    });
    const open = byId(root, "organization-open-script");
    expect(visible(open)).toBe(true);
    open.dispatch("click");
    expect(onOpenScript).toHaveBeenCalledWith(SCRIPT);

    section.show({
      record: managedRecord,
      offers: [],
      installedScriptSha256: "a",
      scriptSha256: "a",
    });
    expect(visible(open)).toBe(false);

    section.show({
      record: managedRecord,
      offers: [],
      installedScriptSha256: "a",
      scriptSha256: null,
    });
    expect(visible(open)).toBe(false);
  });

  it("hides the script offer while the setup awaits review", () => {
    const { section, root } = mount();
    section.show({
      record: awaitingRecord,
      offers: [],
      installedScriptSha256: "a",
      scriptSha256: "b",
    });

    expect(visible(byId(root, "organization-open-script"))).toBe(false);
    expect(visible(reviewOf(root))).toBe(true);
  });

  it("keeps the status line empty for a managed record with no status", () => {
    const { section, root } = mount();
    section.show({
      record: { ...managedRecord, status: null },
      offers: [],
      installedScriptSha256: null,
      scriptSha256: null,
    });

    const status = byId(root, "organization-status");
    expect(visible(status)).toBe(false);
    expect(status.textContent).toBe("");
  });

  it("names the number of skipped items", () => {
    const { section, root } = mount();
    section.show({
      record: {
        ...managedRecord,
        skipped: ["provider:roles", "tagRule:prod"],
      },
      offers: [],
      installedScriptSha256: null,
      scriptSha256: null,
    });

    expect(byId(root, "organization-skipped").textContent).toBe(
      copy.skipped(2),
    );
  });

  it("shows the policy offer alone", () => {
    const { section, root, send, onOpenSetup } = mount();
    section.show({
      record: { ...EMPTY_ORGANIZATION_RECORD, policyLocation: policy },
      offers: [iniOffer("corp", location, true)],
      installedScriptSha256: null,
      scriptSha256: null,
    });

    const rows = offerRowsOf(root);
    expect(rows).toHaveLength(1);
    expect(visible(byId(root, "organization-offers"))).toBe(true);
    expect(
      nodesIn(rows[0] as FakeElement).find(
        (node) => node.className === "organization-offer-origin",
      )?.textContent,
    ).toBe(copy.policyOffer);
    expect(
      nodesIn(rows[0] as FakeElement).find(
        (node) => node.className === "organization-offer-location",
      )?.textContent,
    ).toBe(copy.fromSetup("111122223333", "https://example.awsapps.com/start"));
    expect(
      nodesIn(rows[0] as FakeElement).find(
        (node) => node.className === "organization-offer-permission-sets",
      )?.textContent,
    ).toBe(copy.permissionSets("User*, GroupReaders"));
    expect(
      nodesIn(root).some((node) => node.textContent?.includes("corp")),
    ).toBe(false);

    const [setUp] = setUpButtonsOf(root);
    expect(setUp?.textContent).toBe(copy.setUp);
    setUp?.dispatch("click");
    expect(onOpenSetup).toHaveBeenCalledExactlyOnceWith(
      formatSetupPayload(policy),
    );
    expect(send).not.toHaveBeenCalled();
  });

  it("holds the policy offer and offers no Stop using once the policy's setup is current", () => {
    const { section, root } = mount();
    section.show({
      record: {
        ...EMPTY_ORGANIZATION_RECORD,
        setup: { providerId: "p", location: policy, approved: true },
        source: "setup",
        policyLocation: policy,
      },
      offers: [],
      installedScriptSha256: null,
      scriptSha256: null,
    });

    expect(offerRowsOf(root)).toHaveLength(0);
    expect(visible(byId(root, "organization-offers"))).toBe(false);
    expect(visible(byId(root, "organization-forget"))).toBe(false);
    expect(visible(byId(root, "organization-forget-help"))).toBe(false);
    expect(visible(byId(root, "organization-refresh"))).toBe(true);
  });

  it("lists a config file offer that differs from the setup, without Set up when its provider is not connected", () => {
    const { section, root } = mount();
    section.show({
      record: {
        ...EMPTY_ORGANIZATION_RECORD,
        setup,
        source: "setup",
        status: "applied",
        document,
      },
      offers: [
        iniOffer("same", location, true),
        iniOffer("other", policy, false),
      ],
      installedScriptSha256: null,
      scriptSha256: null,
    });

    const rows = offerRowsOf(root);
    expect(rows).toHaveLength(1);
    const row = rows[0] as FakeElement;
    expect(
      nodesIn(row).find(
        (node) => node.className === "organization-offer-origin",
      )?.textContent,
    ).toBe(copy.iniOffer("other"));
    expect(
      nodesIn(row).find(
        (node) => node.className === "organization-offer-connect-first",
      )?.textContent,
    ).toBe(copy.connectFirst("other"));
    expect(setUpButtonsOf(root)).toHaveLength(0);
  });

  it("shows a ready config file offer in the not set up state with a Set up button", () => {
    const { section, root, onOpenSetup } = mount();
    section.show({
      record: EMPTY_ORGANIZATION_RECORD,
      offers: [iniOffer("corp", policy, true)],
      installedScriptSha256: null,
      scriptSha256: null,
    });

    expect(offerRowsOf(root)).toHaveLength(1);
    const [setUp] = setUpButtonsOf(root);
    setUp?.dispatch("click");
    expect(onOpenSetup).toHaveBeenCalledExactlyOnceWith(
      formatSetupPayload(policy),
    );
  });

  it("shows no offers for a managed record even when offers are given", () => {
    const { section, root } = mount();
    section.show({
      record: { ...managedRecord, policyLocation: policy },
      offers: [iniOffer("corp", location, true)],
      installedScriptSha256: null,
      scriptSha256: null,
    });

    expect(offerRowsOf(root)).toHaveLength(0);
    expect(visible(byId(root, "organization-offers"))).toBe(false);
  });

  it("shows a discovered offer with its own origin sentence and the Set up button", () => {
    const { section, root } = mount();
    section.show({
      record: { ...EMPTY_ORGANIZATION_RECORD, discovered: [location] },
      offers: [
        {
          origin: "discovered",
          sessionName: null,
          location,
          providerReady: true,
        },
      ],
      installedScriptSha256: null,
      scriptSha256: null,
    });

    expect(offerRowsOf(root)).toHaveLength(1);
    expect(
      nodesIn(root)
        .filter((node) => node.className === "organization-offer-origin")
        .map((node) => node.textContent),
    ).toEqual([copy.discoveredOffer]);
    expect(setUpButtonsOf(root)).toHaveLength(1);
  });

  it("replaces the offers on every show, leaving none once the last show has none", () => {
    const { section, root } = mount();
    const shown = (offers: OrganizationOffer[]) =>
      section.show({
        record: EMPTY_ORGANIZATION_RECORD,
        offers,
        installedScriptSha256: null,
        scriptSha256: null,
      });

    shown([iniOffer("one", location, true), iniOffer("two", policy, true)]);
    expect(offerRowsOf(root)).toHaveLength(2);

    shown([iniOffer("one", location, true)]);
    expect(offerRowsOf(root)).toHaveLength(1);

    shown([]);
    expect(offerRowsOf(root)).toHaveLength(0);
    expect(visible(byId(root, "organization-offers"))).toBe(false);
  });
});

describe("when the Organization section is offered", () => {
  it("is not offered with no record and no config file entry", () => {
    expect(organizationSectionAvailable(EMPTY_ORGANIZATION_RECORD, [])).toBe(
      false,
    );
  });

  it("is offered for a browser policy, a config file entry, a setup or a document", () => {
    expect(
      organizationSectionAvailable(
        { ...EMPTY_ORGANIZATION_RECORD, policyLocation: policy },
        [],
      ),
    ).toBe(true);
    expect(
      organizationSectionAvailable(EMPTY_ORGANIZATION_RECORD, [
        iniOffer("corp", location, false),
      ]),
    ).toBe(true);
    expect(
      organizationSectionAvailable({ ...EMPTY_ORGANIZATION_RECORD, setup }, []),
    ).toBe(true);
    expect(organizationSectionAvailable(awaitingRecord, [])).toBe(true);
    expect(organizationSectionAvailable(managedRecord, [])).toBe(true);
  });
});
