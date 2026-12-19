import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createOrganizationSetupCodeField } from "../src/application/organization-setup-code-field";
import { organizationCopy } from "../src/application/organization-copy";
import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";

const nodesIn = (root: FakeElement): FakeElement[] =>
  root.children.flatMap((child) => [child, ...nodesIn(child)]);

const byId = (root: FakeElement, id: string): FakeElement => {
  const found = [root, ...nodesIn(root)].find((node) => node.id === id);
  if (!found) throw new Error(`missing #${id}`);
  return found;
};

beforeEach(() => {
  installFakeDocument();
});

afterEach(() => {
  removeFakeDocument();
});

describe("the setup code field", () => {
  it("opens the setup page with the pasted code and rejects a bad one inline", () => {
    const onOpenSetup = vi.fn<(payload: string) => void>();
    const field = createOrganizationSetupCodeField({
      locale: "en",
      onOpenSetup,
    });
    const root = field.element as unknown as FakeElement;
    const input = byId(root, "organization-setup-code-input");
    const error = byId(root, "organization-setup-code-error");
    const submit = byId(root, "organization-setup-code-continue");

    input.value = "not a code";
    submit.dispatch("click");
    expect(onOpenSetup).not.toHaveBeenCalled();
    expect(error.hidden).toBe(false);
    expect(error.textContent).toBe(organizationCopy("en").setup.invalid);

    const code =
      "v=1&sso_start_url=https%3A%2F%2Fexample.awsapps.com%2Fstart&sso_region=us-east-1&sso_account_id=210987654321&sso_role_name=ConfigReader";
    input.value = ` #${code} `;
    submit.dispatch("click");
    expect(onOpenSetup).toHaveBeenCalledExactlyOnceWith(code);
    expect(error.hidden).toBe(true);
  });
});
