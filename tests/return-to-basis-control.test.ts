import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";
import { createReturnToBasisControl } from "../src/application/return-to-basis-control";

// Going back to the basis sits beside the popup's list, because it is the
// counterpart of switching. It is deliberately not a profile — none can express
// an IAM user as a switch target.

beforeEach(installFakeDocument);
afterEach(removeFakeDocument);

type BasisAnswer = { ok: true } | { ok: false; code: string };

const controlWith = (answer: () => Promise<BasisAnswer>) => {
  const asked: string[] = [];
  const control = createReturnToBasisControl({
    document,
    locale: () => "en",
    returnToBasis: () => {
      asked.push("START_RETURN_TO_BASIS");
      return answer();
    },
  });
  return { control, host: control.element as unknown as FakeElement, asked };
};

const textOf = (element: FakeElement): string =>
  [element.textContent ?? "", ...element.children.map(textOf)].join(" ");

describe("The way back to the basis", () => {
  it("is offered when there is somewhere to go back to", () => {
    const { control, host } = controlWith(async () => ({ ok: true }));

    control.render(true);

    expect(host.hidden).toBe(false);
    expect(host.children[0]?.textContent).toBe("Back to the basis");
  });

  // Absent, not disabled. A control that cannot do anything is a question the
  // reader has to answer for themselves.
  it("is absent when the reader is already there", () => {
    const { control, host } = controlWith(async () => ({ ok: true }));

    control.render(false);

    expect(host.hidden).toBe(true);
    expect(host.children).toHaveLength(0);
  });

  it("asks the background, and says so when it could not", async () => {
    const { control, host, asked } = controlWith(async () => ({
      ok: false,
      code: "UNREACHABLE",
    }));
    control.render(true);
    const button = host.children[0]!;

    button.dispatch("click");
    for (let index = 0; index < 5; index++) await Promise.resolve();

    expect(asked).toEqual(["START_RETURN_TO_BASIS"]);
    expect(textOf(host)).toContain("Could not go back to the basis");
    // Still pressable: the Console did not move, so trying again is sensible.
    expect(button.disabled).toBe(false);
  });

  it("says a failure once, above the button that was pressed", async () => {
    const { control, host } = controlWith(async () => ({
      ok: false,
      code: "UNREACHABLE",
    }));
    control.render(true);
    const button = host.children[0]!;

    for (let press = 0; press < 2; press++) {
      button.dispatch("click");
      for (let index = 0; index < 5; index++) await Promise.resolve();
    }

    expect(host.children).toHaveLength(2);
    expect(host.children[0]!.attributes.get("role")).toBe("alert");
    expect(host.children[1]).toBe(button);
  });
});
