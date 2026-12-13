import { describe, expect, it } from "vitest";

import { PENDING_TRANSITION_FAILURE_CODES } from "../src/domain/transition";
import {
  ELEVATION_PROTOCOL_VERSION,
  validateElevationResponse,
} from "../src/shared/messages";

// A failure code that the domain can produce but the message validator does not
// accept does not degrade — it DISAPPEARS. The whole response is judged invalid
// and the popup is told nothing at all, so the one switch that failed for a
// nameable reason is the one that reports nothing.
//
// Two codes had already drifted out of the validator's hand-written copy that
// way. This checks the pairing itself rather than the copy, so the next code
// added to the domain cannot go missing on the way to the reader.

describe("Every reason a switch can fail", () => {
  it("survives the trip to the popup", () => {
    expect(PENDING_TRANSITION_FAILURE_CODES.length).toBeGreaterThan(0);
    for (const code of PENDING_TRANSITION_FAILURE_CODES)
      expect(
        validateElevationResponse({
          protocolVersion: ELEVATION_PROTOCOL_VERSION,
          requestId: "r1",
          ok: false,
          code,
          transition: null,
        }),
        `the validator dropped ${code}`,
      ).not.toBeNull();
  });

  // The two that were missing, named, because they are the reason this exists.
  it("includes the ones that had gone missing", () => {
    expect(PENDING_TRANSITION_FAILURE_CODES).toContain(
      "CONSOLE_SWITCH_DESTINATION_REFUSED",
    );
    expect(PENDING_TRANSITION_FAILURE_CODES).toContain(
      "CONSOLE_SOURCE_SESSION_UNAVAILABLE",
    );
  });
});
