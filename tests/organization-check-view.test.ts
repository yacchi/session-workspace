import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { organizationCopy } from "../src/application/organization-copy";
import {
  createOrganizationCheckView,
  type CheckPorts,
} from "../src/application/organization-check-view";
import { planOrganizationSetup } from "../src/application/organization-setup-flow";
import type { ProviderConnections } from "../src/application/organization-apply-connect";
import {
  organizationBucketOrigin,
  parseSetupPayload,
  type OrganizationLocation,
} from "../src/domain/organization-location";
import type { OrganizationDocument } from "../src/domain/organization-document";
import {
  defaultProviderIntegrationSettings,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import type {
  OrganizationCheck,
  OrganizationCheckResponse,
} from "../src/shared/organization-messages";
import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";

const review = vi.hoisted(() => ({
  show: vi.fn(),
  clear: vi.fn(),
  setLocale: vi.fn(),
}));

vi.mock("../src/application/organization-review-view", async () => {
  const { FakeElement } = await import("./fake-dom");
  return {
    createOrganizationReviewView: () => ({
      element: new FakeElement("div"),
      ...review,
    }),
  };
});

const copy = organizationCopy("en");
const LOCATION: OrganizationLocation = {
  startUrl: "https://example.awsapps.com/start",
  region: "us-east-1",
  accountId: "111122223333",
  rolePatterns: ["ConfigReader"],
};
const FRAGMENT =
  "#v=1&sso_start_url=https%3A%2F%2Fexample.awsapps.com%2Fstart&sso_region=us-east-1&sso_account_id=111122223333&sso_role_name=ConfigReader";
const PORTAL_FRAGMENT =
  "#v=2&sso_start_url=https%3A%2F%2Fexample.awsapps.com%2Fstart&sso_region=us-east-1";
const DOCUMENT = {
  version: 1,
  script: { source: "x" },
} as OrganizationDocument;

const newSettings = (): ProviderIntegrationSettings => {
  const plan = planOrganizationSetup(
    defaultProviderIntegrationSettings(),
    LOCATION,
    () => "00000000-0000-4000-8000-000000000001",
  );
  if (plan.kind !== "new") throw new Error("fixture");
  return plan.settings;
};

const connectedSettings = (): {
  settings: ProviderIntegrationSettings;
  providerId: string;
} => {
  const settings = newSettings();
  const plan = planOrganizationSetup(settings, LOCATION);
  if (plan.kind !== "existing") throw new Error("fixture");
  return { settings: plan.settings, providerId: plan.providerId };
};

const connectedAuths = (providerId: string): ProviderConnections => ({
  settings: connectedSettings().settings,
  auths: [
    { providerId, authState: "connected" },
  ] as unknown as ProviderConnections["auths"],
});

const success = (): OrganizationCheckResponse => ({
  protocolVersion: 1,
  requestId: "r",
  ok: true,
  code: null,
  check: {
    patterns: [{ pattern: "ConfigReader", matches: ["ConfigReader"] }],
    selected: "resolved",
    selectedRole: "ConfigReader",
    reads: [{ roleName: "ConfigReader", status: "valid" }],
    truncated: false,
    document: DOCUMENT,
  },
});

const answerWith = (
  check: Partial<OrganizationCheck>,
): OrganizationCheckResponse => {
  const base = success();
  if (!base.ok) throw new Error("fixture");
  return { ...base, check: { ...base.check, ...check } };
};

const makePorts = (
  options: {
    settings?: ProviderIntegrationSettings | null;
    connections?: ProviderConnections | null;
    granted?: boolean;
    answer?: OrganizationCheckResponse | null;
  } = {},
) => {
  const { settings, providerId } = connectedSettings();
  return {
    readProviders: vi.fn(async () =>
      options.settings === undefined ? settings : options.settings,
    ),
    readConnections: vi.fn(async () =>
      options.connections === undefined
        ? connectedAuths(providerId)
        : options.connections,
    ),
    requestOrigins: vi.fn(async () => options.granted ?? true),
    check: vi.fn(async () =>
      options.answer === undefined ? success() : options.answer,
    ),
    openSetupInNewTab: vi.fn(),
    close: vi.fn(),
  };
};

type Ports = ReturnType<typeof makePorts>;

const mount = (ports: Ports, fragment = FRAGMENT) =>
  createOrganizationCheckView({
    locale: "en",
    fragment,
    ports: ports as unknown as CheckPorts,
  });

const byId = (root: FakeElement, id: string): FakeElement | undefined => {
  for (const child of root.children) {
    if (child.id === id) return child;
    const found = byId(child, id);
    if (found) return found;
  }
  return undefined;
};

const el = (view: { element: HTMLElement }, id: string): FakeElement => {
  const found = byId(view.element as unknown as FakeElement, id);
  if (!found) throw new Error(`missing ${id}`);
  return found;
};

const text = (view: { element: HTMLElement }, id: string): string =>
  el(view, id).textContent ?? "";

const flush = async (): Promise<void> => {
  for (let i = 0; i < 5; i++)
    await new Promise((resolve) => setTimeout(resolve, 0));
};

const deferred = <T>() => {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

beforeEach(() => {
  installFakeDocument();
  vi.clearAllMocks();
});

afterEach(() => {
  removeFakeDocument();
});

describe("organization check view", () => {
  it("without a connected provider, offers the portal in a new tab and checks nothing", async () => {
    const ports = makePorts({ settings: newSettings(), connections: null });
    const view = mount(ports);
    await view.start();
    await flush();
    expect(el(view, "organization-setup-check").hidden).toBe(true);
    expect(el(view, "organization-check-needs-portal").hidden).toBe(false);

    el(view, "organization-setup-check-add-portal").dispatch("click");
    expect(ports.openSetupInNewTab).toHaveBeenCalledTimes(1);
    const payload = ports.openSetupInNewTab.mock.calls[0]?.[0] as string;
    expect(parseSetupPayload(payload)).toEqual({
      ok: true,
      portal: {
        startUrl: "https://example.awsapps.com/start",
        region: "us-east-1",
      },
    });
    expect(ports.requestOrigins).not.toHaveBeenCalled();
    expect(ports.check).not.toHaveBeenCalled();
  });

  it("reads nothing before Check and asks for the bucket origin inside the click", async () => {
    const ports = makePorts();
    const view = mount(ports);
    await view.start();
    await flush();
    expect(ports.requestOrigins).not.toHaveBeenCalled();
    expect(ports.check).not.toHaveBeenCalled();

    el(view, "organization-setup-check").dispatch("click");
    expect(ports.requestOrigins).toHaveBeenCalledTimes(1);
    expect(ports.requestOrigins).toHaveBeenCalledWith([
      organizationBucketOrigin(LOCATION),
    ]);
    expect(ports.check).not.toHaveBeenCalled();

    await flush();
    expect(ports.check).toHaveBeenCalledTimes(1);
    expect(ports.check).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "CHECK_ORGANIZATION",
        payload: {
          location: LOCATION,
          providerId: connectedSettings().providerId,
        },
      }),
    );
  });

  it("does not check when the bucket origin is refused", async () => {
    const ports = makePorts({ granted: false });
    const view = mount(ports);
    await view.start();
    el(view, "organization-setup-check").dispatch("click");
    await flush();
    expect(ports.check).not.toHaveBeenCalled();
    expect(text(view, "organization-check-message")).toBe(
      copy.setup.permissionDenied,
    );
  });

  it("says success only when the selected set and every read are valid", async () => {
    const ports = makePorts();
    const view = mount(ports);
    await view.start();
    el(view, "organization-setup-check").dispatch("click");
    await flush();
    expect(text(view, "organization-check-overall")).toBe(copy.check.success);
    expect(el(view, "organization-check-overall").dataset.state).toBe(
      "success",
    );
    expect(text(view, "organization-check-selected")).toBe(
      copy.check.selectedUsed("ConfigReader"),
    );
    expect(review.show).toHaveBeenCalledWith({
      document: DOCUMENT,
      installedScriptSha256: null,
      scriptSha256: null,
    });
  });

  it("warns when a matched set cannot be read even though the selected one can", async () => {
    const ports = makePorts({
      answer: answerWith({
        patterns: [
          { pattern: "ConfigReader", matches: ["ConfigReader"] },
          { pattern: "Admin*", matches: ["AdminAudit"] },
        ],
        reads: [
          { roleName: "ConfigReader", status: "valid" },
          { roleName: "AdminAudit", status: "unreadable" },
        ],
      }),
    });
    const view = mount(ports);
    await view.start();
    el(view, "organization-setup-check").dispatch("click");
    await flush();
    expect(text(view, "organization-check-overall")).toBe(copy.check.warning);
    expect(el(view, "organization-check-overall").dataset.state).toBe(
      "warning",
    );
    expect(text(view, "organization-check-selected")).toBe(
      copy.check.selectedUsed("ConfigReader"),
    );
    const statuses = el(view, "organization-check-reads").children.flatMap(
      (row) => row.children.map((child) => child.textContent),
    );
    expect(statuses).toContain(copy.status.unreadable);
  });

  it("is not a success when the selection is ambiguous, even if the reads work", async () => {
    const ports = makePorts({
      answer: answerWith({
        selected: "ambiguous",
        selectedRole: null,
        patterns: [
          {
            pattern: "Config*",
            matches: ["ConfigReader", "ConfigWriter"],
          },
        ],
        reads: [
          { roleName: "ConfigReader", status: "valid" },
          { roleName: "ConfigWriter", status: "valid" },
        ],
      }),
    });
    const view = mount(ports);
    await view.start();
    el(view, "organization-setup-check").dispatch("click");
    await flush();
    expect(text(view, "organization-check-overall")).toBe(
      copy.check.selectedAmbiguous,
    );
    expect(el(view, "organization-check-overall").dataset.state).toBe(
      "warning",
    );
    expect(el(view, "organization-check-selected").hidden).toBe(true);
    const notes = el(view, "organization-check-patterns").children.flatMap(
      (row) => row.children.map((child) => child.textContent),
    );
    expect(notes).toContain(copy.check.ambiguousPattern);
  });

  it("ignores an older answer that arrives after a newer press", async () => {
    const ports = makePorts();
    const first = deferred<OrganizationCheckResponse | null>();
    const second = deferred<OrganizationCheckResponse | null>();
    ports.check
      .mockImplementationOnce(() => first.promise)
      .mockImplementationOnce(() => second.promise);
    const view = mount(ports);
    await view.start();
    el(view, "organization-setup-check").dispatch("click");
    await flush();
    el(view, "organization-setup-check").dispatch("click");
    await flush();
    expect(ports.check).toHaveBeenCalledTimes(2);

    second.resolve(success());
    await flush();
    first.resolve({
      protocolVersion: 1,
      requestId: "old",
      ok: false,
      code: "NOT_SIGNED_IN",
    });
    await flush();
    expect(text(view, "organization-check-overall")).toBe(copy.check.success);
    expect(text(view, "organization-check-message")).toBe("");
  });

  it("reports a signed-out or unreadable check in words, not as an empty result", async () => {
    const ports = makePorts({
      answer: {
        protocolVersion: 1,
        requestId: "r",
        ok: false,
        code: "NOT_SIGNED_IN",
      },
    });
    const view = mount(ports);
    await view.start();
    el(view, "organization-setup-check").dispatch("click");
    await flush();
    expect(text(view, "organization-check-message")).toBe(
      copy.check.notSignedIn,
    );
    expect(el(view, "organization-check-results").hidden).toBe(true);
  });

  it("says the portal-only link has nothing to check and reads nothing", async () => {
    const ports = makePorts();
    const view = mount(ports, PORTAL_FRAGMENT);
    await view.start();
    expect(text(view, "organization-check-message")).toBe(
      copy.check.portalOnly,
    );
    expect(el(view, "organization-setup-check").hidden).toBe(true);
    expect(ports.readProviders).not.toHaveBeenCalled();
    expect(ports.check).not.toHaveBeenCalled();
  });

  it("shows the invalid and newer messages as the setup view does", async () => {
    const invalid = mount(makePorts(), "#v=1&bogus=1");
    await invalid.start();
    expect(text(invalid, "organization-check-message")).toBe(
      copy.setup.invalid,
    );

    const newer = mount(makePorts(), "#v=4&sso_start_url=x");
    await newer.start();
    expect(text(newer, "organization-check-message")).toBe(copy.setup.newer);
  });

  it("re-evaluates the connection when the page becomes visible again", async () => {
    const listeners: Array<() => void> = [];
    (
      document as unknown as {
        addEventListener: (type: string, listener: () => void) => void;
      }
    ).addEventListener = (type, listener) => {
      if (type === "visibilitychange") listeners.push(listener);
    };
    const { providerId } = connectedSettings();
    const ports = makePorts({ connections: null });
    const view = mount(ports);
    await view.start();
    await flush();
    expect(el(view, "organization-setup-check").hidden).toBe(true);

    ports.readConnections.mockImplementation(async () =>
      connectedAuths(providerId),
    );
    for (const listener of listeners) listener();
    await flush();
    expect(el(view, "organization-setup-check").hidden).toBe(false);
    expect(el(view, "organization-check-needs-portal").hidden).toBe(true);
  });

  it("keeps a running check's message on return, and drops the results once disconnected", async () => {
    const listeners: Array<() => void> = [];
    (
      document as unknown as {
        addEventListener: (type: string, listener: () => void) => void;
      }
    ).addEventListener = (type, listener) => {
      if (type === "visibilitychange") listeners.push(listener);
    };
    const comeBack = async () => {
      for (const listener of listeners) listener();
      await flush();
    };
    let answer: (value: OrganizationCheckResponse) => void = () => undefined;
    const ports = makePorts();
    ports.check.mockImplementation(
      () => new Promise((resolve) => (answer = resolve)),
    );
    const view = mount(ports);
    await view.start();
    el(view, "organization-setup-check").dispatch("click");
    await flush();
    await comeBack();
    expect(text(view, "organization-check-message")).toBe(copy.check.checking);

    answer(success());
    await flush();
    expect(el(view, "organization-check-results").hidden).toBe(false);

    ports.readConnections.mockImplementation(async () => null);
    await comeBack();
    expect(el(view, "organization-check-results").hidden).toBe(true);
    expect(el(view, "organization-check-needs-portal").hidden).toBe(false);
  });

  it("writes nothing and stops listening once it is replaced", async () => {
    const listeners = new Set<() => void>();
    Object.assign(document, {
      addEventListener: (_: string, listener: () => void) =>
        listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) =>
        listeners.delete(listener),
    });
    const answer = deferred<OrganizationCheckResponse | null>();
    const ports = makePorts();
    ports.check.mockImplementationOnce(() => answer.promise);
    const view = mount(ports);
    await view.start();
    el(view, "organization-setup-check").dispatch("click");
    await flush();
    view.stop();
    answer.resolve(success());
    await flush();
    expect(el(view, "organization-check-results").hidden).toBe(true);
    expect(listeners.size).toBe(0);
  });
});
