import { describe, expect, it } from "vitest";

import {
  capDiagnostics,
  diagnostic,
  validateDiagnostic,
  validateDiagnostics,
} from "../src/domain/diagnostics";
import { parseIni } from "../src/domain/ini";

// A FIELD ADDED TO A STORED RECORD HAS TO SURVIVE BEING STORED.
//
// Twice now a new field has been added to a type whose validator checks its
// keys exactly, without adding it to the validator: the record is written,
// rejected on the way back, and dropped in silence. Once it was `derivedFrom`
// on a provider entry — which would have taken the connection, its session and
// its cached payload with it. This is the same shape of defect for
// `Diagnostic.line`, so it is pinned here rather than left to be found again.

describe("a diagnostic that knows which line it is about", () => {
  it("survives the validator", () => {
    const entry = diagnostic(
      "CONFIG_PARSE_RECOVERED",
      "Skipped a malformed line.",
      "prod",
      undefined,
      "error",
      9,
    );

    expect(entry.line).toBe(9);
    expect(validateDiagnostic(entry)).toBe(true);
    expect(validateDiagnostics([entry])).toBe(true);
  });

  it("survives being capped for storage", () => {
    const [stored] = capDiagnostics([
      diagnostic(
        "CONFIG_PARSE_RECOVERED",
        "Duplicate key kept the first value.",
        "prod",
        "role_name",
        "error",
        4,
      ),
    ]);

    expect(stored.line).toBe(4);
    // And the capped copy is still a valid diagnostic, which is the whole
    // point: it is what gets written and read back.
    expect(validateDiagnostic(stored)).toBe(true);
  });

  it("is refused when it points nowhere", () => {
    // A line is a place in the text. Zero, a fraction and a negative are not
    // places, and an editor asked to scroll to one would scroll nowhere.
    for (const line of [0, -1, 1.5, Number.NaN]) {
      expect(
        validateDiagnostic({
          severity: "error",
          code: "CONFIG_PARSE_RECOVERED",
          message: "Skipped a malformed line.",
          line,
        }),
        String(line),
      ).toBe(false);
    }
  });

  it("is optional, because most diagnostics are about a profile and not a place", () => {
    const entry = diagnostic("PROFILE_UNUSABLE", "No account.", "prod");
    expect(entry.line).toBeUndefined();
    expect(validateDiagnostic(entry)).toBe(true);
    expect(capDiagnostics([entry])[0].line).toBeUndefined();
  });
});

describe("what the parser reports", () => {
  it("puts the line in the field and keeps it out of the sentence", () => {
    // Both at once was the defect: the page printed the number from the message
    // AND a different one it found by looking the profile up, leaving the
    // reader to work out which to trust.
    const { diagnostics } = parseIni(
      ["[profile prod]", "role_name = Admin", "this line is broken", ""].join(
        "\n",
      ),
      "strict",
    );

    expect(diagnostics).toEqual([
      {
        severity: "error",
        code: "CONFIG_PARSE_RECOVERED",
        profile: "prod",
        message: "Skipped a malformed line.",
        line: 3,
      },
    ]);
    for (const entry of diagnostics) {
      expect(entry.message).not.toMatch(/line \d/);
    }
  });
});
