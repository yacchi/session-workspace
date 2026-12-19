import { describe, expect, it } from "vitest";
import {
  isCommercialAwsRegion,
  KNOWN_COMMERCIAL_AWS_REGIONS,
} from "../src/domain/s3-configuration";

describe("the region suggestions", () => {
  it("suggests only regions the region check accepts, each once", () => {
    expect(
      KNOWN_COMMERCIAL_AWS_REGIONS.filter((r) => !isCommercialAwsRegion(r)),
    ).toEqual([]);
    expect(new Set(KNOWN_COMMERCIAL_AWS_REGIONS).size).toBe(
      KNOWN_COMMERCIAL_AWS_REGIONS.length,
    );
  });
});
