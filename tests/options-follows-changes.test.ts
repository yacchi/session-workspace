import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createEffectiveConfigurationSection } from "../src/application/effective-configuration-section";
import { providerCopy } from "../src/application/provider-ui";
import {
  buildEffectiveConfiguration,
  EMPTY_EFFECTIVE_CONFIGURATION,
  type EffectiveConfiguration,
} from "../src/domain/effective-configuration";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const text = providerCopy("en");

type Deferred = {
  resolve: (view: EffectiveConfiguration) => void;
  reject: (error: Error) => void;
};

const findById = (element: FakeElement, id: string): FakeElement | null => {
  if (element.id === id) return element;
  for (const child of element.children) {
    const found = findById(child, id);
    if (found) return found;
  }
  return null;
};

const viewAt = (revision: number): EffectiveConfiguration => ({
  ...EMPTY_EFFECTIVE_CONFIGURATION,
  revision,
});

const flush = async (): Promise<void> => {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
};

describe("effective configuration follows the newest refresh", () => {
  let pending: Deferred[];
  let section: ReturnType<typeof createEffectiveConfigurationSection>;
  let element: FakeElement;

  const byId = (id: string): FakeElement => {
    const found = findById(element, id);
    if (!found) throw new Error(`missing ${id}`);
    return found;
  };

  const startRefresh = (): Promise<void> => section.refresh();

  beforeEach(() => {
    installFakeDocument();
    pending = [];
    section = createEffectiveConfigurationSection({
      locale: "en",
      sourceLabel: (id) => id,
      load: () =>
        new Promise<EffectiveConfiguration>((resolve, reject) => {
          pending.push({ resolve, reject });
        }),
    });
    element = section.element as unknown as FakeElement;
  });

  afterEach(() => {
    removeFakeDocument();
  });

  it("shows the newer revision even when the older load settles last", async () => {
    const first = startRefresh();
    const second = startRefresh();

    pending[1].resolve(viewAt(2));
    await second;
    pending[0].resolve(viewAt(1));
    await first;
    await flush();

    expect(byId("effective-configuration-summary").textContent).toContain(
      text.effectiveRevision("2"),
    );
    expect(byId("effective-configuration-summary").textContent).not.toContain(
      text.effectiveRevision("1"),
    );
  });

  it("ignores an older load that rejects after the newer one resolved", async () => {
    const first = startRefresh();
    const second = startRefresh();

    pending[1].resolve(viewAt(2));
    await second;
    pending[0].reject(new Error("stale"));
    await first;
    await flush();

    expect(byId("effective-configuration-status").textContent).toBe("");
    expect(byId("effective-configuration-summary").textContent).toContain(
      text.effectiveRevision("2"),
    );
  });

  it("reports the failure of the newest load and does not render an older revision", async () => {
    const first = startRefresh();
    const second = startRefresh();

    pending[0].resolve(viewAt(1));
    await first;
    pending[1].reject(new Error("unreadable"));
    await second;
    await flush();

    expect(byId("effective-configuration-status").textContent).toContain(
      text.effectiveFailed,
    );
    expect(byId("effective-configuration-summary").textContent).not.toContain(
      text.effectiveRevision("1"),
    );
  });

  it("keeps the refresh button disabled until the newest load settles", async () => {
    const button = byId("effective-configuration-refresh") as FakeElement & {
      disabled: boolean;
    };
    const first = startRefresh();
    const second = startRefresh();

    pending[0].resolve(viewAt(1));
    await first;
    await flush();
    expect(button.disabled).toBe(true);

    pending[1].resolve(viewAt(2));
    await second;
    await flush();
    expect(button.disabled).toBe(false);
  });

  it("keeps the previous rows on screen while a newer load is pending", async () => {
    const rows = byId("effective-configuration-rows");
    const first = startRefresh();
    pending[0].resolve(
      buildEffectiveConfiguration({
        graph: resolveConfiguration(
          parseIni(
            "[profile base]\naws_account_id = 000000000000\nrole_name = SanitizedRole\n",
          ),
        ),
        revision: 1,
      }),
    );
    await first;
    await flush();
    expect(rows.children.length).toBe(1);

    const second = startRefresh();
    await flush();
    expect(rows.children.length).toBe(1);

    pending[1].resolve(viewAt(2));
    await second;
  });
});
