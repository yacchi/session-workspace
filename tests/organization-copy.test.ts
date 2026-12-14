import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  markAdministered,
  markFromOrganization,
  organizationCopy,
} from "../src/application/organization-copy";
import { SUPPORTED_LOCALES } from "../src/domain/locale";
import { organizationCopyPtBR } from "../src/locales/pt-BR/organization";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

class Node extends FakeElement {
  parent: Node | null = null;

  override append(...nodes: FakeElement[]): void {
    super.append(...nodes);
    for (const node of nodes) if (node instanceof Node) node.parent = this;
  }

  remove(): void {
    const index = this.parent?.children.indexOf(this) ?? -1;
    if (index >= 0) this.parent?.children.splice(index, 1);
    this.parent = null;
  }
}

const badgesOf = (host: FakeElement): FakeElement[] =>
  host.children.filter((child) =>
    child.classList.contains("organization-badge"),
  );

describe("organization copy", () => {
  beforeEach(() => {
    installFakeDocument();
    const doc = globalThis.document as unknown as {
      createElement: (tag: string) => Node;
    };
    doc.createElement = (tag: string) => new Node(tag);
  });

  afterEach(() => {
    removeFakeDocument();
  });

  it("gives each supported locale its own copy", () => {
    const copies = SUPPORTED_LOCALES.map((locale) => organizationCopy(locale));
    expect(new Set(copies).size).toBe(SUPPORTED_LOCALES.length);
    expect(organizationCopy("pt-BR")).toBe(organizationCopyPtBR);
  });

  describe("markAdministered", () => {
    const makeField = () => {
      const field = new Node("label");
      const input = new Node("input") as unknown as HTMLInputElement;
      field.append(input as unknown as FakeElement);
      return { field, input };
    };

    it("disables the controls, marks the field and adds one badge", () => {
      const { field, input } = makeField();

      markAdministered(
        field as unknown as HTMLElement,
        [input],
        "Set by your administrator",
      );

      expect(input.disabled).toBe(true);
      expect(field.classList.contains("organization-administered")).toBe(true);
      const badges = badgesOf(field);
      expect(badges).toHaveLength(1);
      expect(badges[0].textContent).toBe("Set by your administrator");
    });

    it("updates the single badge on a repeat call instead of adding another", () => {
      const { field, input } = makeField();

      markAdministered(
        field as unknown as HTMLElement,
        [input],
        "Set by your administrator",
      );
      markAdministered(
        field as unknown as HTMLElement,
        [input],
        "Definido pelo administrador",
      );

      const badges = badgesOf(field);
      expect(badges).toHaveLength(1);
      expect(badges[0].textContent).toBe("Definido pelo administrador");
    });

    it("clears the badge, the class and the disabled state on null", () => {
      const { field, input } = makeField();

      markAdministered(
        field as unknown as HTMLElement,
        [input],
        "Set by your administrator",
      );
      markAdministered(field as unknown as HTMLElement, [input], null);

      expect(field.children).toEqual([input]);
      expect(field.classList.contains("organization-administered")).toBe(false);
      expect(input.disabled).toBe(false);
    });

    it("does nothing harmful when a never-marked field is cleared", () => {
      const { field, input } = makeField();

      expect(() =>
        markAdministered(field as unknown as HTMLElement, [], null),
      ).not.toThrow();
      expect(field.children).toEqual([input]);
      expect(field.classList.contains("organization-administered")).toBe(false);
    });
  });

  describe("markFromOrganization", () => {
    it("marks the row with one badge and leaves its controls alone", () => {
      const row = new Node("div");
      const button = new Node("button") as unknown as HTMLButtonElement;
      row.append(button as unknown as FakeElement);

      markFromOrganization(
        row as unknown as HTMLElement,
        "From your organization",
      );

      expect(row.classList.contains("organization-item")).toBe(true);
      expect(badgesOf(row)).toHaveLength(1);
      expect(button.disabled).toBe(false);
    });

    it("removes the badge and the class on null", () => {
      const row = new Node("div");

      markFromOrganization(
        row as unknown as HTMLElement,
        "From your organization",
      );
      markFromOrganization(row as unknown as HTMLElement, null);

      expect(badgesOf(row)).toHaveLength(0);
      expect(row.classList.contains("organization-item")).toBe(false);
    });
  });
});
