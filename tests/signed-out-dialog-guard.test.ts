import { describe, expect, it } from "vitest";

import {
  decideSignedOutDialogGuard,
  isSignInAgainLabel,
  type SignedOutGuardInput,
} from "../src/domain/signed-out-dialog-guard";

const inside: SignedOutGuardInput = {
  enabled: true,
  modalPresent: true,
  targetInsideModal: true,
  targetIsSignInAgainButton: false,
  kind: "click",
};

const decide = (overrides: Partial<SignedOutGuardInput>) =>
  decideSignedOutDialogGuard({ ...inside, ...overrides });

describe("the signed-out dialog guard", () => {
  it("passes everything when the switch is off", () => {
    for (const kind of [
      "pointerdown",
      "mousedown",
      "mouseup",
      "click",
      "keydown",
    ] as const)
      for (const targetIsSignInAgainButton of [false, true])
        expect(
          decide({
            enabled: false,
            kind,
            key: "Escape",
            targetIsSignInAgainButton,
          }),
        ).toBe("pass");
  });

  it("passes everything when the modal is not in the document", () => {
    expect(
      decide({
        modalPresent: false,
        kind: "click",
        targetIsSignInAgainButton: true,
      }),
    ).toBe("pass");
    expect(
      decide({ modalPresent: false, kind: "keydown", key: "Escape" }),
    ).toBe("pass");
  });

  it("swallows pointer and mouse events whose target is inside the modal", () => {
    for (const kind of [
      "pointerdown",
      "mousedown",
      "mouseup",
      "click",
    ] as const)
      expect(decide({ kind })).toBe("swallow");
  });

  it("leaves pointer and mouse events outside the modal alone", () => {
    for (const kind of [
      "pointerdown",
      "mousedown",
      "mouseup",
      "click",
    ] as const)
      expect(decide({ kind, targetInsideModal: false })).toBe("pass");
  });

  it("swallows a click on the sign-in-again button and reloads", () => {
    expect(decide({ kind: "click", targetIsSignInAgainButton: true })).toBe(
      "swallow-and-reload",
    );
  });

  it("only swallows, without reloading, the other events on that button", () => {
    for (const kind of ["pointerdown", "mousedown", "mouseup"] as const)
      expect(decide({ kind, targetIsSignInAgainButton: true })).toBe("swallow");
  });

  it("swallows Escape while the modal is present, whatever it targets", () => {
    expect(decide({ kind: "keydown", key: "Escape" })).toBe("swallow");
    expect(
      decide({
        kind: "keydown",
        key: "Escape",
        targetInsideModal: false,
      }),
    ).toBe("swallow");
  });

  it("leaves other keys alone", () => {
    expect(decide({ kind: "keydown", key: "Enter" })).toBe("pass");
    expect(
      decide({ kind: "keydown", key: "a", targetInsideModal: false }),
    ).toBe("pass");
  });

  it("recognises the sign-in-again button by its label in either language", () => {
    expect(isSignInAgainLabel("もう一度サインインする")).toBe(true);
    expect(isSignInAgainLabel("Sign in again")).toBe(true);
    expect(isSignInAgainLabel("sign IN AGAIN")).toBe(true);
    expect(isSignInAgainLabel("Cancel")).toBe(false);
    expect(isSignInAgainLabel("")).toBe(false);
  });
});
