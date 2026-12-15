import { afterEach, describe, expect, it, vi } from "vitest";
import {
  checkS3BucketRegion,
  grantS3Location,
  providerCopy,
} from "../src/application/provider-ui";
import {
  formatS3Uri,
  parseS3Location,
  parseS3Uri,
} from "../src/domain/s3-configuration";

const bucket = "sanitized-config-bucket";
const key = "config/providers.json";
const target = { bucket, key, region: "us-west-2" };
const regionalOrigin = `https://${bucket}.s3.us-west-2.amazonaws.com/*`;

const stubFetch = (impl: (...args: unknown[]) => unknown) => {
  const fetchMock = vi.fn(impl);
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: fetchMock,
  });
  return fetchMock;
};

const stubChrome = (request: (...args: unknown[]) => unknown) => {
  const requestMock = vi.fn(request);
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      permissions: { request: requestMock, contains: async () => true },
    },
  });
  return requestMock;
};

const response = (status: number, region?: string): Response =>
  new Response(null, {
    status,
    headers: region === undefined ? {} : { "x-amz-bucket-region": region },
  });

afterEach(() => {
  Reflect.deleteProperty(globalThis, "fetch");
  Reflect.deleteProperty(globalThis, "chrome");
});

describe("an S3 location names its region", () => {
  it("reads an s3 URI as having no region", () => {
    expect(parseS3Location(`s3://${bucket}/${key}`)).toEqual({
      bucket,
      key,
      region: null,
    });
  });

  it("reads the region from a regional https object URL", () => {
    expect(
      parseS3Location(`https://${bucket}.s3.us-west-2.amazonaws.com/${key}`),
    ).toEqual({ bucket, key, region: "us-west-2" });
  });

  it("keeps the dots of a dotted bucket and decodes the key", () => {
    expect(
      parseS3Location(
        "https://config.example-bucket.s3.ap-northeast-1.amazonaws.com/a%20b.json",
      ),
    ).toEqual({
      bucket: "config.example-bucket",
      key: "a b.json",
      region: "ap-northeast-1",
    });
  });

  it.each([
    `https://${bucket}.s3.amazonaws.com/k`,
    `https://${bucket}.s3-us-west-2.amazonaws.com/k`,
    `http://${bucket}.s3.us-west-2.amazonaws.com/k`,
    `https://${bucket}.s3.us-west-2.amazonaws.com/`,
    `https://${bucket}.s3.us-west-2.amazonaws.com/k?versionId=1`,
    `https://${bucket}.s3.us-west-2.amazonaws.com/k#x`,
    `https://${bucket}.s3.us-west-2.amazonaws.com:8443/k`,
    `https://user@${bucket}.s3.us-west-2.amazonaws.com/k`,
    `https://${bucket}.s3.us-gov-west-1.amazonaws.com/k`,
    `https://${bucket}.s3.us-west-2.amazonaws.com/%E0%A4%A`,
    "",
    "not a url",
  ])("refuses %s", (value) => {
    expect(parseS3Location(value)).toBeNull();
  });

  it("sends one unsigned GET to the regional object URL with the pinned options", async () => {
    const fetchMock = stubFetch(async () => response(403));
    await checkS3BucketRegion(target);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [unknown, RequestInit];
    expect(String(url)).toBe(
      `https://${bucket}.s3.us-west-2.amazonaws.com/${key}`,
    );
    expect(init).toMatchObject({
      method: "GET",
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("reports another region from a 301 naming a commercial region, trimmed", async () => {
    stubFetch(async () => response(301, " ap-northeast-1 "));
    expect(await checkS3BucketRegion(target)).toEqual({
      kind: "elsewhere",
      region: "ap-northeast-1",
    });
  });

  it.each([
    ["403 with no header", () => response(403)],
    ["200 naming the chosen region", () => response(200, "us-west-2")],
  ])("reports the right region for %s", async (_, make) => {
    stubFetch(async () => make());
    expect(await checkS3BucketRegion(target)).toEqual({ kind: "here" });
  });

  it.each([
    ["a rejected fetch", () => Promise.reject(new TypeError("blocked"))],
    [
      "an opaqueredirect",
      () =>
        ({
          ok: false,
          status: 0,
          type: "opaqueredirect",
          headers: new Headers(),
        }) as unknown as Response,
    ],
    ["a 301 with no header", () => response(301)],
    ["a 301 naming the chosen region", () => response(301, "us-west-2")],
    ["a 301 naming a GovCloud region", () => response(301, "us-gov-west-1")],
    ["a 200 naming another region", () => response(200, "eu-west-1")],
    ["a 403 naming another region", () => response(403, "eu-west-1")],
    ["a 404", () => response(404)],
    ["a 500", () => response(500)],
  ])("does not verify the region after %s", async (_, make) => {
    stubFetch(async () => make());
    expect(await checkS3BucketRegion(target)).toEqual({ kind: "unverified" });
  });

  it("does not verify the region when fetch throws synchronously", async () => {
    stubFetch(() => {
      throw new TypeError("blocked");
    });
    expect(await checkS3BucketRegion(target)).toEqual({ kind: "unverified" });
  });

  it("grants the regional origin and saves nothing back when the region is right", async () => {
    const requestMock = stubChrome(async () => true);
    stubFetch(async () => response(403));
    const giveBack = vi.fn(async () => undefined);
    expect(await grantS3Location(target, giveBack)).toEqual({
      kind: "granted",
    });
    expect(requestMock.mock.calls[0]?.[0]).toEqual({
      origins: [regionalOrigin],
    });
    expect(giveBack).not.toHaveBeenCalled();
  });

  it("gives back the granted origin and names the bucket's region", async () => {
    stubChrome(async () => true);
    stubFetch(async () => response(301, "ap-northeast-1"));
    const giveBack = vi.fn(async () => undefined);
    expect(await grantS3Location(target, giveBack)).toEqual({
      kind: "elsewhere",
      region: "ap-northeast-1",
    });
    expect(giveBack).toHaveBeenCalledTimes(1);
    expect(giveBack).toHaveBeenCalledWith(regionalOrigin);
  });

  it("gives back the granted origin when the region is unverified", async () => {
    stubChrome(async () => true);
    stubFetch(async () => response(500));
    const giveBack = vi.fn(async () => undefined);
    expect(await grantS3Location(target, giveBack)).toEqual({
      kind: "unverified",
    });
    expect(giveBack).toHaveBeenCalledTimes(1);
    expect(giveBack).toHaveBeenCalledWith(regionalOrigin);
  });

  it("still resolves when giveBack rejects", async () => {
    stubChrome(async () => true);
    stubFetch(async () => response(500));
    const giveBack = vi.fn(async () => {
      throw new Error("worker gone");
    });
    expect(await grantS3Location(target, giveBack)).toEqual({
      kind: "unverified",
    });
  });

  it.each([
    ["the request is refused", async () => false],
    [
      "the request rejects",
      async () => {
        throw new Error("no gesture");
      },
    ],
  ])("is denied and touches nothing when %s", async (_, request) => {
    stubChrome(request);
    const fetchMock = stubFetch(async () => response(403));
    const giveBack = vi.fn(async () => undefined);
    expect(await grantS3Location(target, giveBack)).toEqual({
      kind: "denied",
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(giveBack).not.toHaveBeenCalled();
  });

  it("is denied when the request throws synchronously", async () => {
    stubChrome(() => {
      throw new Error("no gesture");
    });
    const fetchMock = stubFetch(async () => response(403));
    const giveBack = vi.fn(async () => undefined);
    expect(await grantS3Location(target, giveBack)).toEqual({
      kind: "denied",
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(giveBack).not.toHaveBeenCalled();
  });

  it("asks for the permission before any await, so the click's activation is still alive", () => {
    const requestMock = stubChrome(async () => true);
    stubFetch(async () => response(403));
    void grantS3Location(target, async () => undefined);
    expect(requestMock).toHaveBeenCalledTimes(1);
  });

  it.each(["ja", "en"] as const)(
    "has every region copy key in %s",
    (locale) => {
      const copy = providerCopy(locale);
      expect(copy.s3Region.length).toBeGreaterThan(0);
      expect(copy.s3RegionHelp.length).toBeGreaterThan(0);
      expect(copy.bucketRegionUnverified.length).toBeGreaterThan(0);
      expect(copy.bucketRegionElsewhere("ap-northeast-1")).toContain(
        "ap-northeast-1",
      );
    },
  );
});

describe("an S3 location round-trips through its URI", () => {
  const roundTripKeys = [
    "config/providers.json",
    "users/{sso_user_name}/roles.ini",
    "{sso_attr:team}/{sso_email}.ini",
    "a b.ini",
    "100%/x#1.ini",
    "%41.ini",
    "trailing ",
    "日本語/ロール:1.ini",
  ];

  it.each(roundTripKeys)("formats and parses the key %s", (roundTripKey) => {
    const target = { bucket, key: roundTripKey };
    expect(parseS3Uri(formatS3Uri(target))).toEqual(target);
    expect(parseS3Location(formatS3Uri(target))).toEqual({
      ...target,
      region: null,
    });
  });

  it("percent-encodes only %, # and space in the key", () => {
    expect(formatS3Uri({ bucket, key: "a b#c%d.ini" })).toBe(
      `s3://${bucket}/a%20b%23c%25d.ini`,
    );
    expect(
      formatS3Uri({ bucket, key: "users/{sso_user_name}/roles.ini" }),
    ).toBe(`s3://${bucket}/users/{sso_user_name}/roles.ini`);
  });
});
